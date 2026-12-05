# QR Scan Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Zero-PII Public Scan Boundary**: `publicTags/{publicToken}` contains zero personal phone numbers, emails, child names, photos, or schools. It supports single-document `get` by exact non-sequential token only; unauthenticated `list` queries are strictly forbidden.
2. **Owner-Only Private Data**: `tagPrivate/{publicToken}` and `users/{userId}` are readable only by the owning UID or a verified Super Admin—never by Finders or B2B Org Admins.
3. **B2B Privacy Wall**: `orgRoster/{publicToken}` exposes only org-owned aliases (`unitAlias`) and lifecycle `status` to the matching `orgId` admin, with zero resident/parent phone numbers or alert transcripts.
4. **No Self-Assigned Privileges**: Users registering in `users/{userId}` can only create with `accountRole == 'owner'` and cannot escalate `accountRole` on update. Admin access is verified strictly via `admins/{uid}` or verified admin email (`email_verified == true`).
5. **Anti-Abuse Block Enforcement**: Unauthenticated `alertSessions` creation is rejected if a matching `blockRules/{blockKey}` document exists for that `(publicToken, finderFingerprint)` pair, or if the target `publicTag` is `unactivated`, `paused`, `expired`, or `revoked`.
6. **Immutable Ownership & Server Timestamps**: `ownerId` and `createdAt` cannot be rewritten on update; `createdAt` and `updatedAt` must equal `request.time`.
7. **Terminal State Locking**: Once an `abuseReports` document reaches `'resolved'` or `'dismissed'`, non-admins cannot reopen or alter it.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Tag Scraping (`list /publicTags`)**: Attacker runs `getDocs(collection(db, 'publicTags'))` without signing in to enumerate all tags.
2. **Self-Escalation to Super Admin (`create /users/attacker`)**: Payload sets `accountRole: "super_admin"`.
3. **Shadow Field Injection (`update /publicTags/tok_abc`)**: Owner injects undeclared ghost field `isVerifiedByAdmin: true`.
4. **Cross-Owner Private Tag Snooping (`get /tagPrivate/tok_victim`)**: Signed-in non-owner or B2B Org Admin attempts to read another owner's `ownerPhone` and `privateLabel`.
5. **Cross-Owner Alert List Scraping (`list /alertSessions`)**: Signed-in user queries `alertSessions` without matching `ownerId == request.auth.uid`.
6. **Blocked Finder Bypass (`create /alertSessions/s_999`)**: Finder submits an alert when `blockRules/{publicToken}_{finderFingerprint}` exists.
7. **Alert on Paused/Revoked Tag (`create /alertSessions/s_998`)**: Finder attempts to dispatch an alert against a tag whose `publicTags.status == 'paused'`.
8. **Orphaned Alert Injection (`create /alertSessions/s_997`)**: Finder submits an alert for a nonexistent `publicToken` or mismatched `ownerId`.
9. **Owner Spoofing on Guardian Creation (`create /guardians/g_bad`)**: Attacker sets `ownerId: "victim_uid"`.
10. **ID Poisoning (`get /publicTags/<200-char-junk-id>`)**: Attacker supplies an oversized or invalid-character document ID.
11. **Value Poisoning (`update /publicTags/tok_abc`)**: Owner sends `lostModeNote` with 5,000 characters (exceeds 180-char blueprint bound) or wrong type.
12. **Timestamp Forgery (`create /abuseReports/r_fake`)**: Payload supplies a backdated client timestamp instead of `serverTimestamp()` (`request.time`).
