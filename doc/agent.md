# AI Agent Operating Guide — QR Scan

Read this document **before** making edits to the QR Scan codebase so you preserve privacy boundaries, RBAC locks, visual consistency, and schema synchronization.

---

## 1. Project Snapshot
- **App**: QR Scan — Privacy-First Physical Safety Tag Platform (urban vehicles, school-age children, families, RWAs, schools).
- **Stack**: React 19, TypeScript, Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`), React Router v7, Firebase v13 (Google Auth + Cloud Firestore Enterprise named DB `ai-studio-51a2505d-8099-482a-b80f-fa9f50a2f6a1`), `jsqr`, `qrcode.react`, `lucide-react`, `motion`.
- **Fonts**: **Poppins** (UI & display) + **JetBrains Mono** (codes, PINs, tokens, tabular counters).

## 2. Key Files Map

| Path | Responsibility |
|---|---|
| `src/App.tsx` | Auth state, strict RBAC flags (`isAdmin`, `isB2bAdmin`, `isOwnerOnly`), Login vs Create Free Account routing, role-isolated sidebar & `<Routes>` guards |
| `src/lib/firebase.ts` | Firebase initialization with explicit `firestoreDatabaseId`, startup `testConnection()`, `handleFirestoreError()` (redacts email in prod) |
| `src/lib/qrscanService.ts` | All Firestore CRUD/batch operations, 3-way scanner resolution, RBAC profile/assignment helpers, CSV export, `TAG_PACK_CATALOG` |
| `src/lib/paymentConfig.ts` | Single merchant UPI ID (`VITE_MERCHANT_UPI_ID`) and `buildUpiPaymentUri()` |
| `src/lib/i18n.ts` | Bilingual English (`en`) & हिन्दी (`hi`) copy dictionary for finder screen |
| `src/types/qrscan.ts` | Authoritative TypeScript interfaces matching `firebase-blueprint.json` |
| `src/components/PublicLandingPage.tsx` | Public story page, Login & Create Free Account buttons, hero scanner mount |
| `src/components/StickyScannerBar.tsx` | `variant="hero"` (320–340px tall stage) & `variant="compact"` (`/buy`), 3-way QR/Token/Tag Code scanner |
| `src/components/MobileFinderView.tsx` | Zero-login `/t/:publicToken` EN/HI flow, OTP sim, WhatsApp/SMS fallback, masked call, Child SOS, `112`/`1098` helplines |
| `src/components/BuyTagCheckout.tsx` | Public & owner UPI checkout + **temporary ₹0/₹1 test mode checkbox** |
| `src/components/TagActivationFlow.tsx` | 2-minute PIN-verified tag claim & setup |
| `src/components/OwnerDashboard.tsx` | `/owner/*` (6 dedicated sub-routes) |
| `src/components/B2bConsole.tsx` | `/b2b/*` (3 dedicated sub-routes, zero resident PII) |
| `src/components/AdminConsole.tsx` | `/admin/*` (6 dedicated sub-routes incl. `/admin/users` role assignment) |
| `src/components/CommsSimulatorDrawer.tsx` | QA drawer for OTP codes, simulated dispatches & test device fingerprint switcher |
| `src/components/StatusText.tsx` | WCAG AA accessible status badges/formatters |
| `firebase-blueprint.json` | Intermediate data schema (16 collections) |
| `firestore.rules` | Deployed zero-trust security rules (linted by `eslint.config.js`) |
| `security_spec.md` | Phase 0 TDD invariants & 16 adversarial payloads |
| `vercel.json` | SPA fallback rewrites + HTTP security headers |

## 3. Standard Agent Workflow
1. **Check Context & Rules**: Read `doc/rules.md` and `doc/memory.md` before changing auth, RBAC, schema, checkout, or scanner logic.
2. **Never Break Role Isolation**:
   - Do **NOT** grant `super_admin` to any email other than `mahishika.digital@gmail.com` (or `/admins/{uid}`).
   - Do **NOT** expose `/b2b/*` or `/admin/*` routes/sidebar links to `owner` accounts.
   - Do **NOT** expose `/owner/*` or `/admin/*` routes/sidebar links to `org_admin`-only accounts.
   - Only run `seedStarterWorkspaceIfEmpty` for Super Admin (prevents `tagCode` collisions for new signups).
3. **Database Changes**: Update `src/types/qrscan.ts` + `firebase-blueprint.json` + `firestore.rules` + `doc/database.md` in the same turn. Run `npx eslint firestore.rules` and deploy rules after every rule edit.
4. **Temporary Features**: Never delete the **₹0/₹1 Test Mode** tick in `BuyTagCheckout.tsx` unless the user explicitly tells you testing is complete and requests removal (then remove it from UI, service, and `firestore.rules` together).
5. **Pre-Done Verification Checklist**:
   - Run `npm run lint` (`tsc --noEmit`) — must pass.
   - Run `npm run build` — must succeed cleanly.
   - If `firestore.rules` changed: run `npx eslint firestore.rules` and redeploy rules.
   - Update `doc/memory.md` when making lasting architectural or business decisions.
   - Keep final user replies concise and plain-language (avoid unnecessary code dumps or jargon).

## 4. Common Pitfalls to Avoid
- Forgetting `firestoreDatabaseId` in `getFirestore(app, ...)` (breaks all reads/writes silently).
- Using `incoming()` / `request.resource` inside `allow read` or `allow delete` rules (causes NPE in rules engine).
- Writing `allow list: if isSignedIn()` without a `resource.data` filter (fails ESLint & creates scraping leak).
- Leaving `onSignIn` / stale prop names across `App.tsx`, `PublicLandingPage.tsx`, and `AdminConsole.tsx`.
- Adding `window.alert` / `window.open` (blocked inside AI Studio preview iframe).
- Adding `X-Frame-Options: DENY` (breaks preview embedding).
- Using `Math.random()` instead of `crypto.getRandomValues()`.
