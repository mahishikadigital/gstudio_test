# Project Memory & Decision Log — QR Scan

Durable record of confirmed product requirements, architectural decisions, account bindings, bugs resolved, and open follow-ups.

---

## 1. Confirmed Account & Role Bindings
| Email | Role | Org Assignment | Notes |
|---|---|---|---|
| `mahishika.digital@gmail.com` | `super_admin` | Platform-wide (`org_prestige_rwa` owner seed) | Permanently locked Super Admin; cannot be downgraded via UI |
| `pintu.collegedunia@gmail.com` | `org_admin` | `org_nps_indiranagar` (NPS Indiranagar) | Pre-assigned B2B School Admin; sees B2B section + Tools only |
| `designerpin2@gmail.com` | `owner` | None | Single Owner account; sees Owner Dashboard + Tools only |
| Any other Google account | `owner` | None | Least-privilege default unless reassigned in `/admin/users` |

## 2. Merchant Payment Configuration
- Single merchant UPI address controlled by `VITE_MERCHANT_UPI_ID` (fallback `'qrscan.payments@okaxis'` in `src/lib/paymentConfig.ts`).
- Payee name: `QR Scan Safety Tags`.
- **Temporary MVP Flag Active**: User requested a temporary **test mode tick mark** on checkout to enter `₹0` or `₹1` while testing MVP flow. **Do not remove until user confirms testing is finished**, then remove from `BuyTagCheckout.tsx`, `qrscanService.ts`, and `firestore.rules` (`orders.amountInr`).

## 3. Chronological Architectural Decisions
1. **Public Zero-Login Scan with OTP Verification**: Scanning `/t/:token` requires zero account login. Contacting the owner verifies the finder's mobile number via 6-digit OTP (mapped to mobile fingerprint for anti-abuse blocking) — currently simulated client-side with Comms Simulator tray; planned to move server-side in Phase 2.
2. **Hierarchical URL Architecture**: Replaced single cluttered dashboard views with dedicated URLs:
   - Owner: `/owner/family-tags`, `/owner/alert-history`, `/owner/guardians`, `/owner/blocked-devices`, `/owner/buy-tag`, `/owner/activate`
   - B2B: `/b2b/overview`, `/b2b/roster`, `/b2b/batches`
   - Super Admin: `/admin/users`, `/admin/batches`, `/admin/organisations`, `/admin/abuse-queue`, `/admin/tag-lookup`, `/admin/orders`
3. **3-Way Scanner Hero Stage (320–340px Tall)**: Upgraded top scanner bar to `min-h-[320px] sm:min-h-[340px]` with `h-16 sm:h-[72px]` large input box and large typeface on desktop & mobile, supporting (1) QR Camera/Image (`jsQR`), (2) Public Token, and (3) printed Tag Code (`QRS-V4821` / `QRSV4821`).
4. **Dual Menu Bar Auth Buttons**: **Login** (routes strictly to user's own dashboard) vs **Create Free Account** (creates free Owner account and routes to `/owner/buy-tag`).
5. **Typography & Accessible Theme**: Adopted **Poppins** globally (`JetBrains Mono` for codes/tabular numbers), upgraded status colors to WCAG AA (`>= 4.5:1`), added `:focus-visible` outlines, and enforced `>= 40–44px` mobile touch targets.
6. **Documentation Convention (Confirmed 2026-12-30)**:
   - Docs live in `doc/` (14 files) with underscore filename `doc/security_specs.md`.
   - Docs clearly separate **Current State (Implemented MVP)** from **Production Target State (Planned)**.
   - Safe Firestore rule fixes & client hygiene applied immediately; ₹0/₹1 test mode retained as temporary until launch.

## 4. Major Bugs & Security Issues Resolved
- **Vercel Sign-In Error (`auth/unauthorized-domain`)**: Surfaced actionable domain-allowlist error message in `App.tsx` explaining how to add external hostnames (e.g. `gstudiotest.vercel.app`) in Firebase Auth Authorized Domains.
- **Duplicate `TAG_PACK_CATALOG` / Missing `react-router-dom`**: Resolved build/transform errors.
- **"Every User Logged Into Super Admin"**: Fixed `App.tsx` unconditionally displaying all 4 sidebar groups; now isolated strictly by `isAdmin` / `isB2bAdmin` / `isOwnerOnly` with `<Routes>` guards.
- **New User Seeding Crash (`tagCodes/QRS-V4821` collision)**: Restricted `seedStarterWorkspaceIfEmpty` strictly to `isSuperAdminEmail(user.email)`.
- **Stale `onSignIn` Prop References**: Updated remaining references in `PublicLandingPage.tsx` footer and B2B section to `onLogin` / `onCreateAccount`.
- **Firestore Rules Drift & Hardening (2026-12-30)**:
  - Restored missing `/roleAssignments/{emailKey}`, `Organisation.adminEmail`, `isPreAssignedSchoolAdmin`, and `hasAssignedOrgRole` rules in `firestore.rules` and deployed live.
  - Closed unpaid direct active `publicTags` creation bypass (requires atomic `orders/{batchId}`).
  - Added atomic `publicTags` check on `tagPrivate` create.
  - Enforced `orders` `packType ↔ quantity ↔ issuedTokens.size()` integrity.
  - Enforced `simulatedComms` session authenticity (`otp` has empty `sessionId`; others require `existsAfter(alertSessions)`).
  - Enforced `abuseReports` ownership check against `publicTags`.
  - Fixed CSV formula injection in `downloadCsvFile`, replaced `Math.random()` with `crypto.getRandomValues()` in refs/batch codes/device IDs, redacted emails in production Firestore error logs, and added safe HTTP security headers to `vercel.json`.

## 5. Known Open Follow-Ups (Next Sprint)
- Remove temporary ₹0/₹1 test payment checkbox once user finishes MVP testing.
- Update live `VITE_MERCHANT_UPI_ID` when user provides final merchant UPI handle.
- Build Express/Cloud Functions backend (`/api/*`) for real MSG91 OTP, Meta WhatsApp Cloud API, 60s DLT SMS fallback, Exotel masked calls, and Razorpay HMAC webhooks.
- Add automated `firestore.rules.test.ts` emulator test suite covering all 16 payloads in root `security_spec.md`.
- Upgrade transitive dependencies flagged by `bun audit` (`@grpc/grpc-js` via `firebase`; `minimatch` via `eslint` tooling).
- Migrate role bootstrap checks to Firebase Auth Custom Claims before broad public rollout.
