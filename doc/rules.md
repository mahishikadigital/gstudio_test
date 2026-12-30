# Engineering, Security & Product Rules — QR Scan

These rules are **mandatory** for every engineer, contributor, and AI agent working in this repository.

---

## 1. Non-Negotiable Privacy & Child-Safety Rules
1. **Zero PII on Public Paths**: `publicTags`, `tagCodes`, and `alertStatus` MUST NEVER contain owner phone numbers, emails, full vehicle registration plates, child names, child photos, home addresses, or school names.
2. **Child Tag Public Title Lock**: Child safety tags must always display `'Verified Child Safety Tag'` on `publicTags.displayTitle` — never override with a child's name or grade.
3. **Always-Pinned Helplines**: Child tag scan views MUST always keep **112** and **1098** one-tap direct dial links visible regardless of tag status or language.
4. **B2B Privacy Wall**: `org_admin` accounts (RWAs/Schools/Dealers) MUST NEVER gain read access to `tagPrivate`, `users`, `guardians`, or `alertSessions`. B2B sees only `unitAlias` and lifecycle `status`.
5. **No Unauthenticated Collection Listing**: Never add `allow list` without an ownership/role predicate on any collection. `publicTags`, `tagCodes`, and `alertStatus` are exact-key `get` only for unauthenticated users.

## 2. RBAC & Auth Rules
6. **Single Locked Super Admin**: Only verified `mahishika.digital@gmail.com` (or UIDs explicitly in `/admins/{uid}`) may hold `super_admin`. Never allow self-escalation in `users` or `roleAssignments`.
7. **Default Least-Privilege Signup**: Every new public Google account MUST land as `owner` unless backed by an authoritative Super Admin `roleAssignments` record (or the bootstrap school binding `pintu.collegedunia@gmail.com` → `org_nps_indiranagar`).
8. **Enforce RBAC in Both UI and Rules**: Hiding a sidebar menu is UX only—every authorization decision MUST also be enforced in `firestore.rules` (and backend `/api/*` in Phase 2).
9. **Named Database ID Always**: Always initialize Firestore with `getFirestore(app, firebaseConfig.firestoreDatabaseId)`. Never fall back to `(default)`.

## 3. Firestore Rules & Schema Sync Rules
10. **Keep Blueprint, Types & Rules in Sync**: Whenever a collection or field changes, update **all four** together: `src/types/qrscan.ts`, `firebase-blueprint.json`, `firestore.rules`, and `doc/database.md`.
11. **Mandatory Rules Linting & Deploy**: Run `npx eslint firestore.rules` (must exit 0 with zero errors/warnings) after every rules change, then deploy rules (`DeployRules`).
12. **Eight Pillars Enforcement**: Keep global default-deny first, `isValidId()` on single-doc operations, standalone `isValid[Entity]()` helpers on both `create` and `update`, strict `hasAll`/`hasOnly` keys, `affectedKeys().hasOnly(...)` on every update branch, `request.time` server timestamps, and `existsAfter`/`getAfter` for atomic multi-doc writes.
13. **Bounded Queries Only**: Always attach `limit(...)` to Firestore queries; never unbounded `getDocs(collection(...))`. Reserve `onSnapshot` strictly for real-time views with cleanup unsubscribe functions.

## 4. Application Security & Temporary Flag Rules
14. **Secrets Stay Server-Side**: Never hardcode private API keys, webhook secrets, or credentials in client code or `VITE_*` vars. Document env placeholders in `.env.example`.
15. **Cryptographic Randomness**: Always use `crypto.getRandomValues()` for tokens, tag codes, activation PINs, OTPs, payment refs, batch codes, and fingerprints—never `Math.random()`.
16. **Safe Rendering & Exports**: Never use `dangerouslySetInnerHTML`, `innerHTML`, or `eval`. Neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`) in all CSV exports via `downloadCsvFile`.
17. **Iframe-Safe Security Headers**: Never add `X-Frame-Options: DENY` to `vercel.json` while previewing in embedded iframes; keep `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and HSTS.
18. **Temporary MVP Test Tick Removal Gate**: The **₹0/₹1 Test Mode** checkbox (`BuyTagCheckout.tsx`), `amountOverrideInr` (`qrscanService.ts`), and `orders.amountInr >= 0` (`firestore.rules`) are **temporary testing aids only**. When the user instructs going live for public traffic, remove all three and switch to server-verified catalog pricing.

## 5. UI, Code & Verification Rules
19. **Typography & Contrast**: Use **Poppins** globally (`JetBrains Mono` for codes/PINs/tabular numbers only). Maintain WCAG AA (`>= 4.5:1`) contrast and `>= 40–44px` touch targets on mobile.
20. **Tailwind Only**: Use Tailwind CSS v4 (`@import "tailwindcss";` in `src/index.css`) with no stray CSS files or inline style hacks.
21. **Verify Before Finishing**: Co-execute `npm run lint` (`tsc --noEmit`) and `npm run build` (plus `npx eslint firestore.rules` when rules changed) before completing any task.
