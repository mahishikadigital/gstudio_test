# Security Specifications — QR Scan

This specification captures the threat model, RBAC matrix, **loopholes identified and fixed during this hardening pass**, **remaining MVP architectural gaps requiring backend rollout**, dependency audit findings, and the mandatory pre-launch checklist.

> **Important Note:** While Firestore security rules are hardened, linted with zero errors, and deployed live, always perform an independent review and complete the **Pre-Launch Exit Checklist** below before broad public consumer rollout.

---

## 1. Threat Model & Trust Boundaries

| Entry Point / Surface | Caller Trust Level | Sensitive Data at Risk | Primary Safeguard |
|---|---|---|---|
| `/t/:publicToken` & Scanner Bar | Untrusted / Anonymous | Owner phone, full plate, child identity | Zero-PII split (`publicTags` / `tagCodes` only), exact `get` only, public `list` forbidden |
| Alert Creation (`alertSessions`) | Untrusted / Anonymous (MVP sim OTP) | Harassment, spam, denial-of-wallet | Per-tag + global `blockRules` enforced in rules, active/lost_mode/grace tag check, strict field size bounds |
| Owner Dashboard (`/owner/*`) | Authenticated (`email_verified == true`) | Private labels, phones, guardians, alerts, orders | `ownerId == request.auth.uid` enforced in rules + UI route guard |
| B2B Console (`/b2b/*`) | Assigned `org_admin` (`email_verified == true`) | Cross-tenant leakage, resident PII | Strict `orgId` scoping, zero access to `tagPrivate`/`users`/`guardians`/`alertSessions` |
| Super Admin (`/admin/*`) | `mahishika.digital@gmail.com` or `/admins/{uid}` | Platform-wide takeover, abuse bans, role assignment | Verified email + `/admins/{uid}` gate; role management locked to Super Admin |
| Checkout & UPI QR (`/buy`, `/owner/buy-tag`) | Public → Authenticated | Payment tampering, unpaid tag minting | Atomic `orders` + `publicTags` check; **temporary ₹0/₹1 test tick flagged for removal** |
| CSV Exports (B2B & Super Admin) | Authenticated Admin / B2B | Spreadsheet formula injection | Leading `= + - @ \t \r` cells prefixed with `'` |

---

## 2. Role-Based Access Control (RBAC) Matrix

| Resource | Anonymous Finder | Owner (`owner`) | B2B Admin (`org_admin`) | Super Admin (`super_admin`) |
|---|---|---|---|---|
| `publicTags` | `get` by exact token | `get`, `list` own, `create` unactivated w/ order, `update` own | `get`, `list` matching `orgId` | Full |
| `tagCodes` | `get` by exact code | `create` w/ owned `publicTag` | `get` | Full |
| `alertStatus` | `get` by exact `sessionId` | `update` own | — | Full |
| `tagPrivate` | Denied | `get`, `list`, `create` w/ order, `update` w/ matching PIN | **Denied (Privacy Wall)** | Full |
| `users` | Denied | `get`, `update` safe fields only (no role change) | Same (self only; assigned role synced from `roleAssignments`) | Full (`list` all) |
| `guardians` | Denied | Full CRUD own | **Denied** | Full |
| `alertSessions` | `create` (unblocked active tag) | `get`, `list`, `update` own | **Denied** | Full |
| `simulatedComms` | `create` (OTP or matched session) | `get`, `list` own | **Denied** | Full |
| `orders` | Denied | `get`, `list`, `create` own | — | Full (`update` status) |
| `organisations` | Denied | Denied | `get`, `list`, `update` safe fields on assigned `orgId` | Full |
| `tagBatches` | Denied | Denied | `get`, `list` matching `orgId` | Full |
| `orgRoster` | Denied | Atomic `status` sync on activation only | `get`, `list`, `update` alias/reminder only | Full |
| `abuseReports` | Denied | `create` on owned tag, `get`/`list` own | Denied | Full (`update` status/action) |
| `blockRules` | Denied | `create`/`update`/`delete` `tag`-scoped own | Denied | Full (incl. `global` bans) |
| `roleAssignments` | Denied | `get`/`list` own verified email only | `get`/`list` own verified email only | Full |
| `admins` | Denied | Denied | Denied | Full |

---

## 3. Security Loopholes Identified & Fixed (This Pass)

| Area | Issue Found | Impact | Status | Fix Applied |
|---|---|---|---|---|
| **Firestore Rules vs Blueprint Drift** | `firestore.rules` lacked `match /roleAssignments/{emailKey}`, `Organisation.adminEmail`, and pre-assigned school admin binding (`pintu.collegedunia@gmail.com` → `org_nps_indiranagar`). | High (broken RBAC & potential failed isolation) | **Fixed & Deployed** | Synchronized `firestore.rules` with `firebase-blueprint.json`; added `isValidRoleAssignment`, `isPreAssignedSchoolAdmin`, `hasAssignedOrgRole`, and `adminEmail` checks. |
| **Unpaid Direct Active Tag Minting** | `publicTags` create allowed any verified user to mint `status: 'active'` directly without an `orders` record. | High | **Fixed & Deployed** | Removed direct `status == 'active'` create branch; non-admins must create `status == 'unactivated'` atomically paired with an owned `orders/{batchId}` doc (`existsAfter`). |
| **Orphaned Private Tag Creation** | Non-admin `tagPrivate` create did not verify a paired `publicTags` document existed. | Medium | **Fixed & Deployed** | Added `existsAfter(/publicTags/{publicToken})` matching `ownerId == request.auth.uid`. |
| **Order Pack / Quantity Mismatch** | `orders` rule accepted any `quantity` (1–2) and `issuedTokens` length independent of `packType`. | Medium | **Fixed & Deployed** | Enforced `family_combo ↔ quantity 2 ↔ 2 tokens` and single packs `↔ quantity 1 ↔ 1 token`. |
| **Spoofed Comms Log Injection** | `simulatedComms` allowed unauthenticated writes for any valid `publicToken` without verifying `sessionId`. | Medium | **Fixed & Deployed** | Required `channel == 'otp'` to have `sessionId == ''`; all other channels must atomically match an `alertSessions/{sessionId}` on the same `publicToken`. |
| **Unowned Abuse Reports** | `abuseReports` create did not verify the referenced `publicToken` belonged to the caller. | Medium | **Fixed & Deployed** | Added `exists(/publicTags/{publicToken})` ownership check. |
| **CSV Formula Injection** | `downloadCsvFile` escaped quotes but allowed leading `=`, `+`, `-`, `@` formulas in exported aliases/notes. | Medium | **Fixed** | Neutralized leading `=`, `+`, `-`, `@`, `\t`, `\r` cells with a leading apostrophe `'`. |
| **Weak Randomness on Refs** | `batchCode`, `paymentRef`, `sessionTxRef`, and simulator device ID used `Math.random()`. | Low | **Fixed** | Replaced with `crypto.getRandomValues()` across `qrscanService.ts`, `BuyTagCheckout.tsx`, and `CommsSimulatorDrawer.tsx`. |
| **Production Error Log PII** | `handleFirestoreError` logged full user email to browser console in production builds. | Low | **Fixed** | Redacts email local-part (`***@domain`) automatically when `import.meta.env.PROD` is true. |
| **Missing HTTP Security Headers** | `vercel.json` had SPA rewrites only, with no response hardening headers. | Medium | **Fixed** | Added `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, and HSTS while preserving iframe preview compatibility. |

### Static Security Safeguards Verified
- **Zero Hardcoded Private Secrets**: Client uses only public Firebase web config and `VITE_MERCHANT_UPI_ID`. `GEMINI_API_KEY` stays server-side in `.env.example`.
- **No Raw HTML / Script Injection**: Zero `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`, `document.write`, `eval`, or `new Function` usage across `src/`.
- **Strict Rules Order**: Global default-deny first, auth/static schema checks before `get()`/`exists()`, server timestamp enforcement (`request.time`), `isValidId()` path guards, and zero blanket `allow list: if isSignedIn();`.
- **Rules Linter**: `npx eslint firestore.rules` (`@firebase/eslint-plugin-security-rules`) passed with **0 errors / 0 warnings**.
- **Phase 0 Attack Spec**: Root `/security_spec.md` expanded to 16 adversarial test payloads.

---

## 4. Known MVP Gaps & Production Mitigations (Tracked — Do NOT Ignore)

| Gap (Current MVP) | Risk | Production Mitigation (Phase 2) |
|---|---|---|
| **Temporary ₹0/₹1 Test Payment Tick** (`BuyTagCheckout.tsx` + `orders.amountInr >= 0`) | Users could enter `₹0`/`₹1` instead of catalog price | **MUST remove** checkbox & `amountOverrideInr` before public launch; move payment capture + order minting to server-side Razorpay/Cashfree HMAC webhooks. |
| **Client-Side OTP Simulation** (`MobileFinderView.tsx`) | Anyone calling Firestore directly can bypass client OTP UI | Move OTP send/verify to `/api/public/otp/*` (MSG91/Twilio Verify) issuing a short-lived signed JWT required by `/api/public/alerts`. |
| **Client-Triggered 60s SMS Fallback** (`alertSessions` Action 2) | Unauthenticated caller could flip `whatsapp_sent → sms_fallback_sent` early | Move escalation exclusively to server-side Cloud Tasks (60s delay). |
| **Unbounded Public Alert Rate** (no server IP rate limiter) | Determined attacker could spam alerts using rotating `finderFingerprint` values | Add server-side IP + phone-hash rate limits, Firebase App Check (reCAPTCHA v3), and Cloud Armor WAF. |
| **Plaintext `activationPin` in `tagPrivate`** | Exposed if owner account is compromised | Store salted `scrypt`/SHA-256 hash (`activationPinHash`) verified server-side with lockout. |
| **Email Bootstrap Checks in Rules** (`mahishika.digital@gmail.com`, `pintu.collegedunia@gmail.com`) | Operational coupling to hardcoded emails | Migrate to server-assigned Firebase Auth Custom Claims (`role`, `orgId`) + audit-logged admin promotions. |

---

## 5. Dependency Audit Summary (`bun audit`)

Read-only audit executed on 2026-12-30 identified **3 transitive advisories** (no direct app code exposure; monitor upstream updates):

| Package | Severity | Path | Action |
|---|---|---|---|
| `@grpc/grpc-js@1.9.16` | High / Low | `firebase > @firebase/firestore-compat > @firebase/firestore > @grpc/grpc-js` | Node.js server-side gRPC TLS/error-message advisories (browser SPA uses WebChannel/fetch). Upgrade `firebase` in Phase 2 dependency sprint. |
| `minimatch@11.0.10` | Moderate | `eslint` & `@firebase/eslint-plugin-security-rules` (build/dev tooling) | ReDoS/CPU DoS in lint config matching only (never runs in browser). Upgrade dev tooling in Phase 2 sprint. |

---

## 6. Pre-Launch Exit Checklist

- [ ] Remove the temporary **₹0/₹1 Test Mode** checkbox from `BuyTagCheckout.tsx` and `amountOverrideInr` from `qrscanService.ts`.
- [ ] Enforce real Razorpay/Cashfree order creation + HMAC webhook verification; revoke direct client writes to `orders`, `publicTags`, and `tagPrivate`.
- [ ] Replace simulated OTP, WhatsApp, SMS fallback, and masked call bridge with live server-side providers.
- [ ] Enable Firebase App Check and server-side rate limiting on all public scan/alert endpoints.
- [ ] Convert all 16 payloads in root `/security_spec.md` into automated emulator CI tests (`firestore.rules.test.ts`).
- [ ] Add all production custom domains to Firebase Authentication Authorized Domains.
- [ ] Configure Google Cloud Monitoring alerts (per `log_management.md`) and confirm DPDP Act privacy policy & consent notices.
- [ ] Complete an external review/penetration test of `firestore.rules` and `/api/*` before large-scale marketing.
