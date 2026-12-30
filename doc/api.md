# API & Service Specification — QR Scan

This document covers **both**:
1. **Current State (MVP)**: Client-side TypeScript service functions in `src/lib/qrscanService.ts` interacting directly with Cloud Firestore under `firestore.rules`.
2. **Production Target State (Planned)**: REST & webhook HTTP API (`/api/*`) to replace client-side OTP, payment confirmation, and notification dispatch.

---

## Part A — Current State (Client-Side Firestore Service API)

All functions validate/clamp inputs via `clampStr()` and `sanitizeId()`, generate randomness via `crypto.getRandomValues()`, and funnel errors through `handleFirestoreError(error, operationType, path)`.

### 1. Public Zero-Login Finder Operations
| Function | Firestore Path(s) | Auth | Notes |
|---|---|---|---|
| `fetchPublicTagByToken(publicToken)` | `GET publicTags/{publicToken}` | None | Single-doc `get` only; returns zero-PII projection or `null` |
| `fetchPublicTagByCode(tagCodeRaw)` | `GET tagCodes/{CODE}` → `GET publicTags/{token}` | None | Normalizes `QRSV4821` → `QRS-V4821` |
| `resolveTagFromScannerInput(rawInput)` | `publicTags` / `tagCodes` | None | Resolves in 3 ways: QR URL (`/t/` or `?scan=`), Tag Code (`QRS-*`), or direct Token |
| `fetchAlertPublicStatus(sessionId)` | `GET alertStatus/{sessionId}` | None | Single-doc live status projection for owner replies / guardian claims |
| `dispatchFinderAlert(params)` | `BATCH CREATE alertSessions/{id}, alertStatus/{id}, simulatedComms/{id}` | None | Rejected by Firestore rules if tag inactive or finder blocked (per-tag or global) |
| `logSimulatedOtp(params)` | `CREATE simulatedComms/{id}` | None | `channel: 'otp'`, `sessionId: ''` (MVP simulation only) |
| `triggerSmsFallbackEscalation(params)` | `BATCH UPDATE alertSessions/{id}, alertStatus/{id}; CREATE simulatedComms/{id}` | None | One-way transition `whatsapp_sent → sms_fallback_sent` (`smsFallbackTriggered: true`) |

### 2. Auth, Profile & RBAC Operations
| Function | Firestore Path(s) | Auth | Notes |
|---|---|---|---|
| `ensureUserProfile(user)` | `LIST roleAssignments`, `GET/SET/UPDATE users/{uid}` | Verified | Locks `super_admin` to `mahishika.digital@gmail.com`; syncs `org_admin` from `roleAssignments` or default school binding |
| `updateUserProfileSettings(uid, updates)` | `UPDATE users/{uid}` | Owner | Only `displayName`, `phone`, `preferredLang`, `updatedAt` |
| `ensureDefaultRoleBindings(adminUid)` | `organisations`, `roleAssignments` | Super Admin | Seeds default `pintu.collegedunia@gmail.com` → `org_nps_indiranagar` and `designerpin2@gmail.com` → `owner` |
| `seedStarterWorkspaceIfEmpty(user)` | Multiple collections (batch) | Super Admin only | Runs once if admin owns 0 tags; skipped for regular users |

### 3. Owner Dashboard & Commerce Operations
| Function | Firestore Path(s) | Auth | Notes |
|---|---|---|---|
| `fetchOwnerTags(uid)` | `LIST publicTags`, `LIST tagPrivate` | Owner | Scoped `where('ownerId', '==', uid)`, `limit(50)` |
| `fetchOwnerGuardians(uid)` | `LIST guardians` | Owner | Scoped `where('ownerId', '==', uid)`, `limit(20)` |
| `fetchAlertSessions(uid, isAdmin)` | `LIST alertSessions` | Owner / Admin | `limit(50)` |
| `fetchSimulatedComms(uid, isAdmin)` | `LIST simulatedComms` | Owner / Admin | `limit(40)` |
| `fetchAbuseReports(uid, isAdmin)` | `LIST abuseReports` | Owner / Admin | `limit(30)` / `limit(50)` |
| `fetchBlockRules(uid, isAdmin)` | `LIST blockRules` | Owner / Admin | `limit(30)` / `limit(50)` |
| `fetchOrders(uid, isAdmin)` | `LIST orders` | Buyer / Admin | Scoped `where('buyerUid', '==', uid)`, `limit(30)` / `limit(60)` |
| `purchasePaidTagPack(params)` | `BATCH CREATE orders/{orderId}, publicTags/*, tagPrivate/*, tagCodes/*` | Verified | Issues 1 tag (single) or 2 tags (family combo) as `unactivated` with scratch PINs. *Temporary MVP flag*: accepts `amountOverrideInr` for ₹0/₹1 test tick |
| `activateUnclaimedTag(params)` | `BATCH UPDATE tagPrivate/{tok}, publicTags/{tok}[, orgRoster/{tok}]` | Verified | Firestore rule requires matching 6-digit `activationPin` |
| `updateTagConfiguration(params)` | `BATCH UPDATE publicTags/{tok}, tagPrivate/{tok}[, orgRoster/{tok}]` | Owner | Enforces child zero-PII title (`Verified Child Safety Tag`) |
| `renewTagSubscription(tag)` | `BATCH UPDATE publicTags/{tok}[, orgRoster/{tok}]` | Owner | Extends `renewalExpiresAt` by 365 days |
| `addFamilyGuardian` / `setGuardianConsentStatus` / `removeFamilyGuardian` | `guardians/{guardianId}` | Owner | Priority 1–4; masked phone stored only |
| `sendOwnerQuickReply` / `claimChildSosSession` / `resolveAlertSession` | `BATCH UPDATE alertSessions/{id}, alertStatus/{id}` | Owner / Admin | Atomic sync of finder-facing reply state |
| `blockFinderAndReportAbuse(params)` | `BATCH SET blockRules/{key}, abuseReports/{id}; UPDATE alertSessions, alertStatus` | Owner | Blocks `(publicToken, finderFingerprint)` and files moderation report |

### 4. B2B & Super Admin Operations
| Function | Firestore Path(s) | Auth | Notes |
|---|---|---|---|
| `fetchOrganisations(uid, isAdmin, email, assignedOrgId)` | `organisations` | B2B / Admin | Queries `adminUid`, `adminEmail`, and direct `getDoc(assignedOrgId)` |
| `fetchTagBatches(orgId, isAdmin)` | `LIST tagBatches` | B2B / Admin | `limit(30)` / `limit(50)` |
| `fetchOrgRoster(orgId, isAdmin)` | `LIST orgRoster` | B2B / Admin | `limit(100)`, alias-only (zero PII) |
| `fetchOrgPublicTags(orgId)` | `LIST publicTags` | B2B / Admin | Scoped `where('orgId', '==', orgId)`, `limit(50)` |
| `updateOrgRosterUnitAlias` / `recordOrgDistributionReminder` | `UPDATE orgRoster/{tok}` | B2B / Admin | Cannot alter `status` |
| `fetchAllUsers` / `fetchRoleAssignments` | `LIST users`, `LIST roleAssignments` | Super Admin | `limit(100)` |
| `createPartnerOrganisation(params)` | `BATCH SET organisations/{id}[, roleAssignments/{key}]` | Super Admin | Atomically binds `adminEmail` |
| `assignUserRoleByAdmin(params)` | `BATCH SET roleAssignments/{key}; UPDATE users/{uid}, organisations/{id}` | Super Admin | Cannot modify `mahishika.digital@gmail.com` |
| `deleteRoleAssignmentByAdmin(emailKey)` | `DELETE roleAssignments/{key}` | Super Admin | Removes pre-assigned override |
| `generateNonSequentialTagBatch(params)` | `BATCH CREATE tagBatches, publicTags/*, tagPrivate/*, tagCodes/*[, orgRoster/*]` | Super Admin | Qty 1–25 per batch in UI (rule allows up to 500) |
| `moderateAbuseReport(params)` | `BATCH UPDATE abuseReports/{id}[, SET blockRules/global_{fp}]` | Super Admin | Optional global platform ban |
| `adminUpdateTagStatus(tag, nextStatus)` | `BATCH UPDATE publicTags/{tok}[, orgRoster/{tok}]` | Super Admin | Can set `revoked` or `expired` |
| `removeBlockRule(blockKey)` | `DELETE blockRules/{key}` | Owner / Admin | Lifts block |
| `downloadCsvFile(filename, headers, rows)` | Client download | Authenticated UI | Neutralizes formula-injection chars (`=`, `+`, `-`, `@`, `\t`, `\r`) |

### 5. URI Builder (`src/lib/paymentConfig.ts`)
- `buildUpiPaymentUri({ amountInr, note, trRef, upiId? })` → generates `upi://pay?pa=<MERCHANT_UPI_ID>&pn=QR%20Scan%20Safety%20Tags&am=<0.00>&cu=INR&tn=<note>&tr=<trRef>`.

---

## Part B — Production Target State (Planned `/api/*` REST & Webhook Contracts)

All private routes expect `Authorization: Bearer <Firebase_ID_Token>`. All public routes enforce App Check + IP/token rate limits.

### Standard Error Format
```json
{
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many OTP requests. Please wait 60 seconds.",
    "requestId": "req_9f2a4c1d"
  }
}
```

### 1. Public Finder Endpoints
| Method & Path | Purpose | Rate Limit | Request / Response Highlights |
|---|---|---|---|
| `GET /api/public/tags/:lookup` | Resolve QR token or printed `QRS-*` code | 60 req/min/IP | Returns zero-PII `PublicTag` projection (`404` if not found; no enumeration) |
| `POST /api/public/otp/send` | Send 6-digit OTP via MSG91/Twilio | 3 req/10min/phone, 10/hr/IP | `{ publicToken, phoneE164, lang }` → `{ challengeId, expiresInSec: 300 }` |
| `POST /api/public/otp/verify` | Verify OTP & issue signed finder session | 5 attempts/challenge | `{ challengeId, otp }` → `{ finderToken (JWT 10m), maskedPhone }` |
| `POST /api/public/alerts` | Dispatch WhatsApp alert / Child SOS | 3 alerts/15min/tag+fp | Requires `X-Finder-Token`; server checks `blockRules`, writes DB, enqueues 60s SMS fallback Cloud Task |
| `POST /api/public/calls/bridge` | Initiate Exotel/Knowlarity masked call | 2 calls/15min/tag+fp | Requires `X-Finder-Token`; returns `{ sessionId, bridgeNumber, status }` |
| `GET /api/public/alerts/:sessionId/status` | Live zero-PII reply status | 30 req/min/IP | Returns `{ status, ownerQuickReply, claimedByLabel, smsFallbackTriggered }` |

### 2. Commerce & Fulfillment Endpoints
| Method & Path | Purpose | Auth | Key Security Rule |
|---|---|---|---|
| `POST /api/orders/create` | Create Razorpay/Cashfree payment order | Bearer (Owner) | **Server calculates `amountInr` from authoritative catalog** — never trusts client price |
| `POST /api/webhooks/razorpay` | Payment captured webhook | `X-Razorpay-Signature` HMAC | Raw-body HMAC verification + idempotency key (`paymentId`); atomically creates `orders`, `publicTags`, `tagPrivate`, `tagCodes` |
| `POST /api/tags/activate` | Claim sticker with 6-digit scratch PIN | Bearer (Owner) | Server compares salted hash of PIN; rate-limits 5 wrong attempts/hour |

### 3. Owner, B2B & Super Admin Endpoints
| Method & Path | Purpose | Auth / Role |
|---|---|---|
| `POST /api/alerts/:sessionId/reply` | Send owner quick reply | `owner` (matching tag owner) |
| `POST /api/alerts/:sessionId/claim` | Guardian claims Child SOS | `owner` / consented `guardian` |
| `POST /api/alerts/:sessionId/block` | Block finder fingerprint & file abuse report | `owner` |
| `POST /api/admin/roles/assign` | Assign `owner` or `org_admin` + sync Firebase Custom Claims | `super_admin` |
| `POST /api/admin/batches` | Generate up to 500 non-sequential tags + signed print CSV URL | `super_admin` |
| `POST /api/admin/abuse/:reportId/moderate` | Resolve/dismiss report, apply optional global ban | `super_admin` |
| `POST /api/webhooks/whatsapp` | Meta WhatsApp delivery/read/reply callback | `X-Hub-Signature-256` HMAC |
| `POST /api/webhooks/telephony` | Exotel/Knowlarity call event callback | Webhook shared secret HMAC |
| `POST /api/account/export` & `DELETE /api/account` | DPDP Act 2023 data export & erasure cascade | `owner` |
