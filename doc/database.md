# Database Design — QR Scan (Cloud Firestore)

- **Engine**: Cloud Firestore Enterprise Edition (NoSQL document DB)
- **Database ID**: `ai-studio-51a2505d-8099-482a-b80f-fa9f50a2f6a1` (always passed explicitly; never `(default)`)
- **Authoritative Blueprint**: `/firebase-blueprint.json`
- **Enforced Security Layer**: `/firestore.rules` (deployed, default-deny, ESLint verified)

---

## 1. Entity Relationship & Privacy-Split Diagram

```text
  [admins/{uid}]               [roleAssignments/{emailKey}]
        │                                  │
        ▼ (grants super_admin)             ▼ (assigns owner | org_admin)
  [users/{userId}] ──────────────┐   [organisations/{orgId}]
                                 │         │
                                 │         ├──► [tagBatches/{batchId}]
                                 │         └──► [orgRoster/{publicToken}]  (ALIAS ONLY — ZERO PII)
                                 │                     ▲
  [orders/{orderId}] ──(batchId)─┤                     │ (atomic status sync)
                                 ▼                     │
  ┌─── [publicTags/{publicToken}] ◄────────────────────┴── [tagCodes/{tagCode}]
  │         │   (ZERO-PII public GET)                        (exact code → token)
  │         │
  │         ├── 1:1 ──► [tagPrivate/{publicToken}]  (OWNER ONLY: phone, PIN, plate)
  │         ├── 1:N ──► [guardians/{guardianId}]    (OWNER ONLY: max 4 priority)
  │         ├── 1:N ──► [alertSessions/{sessionId}] (OWNER ONLY: masked finder phone)
  │         │                └── 1:1 ──► [alertStatus/{sessionId}] (ZERO-PII GET)
  │         ├── 1:N ──► [simulatedComms/{commId}]   (MVP ONLY: OTP/WA/SMS/Call logs)
  │         ├── 1:N ──► [abuseReports/{reportId}]   (OWNER + SUPER ADMIN)
  │         └── 1:N ──► [blockRules/{blockKey}]     (tag: {tok}_{fp} | global: global_{fp})
```

---

## 2. Complete Collection Catalog (16 Collections)

### 2.1 Zero-PII Public Lookup Collections (Exact `get` Only — NEVER Public `list`)

#### `publicTags/{publicToken}`
Safe scan projection returned to unauthenticated mobile cameras.
- **Fields**: `publicToken` (6–40, ID regex), `tagCode` (4–24), `category` (`vehicle` | `child`), `status` (`unactivated` | `active` | `paused` | `lost_mode` | `grace` | `expired` | `revoked`), `ownerId` (≤128), `orgId` (≤64), `batchId` (≤64 — order ID for D2C), `displayTitle` (2–80; **forced `'Verified Child Safety Tag'` for child tags**), `vehiclePlateLast4` (≤8), `lostModeNote` (≤180), `quietHoursActive` (bool), `hasVerifiedGuardians` (bool), `renewalExpiresAt` (ISO date ≤40), `updatedAt` (server timestamp).
- **Access**: Public `get` by exact token; `list` only by Admin, matching `ownerId`, or matching `orgId` Org Admin. Non-admin `create` requires `status == 'unactivated'` + atomic `orders/{batchId}` owned by buyer.

#### `tagCodes/{tagCode}`
Exact lookup index mapping printed human code (e.g., `QRS-V4821`) → `publicToken`.
- **Fields**: `tagCode` (4–24, ID regex), `publicToken` (6–40), `ownerId` (≤128), `updatedAt` (timestamp).
- **Access**: Public `get` only; `list: false`. Non-admin `create` requires atomic matching `publicTags/{publicToken}` owned by creator.

#### `alertStatus/{sessionId}`
Finder-visible live status projection for owner quick replies & Child SOS guardian claims.
- **Fields**: `sessionId` (6–64), `ownerId` (1–128), `status` (`AlertSessionStatus`), `ownerQuickReply` (≤160), `claimedByLabel` (≤60), `smsFallbackTriggered` (bool), `updatedAt` (timestamp).
- **Access**: Public `get` by exact random `sessionId`; `list: false`. Must pair atomically with `alertSessions/{sessionId}` on create.

---

### 2.2 Owner-Isolated Private Collections (Zero Public or B2B Access)

#### `users/{userId}`
- **Fields**: `uid` (1–128), `displayName` (1–80), `email` (3–120), `phone` (≤24), `preferredLang` (`en` | `hi`), `accountRole` (`owner` | `org_admin` | `super_admin`), `orgId` (≤64), `createdAt`, `updatedAt`.
- **Access**: `get` owner or Admin; `list` Admin only. Self-registration restricted strictly to `accountRole == 'owner' && orgId == ''` unless backed by an authoritative `roleAssignments` record or pre-assigned school binding.

#### `tagPrivate/{publicToken}`
Stores sensitive tag details strictly isolated from finders and B2B admins.
- **Fields**: `publicToken` (6–40), `ownerId` (≤128), `orgId` (≤64), `activationPin` (6–12), `privateLabel` (≤80), `fullPlateNumber` (≤24), `ownerPhone` (≤24), `quietHoursEnabled` (bool), `quietHoursStart` (≤8), `quietHoursEnd` (≤8), `showPlateLast4` (bool), `unitAlias` (≤60), `createdAt`, `updatedAt`.
- **Access**: `get`/`list` strictly `ownerId == request.auth.uid` or Admin. Activation requires matching `activationPin`. Non-admin `create` requires atomic matching `publicTags/{publicToken}`.

#### `guardians/{guardianId}`
- **Fields**: `guardianId` (1–64), `ownerId` (1–128), `tagToken` (≤40, empty = all tags), `name` (1–60), `relationship` (1–40), `maskedPhone` (6–24), `phoneLast4` (exact 4), `consentStatus` (`pending` | `accepted` | `revoked`), `priority` (int 1–4), `createdAt`, `updatedAt`.
- **Access**: Strictly owning UID or Admin.

#### `alertSessions/{sessionId}`
- **Fields**: `sessionId` (6–64), `publicToken` (6–40), `tagCode` (4–24), `ownerId` (1–128), `category`, `channel` (`message` | `masked_call` | `child_sos`), `lang` (`en` | `hi`), `reason` (2–80), `finderNote` (≤240), `finderPhoneMasked` (≤24), `finderFingerprint` (4–64), `blockKey` (`{publicToken}_{finderFingerprint}`), `maskedBridgeNumber` (≤24), `status`, `ownerQuickReply` (≤160), `claimedByGuardian` (≤60), `smsFallbackTriggered` (bool), `createdAt`, `updatedAt`.
- **Access**: Unauthenticated `create` only on active/lost_mode/grace tag when neither per-tag nor global `blockRules` exist. `get`/`list` strictly owner or Admin. One-way `whatsapp_sent → sms_fallback_sent` update allowed for 60s MVP simulator fallback.

#### `orders/{orderId}`
- **Fields**: `orderId` (4–64), `buyerUid` (1–128), `buyerName` (1–80), `buyerPhoneMasked` (4–24), `deliveryCity` (2–60), `packType` (`vehicle_single` | `child_single` | `family_combo`), `quantity` (1 or 2), `amountInr` (int **0–10000 while temporary MVP test tick active**), `paymentMethod` (`upi` | `card` | `netbanking`), `paymentRef` (4–40), `status` (`paid` | `refunded`), `issuedTokens` (list: length strictly matches `quantity`), `createdAt`.
- **Access**: `get`/`list` buyer or Admin; `update` (`status` only) & `delete` Admin only.

---

### 2.3 B2B Institutional Collections (Strict Privacy Wall)

#### `organisations/{orgId}`
- **Fields**: `orgId` (1–64), `name` (2–100), `orgType` (`rwa` | `school` | `dealer`), `city` (2–60), `contactName` (2–80), `adminUid` (≤128), `adminEmail` (optional ≤120), `planTier` (`pilot` | `society_annual` | `school_campus` | `dealer_pack`), `createdAt`, `updatedAt`.
- **Access**: Admin, pre-assigned school admin (`pintu.collegedunia@gmail.com` → `org_nps_indiranagar`), or matching `adminUid`/`adminEmail`. Org Admin can edit only `name`, `city`, `contactName`, `updatedAt`.

#### `tagBatches/{batchId}`
- **Fields**: `batchId` (1–64), `batchCode` (3–32), `category`, `quantity` (int 1–500), `orgId` (≤64), `orgName` (≤100), `createdByUid` (1–128), `createdAt`.
- **Access**: Admin full; Org Admin read-only for matching `orgId`.

#### `orgRoster/{publicToken}`
- **Fields**: `publicToken` (6–40), `tagCode` (4–24), `batchId` (1–64), `orgId` (1–64), `category`, `unitAlias` (≤60), `status`, `reminderSentCount` (int 0–100), `lastReminderAt` (≤40), `updatedAt`.
- **Access**: Admin full; Org Admin can update only `unitAlias`, `reminderSentCount`, `lastReminderAt`, `updatedAt`. Owners activating an org tag atomically sync `status` only.

---

### 2.4 Governance, Moderation & MVP Simulation Collections

#### `admins/{uid}`
- **Fields**: `uid` (1–128), `createdAt`.
- **Access**: Super Admin allowlist (`get` self or Admin; writes Admin only).

#### `roleAssignments/{emailKey}`
- **Fields**: `emailKey` (3–128, normalized email with non-alphanumerics → `_`), `email` (3–120), `accountRole` (`owner` | `org_admin`), `orgId` (≤64), `assignedByUid` (1–128), `note` (≤160), `updatedAt`.
- **Access**: `get`/`list` strictly Admin or verified matching `email`; `create`/`update`/`delete` strictly Admin.

#### `abuseReports/{reportId}`
- **Fields**: `reportId` (4–64), `ownerId`, `publicToken`, `tagCode`, `sessionId`, `finderFingerprint`, `reason` (2–80), `notes` (≤300), `status` (`open` | `investigating` | `resolved` | `dismissed`), `adminAction` (≤160), `createdAt`, `updatedAt`.
- **Access**: Owner creates only for a `publicTags/{publicToken}` they own (`status == 'open'`, `adminAction == ''`). Only Admin updates moderation status/action.

#### `blockRules/{blockKey}`
- **Fields**: `blockKey` (`{publicToken}_{fp}` for `tag`, `global_{fp}` for `global`), `scope` (`tag` | `global`), `publicToken` (≤40), `finderFingerprint` (4–64), `ownerId`, `reason` (2–120), `active` (bool), `createdAt`.
- **Access**: Owners create/delete `tag`-scoped blocks only for owned tags; only Admin manages `global` bans.

#### `simulatedComms/{commId}` *(MVP Only)*
- **Fields**: `commId` (4–64), `ownerId`, `publicToken`, `sessionId` (empty for `otp`; required `>= 6` matching `alertSessions` otherwise), `channel` (`otp` | `whatsapp` | `sms_fallback` | `masked_call` | `child_sos`), `recipientLabel` (2–80), `recipientMasked` (4–32), `summary` (2–240), `deliveryState` (`sent` | `delivered` | `fallback_triggered` | `connected`), `createdAt`.
- **Access**: Create requires valid existing `publicTags/{publicToken}` owner match + session authenticity check; `get`/`list` owner or Admin.

> **Startup Probe:** `src/lib/firebase.ts` executes `getDocFromServer(doc(db, 'test', 'connection'))` purely to detect offline misconfiguration; this path intentionally falls through to default-deny.

---

## 3. Recommended Composite Indexes (Production Scale)

| Collection | Fields Indexed | Query Served |
|---|---|---|
| `alertSessions` | `ownerId ASC`, `createdAt DESC` | Owner Alert History paginated timeline |
| `simulatedComms` | `ownerId ASC`, `createdAt DESC` | Owner Comms drawer history |
| `orders` | `buyerUid ASC`, `createdAt DESC` | Owner order receipts |
| `abuseReports` | `status ASC`, `createdAt DESC` | Super Admin open moderation queue |
| `orgRoster` | `orgId ASC`, `status ASC` | B2B filter by `unactivated` vs `active` |
| `publicTags` | `orgId ASC`, `status ASC` | B2B active/grace tag counts |
| `organisations` | `adminEmail ASC` | B2B email-based org lookup |
| `roleAssignments` | `email ASC` | User login role lookup |

---

## 4. Production Database Evolution & Retention Roadmap

| Collection / Field | Planned Production Change | Retention Policy |
|---|---|---|
| `tagPrivate.activationPin` | Store salted `scrypt`/SHA-256 hash (`activationPinHash`) instead of plaintext PIN | Until tag revoked + 1 yr |
| `orders` | Add `gatewayOrderId`, `gatewayPaymentId`, `webhookVerifiedAt`, `gstInvoiceUrl`, `testMode: false`; drop `amountOverrideInr` | 7–8 years (Indian tax/GST compliance) |
| `alertSessions` | Replace raw device fingerprint with server-HMAC `finderPhoneHash`; add `otpChallengeId`, `resolvedAt` | 180 days active, anonymized stats thereafter |
| `simulatedComms` | Retire in favor of server-only `notificationLogs` with TTL policy | 90 days TTL |
| `auditLogs` *(new)* | Append-only Admin & RBAC mutation log (who changed what role/tag/ban, when, requestId) | 2 years immutable |
| `otpChallenges` *(new)* | Server-only hashed OTP attempts with Firestore TTL expiry | 15 minutes TTL |
| `dpdpConsents` *(new)* | Explicit guardian & owner consent receipts with timestamp & policy version | Account lifetime + 1 yr |

**Backup Strategy (Production):** Enable daily automated Firestore exports to a dedicated versioned Cloud Storage bucket (`asia-south1`) + Point-in-Time Recovery (PITR, 7-day window). Test full restore drills quarterly.
