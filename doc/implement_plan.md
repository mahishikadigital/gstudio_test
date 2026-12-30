# Implementation Plan (Living Engineering Roadmap) — QR Scan

> **Note:** Phase 1 (docs suite, RBAC synchronization, Firestore rule hardening, and client hygiene fixes) is complete. This living document tracks remaining execution steps to graduate QR Scan from **MVP** to **Production SaaS**.

---

## Completed Track — Phase 1 Hardening & Documentation
- [x] Audit entire codebase (`src/`, `firestore.rules`, `firebase-blueprint.json`, `vercel.json`, `bun.lock`).
- [x] Sync `firestore.rules` with `firebase-blueprint.json` (`roleAssignments`, `Organisation.adminEmail`, pre-assigned school binding).
- [x] Close reachable rule loopholes: unpaid direct active tag minting, orphaned `tagPrivate` create, `orders` pack/qty mismatch, spoofed `simulatedComms` entries, and unowned `abuseReports`.
- [x] Validate rules with `@firebase/eslint-plugin-security-rules` (0 errors) and deploy live via `DeployRules`.
- [x] Apply client hygiene fixes: CSV formula neutralization, `crypto.getRandomValues()` for refs/batch codes/device IDs, production email redaction in Firestore error logs, and `vercel.json` HTTP security headers.
- [x] Deliver complete 14-file documentation suite in `doc/`.

---

## Next Track — Phase 2 Backend & Live Integrations

### Step 1: Add Server Layer (`server.ts` / Cloud Functions)
1. Mount Express with `vite.middlewares` in dev (`"dev": "tsx server.ts"`) or deploy Cloud Functions v2 (region: `asia-south1` Mumbai for India latency & data residency).
2. Add middleware: strict CORS allowlist, Helmet-equivalent headers, JSON body limits (`<= 100kb`), request correlation IDs, structured JSON logger, and per-IP + per-token rate limiting (Redis / Upstash / Cloud Armor).
3. Verify Firebase Auth ID tokens (`verifyIdToken`) on all authenticated routes.

### Step 2: Live OTP & Anti-Abuse Gate
1. Implement `POST /api/public/otp/send` and `POST /api/public/otp/verify` backed by MSG91 / Twilio Verify.
2. Hash mobile numbers with a server-side pepper (`HMAC-SHA256`) for `finderFingerprint` so raw phone numbers never persist in `alertSessions` or `blockRules`.
3. Issue a short-lived signed OTP session token (`10 min` TTL, scoped to `publicToken` + `finderFingerprint`).
4. Require that token inside `POST /api/public/alerts` and move `alertSessions`/`alertStatus` writes exclusively server-side.

### Step 3: Live WhatsApp, 60s SMS Fallback & Masked Voice
1. Integrate Meta WhatsApp Business Cloud API template messages for vehicle alerts and Child SOS fan-out.
2. Replace client-side fallback timer with a delayed Cloud Task (60s ETA) checking acknowledgment state before triggering DLT-registered SMS fallback.
3. Integrate Exotel / Knowlarity click-to-call masked bridge; persist call status callbacks via webhook with signature verification.
4. Remove client write access to `simulatedComms` in production (replace with server-written `notificationLogs`).

### Step 4: Live Payments & Removal of Temporary Test Mode
1. Implement `POST /api/orders/create` (server computes authoritative price from catalog — ignores any client-sent amount!).
2. Implement `POST /api/webhooks/razorpay` (verifies `X-Razorpay-Signature` HMAC-SHA256 using raw request body; checks idempotency key; mints `publicTags`, `tagPrivate`, `tagCodes`, and `orders` atomically).
3. **Critical Launch Gate**: Delete the temporary `testModeEnabled` / `₹0–₹1` checkbox from `BuyTagCheckout.tsx`, delete `amountOverrideInr` from `purchasePaidTagPack`, and tighten `firestore.rules` to revoke direct client creation of `orders`, `publicTags`, and `tagPrivate`.

### Step 5: Automated Security Test Suite & Dependency Upgrades
1. Add `@firebase/rules-unit-testing` and convert all 16 payloads in root `security_spec.md` into executable CI tests (`firestore.rules.test.ts`).
2. Add GitHub Actions workflow running `tsc --noEmit`, `eslint firestore.rules`, `bun audit`, `vite build`, and rules emulator tests on every PR.
3. Track upstream upgrades for `firebase` (transitively resolving `@grpc/grpc-js`) and `eslint` / `@firebase/eslint-plugin-security-rules` (resolving `minimatch`).

---

## Verification Matrix (Before Marking Phase 2 Complete)

| Check | Tool / Method | Pass Criteria |
|---|---|---|
| Type safety | `npm run lint` (`tsc --noEmit`) | Exit 0 |
| Rules lint | `npx eslint firestore.rules` | 0 errors, 0 warnings |
| Rules emulator TDD | `firestore.rules.test.ts` | 16/16 adversarial payloads return `PERMISSION_DENIED` |
| Payment tampering | Submit `amountInr: 1` for ₹549 pack | Server charges ₹549 / rejects tampered request |
| OTP bypass | Call alert API without valid OTP token | HTTP `401 Unauthorized` |
| Production build | `npm run build` | Clean bundle with zero secrets leaked in `dist/` |
| Dependency audit | `bun audit` | Zero High/Critical runtime advisories |
