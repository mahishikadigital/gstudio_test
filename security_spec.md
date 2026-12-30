# QR Scan Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Zero-PII Public Scan Boundary**: `publicTags/{publicToken}` contains zero personal phone numbers, emails, child names, photos, or schools. It supports single-document `get` by exact non-sequential token only; unauthenticated `list` queries are strictly forbidden.
2. **Owner-Only Private Data**: `tagPrivate/{publicToken}`, `users/{userId}`, `guardians/{guardianId}`, `orders/{orderId}`, and `alertSessions/{sessionId}` are readable only by the owning UID or a verified Super Admin—never by Finders or B2B Org Admins.
3. **B2B Privacy Wall**: `orgRoster/{publicToken}` exposes only org-owned aliases (`unitAlias`) and lifecycle `status` to the matching `orgId` admin (verified via `adminUid`, `adminEmail`, or pre-assigned school binding), with zero resident/parent phone numbers or alert transcripts.
4. **No Self-Assigned Privileges & Authoritative Role Assignments**: `super_admin` is locked to verified `mahishika.digital@gmail.com` or `/admins/{uid}`. `/roleAssignments/{emailKey}` is writable only by Super Admin and queryable only by Super Admin or the matching verified email owner. Users registering in `users/{userId}` default strictly to `accountRole == 'owner'` unless backed by an authoritative Super Admin `roleAssignments` record or the locked bootstrap school binding (`pintu.collegedunia@gmail.com` → `org_nps_indiranagar`).
5. **No Unpaid Direct Tag Minting**: Non-admin `publicTags` creation requires `status == 'unactivated'`, `orgId == ''`, and an atomic matching `orders/{orderId}` (`existsAfter`) owned by the buyer. `tagPrivate` creation must atomically pair with a `publicTags` record owned by the same UID.
6. **Order Pack Integrity (MVP Test Flag Tracked)**: `orders` creation enforces `packType == 'family_combo'` ↔ `quantity == 2` ↔ `issuedTokens.size() == 2`, and single packs ↔ `quantity == 1` ↔ `issuedTokens.size() == 1`. *Temporary MVP flag*: `amountInr >= 0` remains allowed until the ₹0/₹1 test payment tick is removed prior to public launch.
7. **Anti-Abuse Block Enforcement**: Unauthenticated `alertSessions` creation is rejected if a matching per-tag `blockRules/{publicToken}_{finderFingerprint}` or global `blockRules/global_{finderFingerprint}` document exists, or if the target `publicTag` is `unactivated`, `paused`, `expired`, or `revoked`.
8. **Comms Log Authenticity**: `simulatedComms` entries with `channel == 'otp'` must keep `sessionId == ''`; all alert/call/SOS entries must atomically match an existing `alertSessions/{sessionId}` (`existsAfter`) on the same `publicToken`.
9. **Abuse Report Ownership Verification**: Creating `abuseReports/{reportId}` requires verified ownership of the referenced `publicTags/{publicToken}` document. Terminal moderation states (`resolved`, `dismissed`) cannot be altered by non-admins.
10. **Immutable Ownership & Server Timestamps**: `ownerId` and `createdAt` cannot be rewritten on update; `createdAt` and `updatedAt` must equal `request.time`.

## 2. Adversarial Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Tag Scraping (`list /publicTags`)**: Attacker runs `getDocs(collection(db, 'publicTags'))` without signing in to enumerate all tags.
2. **Self-Escalation to Super Admin (`create /users/attacker`)**: Payload sets `accountRole: "super_admin"` or arbitrary `org_admin` with no matching `roleAssignments` entry.
3. **Unauthorized Role Assignment Spoofing (`create /roleAssignments/victim_email`)**: Regular owner or B2B admin attempts to grant themselves `org_admin` access.
4. **Cross-Email Role Enumeration (`list /roleAssignments`)**: Non-admin queries `roleAssignments` without matching `resource.data.email == request.auth.token.email`.
5. **Unpaid Direct Active Tag Minting (`create /publicTags/tok_free`)**: Signed-in owner creates a `publicTags` doc directly with `status: "active"` and `batchId: "d2c_direct"` bypassing checkout.
6. **Shadow Field Injection (`update /publicTags/tok_abc`)**: Owner injects undeclared ghost field `isVerifiedByAdmin: true`.
7. **Cross-Owner Private Tag Snooping (`get /tagPrivate/tok_victim`)**: Signed-in non-owner or B2B Org Admin attempts to read another owner's `ownerPhone` and `privateLabel`.
8. **Cross-Owner Alert List Scraping (`list /alertSessions`)**: Signed-in user queries `alertSessions` without matching `ownerId == request.auth.uid`.
9. **Blocked Finder Bypass (`create /alertSessions/s_999`)**: Finder submits an alert when `blockRules/{publicToken}_{finderFingerprint}` or `blockRules/global_{finderFingerprint}` exists.
10. **Spoofed Comms Log Injection (`create /simulatedComms/c_fake`)**: Attacker logs a fake `child_sos` entry for a victim's `publicToken` with a nonexistent `sessionId`.
11. **Order Pack Quantity Mismatch (`create /orders/ord_bad`)**: Buyer submits `packType: "vehicle_single"` with `quantity: 2` and two `issuedTokens`.
12. **Abuse Report on Unowned Tag (`create /abuseReports/r_bad`)**: Signed-in attacker submits an abuse report referencing another owner's `publicToken`.
13. **ID Poisoning (`get /publicTags/<200-char-junk-id>`)**: Attacker supplies an oversized or invalid-character document ID.
14. **Value Poisoning (`update /publicTags/tok_abc`)**: Owner sends `lostModeNote` exceeding the 180-character blueprint bound or with an invalid type.
15. **Timestamp Forgery (`create /abuseReports/r_fake`)**: Payload supplies a backdated client timestamp instead of `serverTimestamp()` (`request.time`).
16. **Orphaned Private Tag Creation (`create /tagPrivate/tok_orphan`)**: Signed-in owner creates a `tagPrivate` doc without an accompanying `publicTags` document in the same batch.
