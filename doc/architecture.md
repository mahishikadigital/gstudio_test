# System Architecture — QR Scan

This document separates **Current State (Implemented MVP)** from **Production Target State (Planned SaaS)** so engineers always know what runs live today versus what is scheduled for backend rollout.

---

## 1. Current State Architecture (Implemented MVP)

QR Scan currently runs as a **React 19 + TypeScript + Vite 8 Single-Page Application (SPA)** communicating directly with **Firebase Authentication (Google Sign-In)** and **Cloud Firestore Enterprise** (named database ID: `ai-studio-51a2505d-8099-482a-b80f-fa9f50a2f6a1`). All authorization, PII isolation, and schema enforcement happen inside `firestore.rules`.

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                          BROWSER / MOBILE WEB CLIENT                         │
│                    React 19 · TypeScript · Tailwind v4 · Poppins             │
│                                                                              │
│  ┌──────────────────────────┐  ┌──────────────────────────────────────────┐  │
│  │  Public Routes (No Auth) │  │    Authenticated Role-Isolated Routes    │  │
│  │  /        Landing + Hero │  │  /owner/*  Family Tags, Alerts,          │  │
│  │           Scanner (340px)│  │            Guardians, Blocks, Buy,       │  │
│  │  /buy     Tag Storefront │  │            Activate Tag                  │  │
│  │  /public  Home Preview   │  │  /b2b/*    Overview, Roster, Batches     │  │
│  │  /t/:tok  Zero-PII Scan  │  │  /admin/*  Users & Roles, Batches, Orgs, │  │
│  │           EN/HI + SimOTP │  │            Abuse, Lookup, Orders         │  │
│  └────────────┬─────────────┘  │  /finder-studio   390px QA Simulator     │  │
│               │                └────────────────────┬─────────────────────┘  │
│               │                                     │                        │
│               ▼                                     ▼                        │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │      Client Service Layer (src/lib/qrscanService.ts, paymentConfig.ts) │  │
│  │   jsQR decode · qrcode.react · CSV export · UPI URI builder · BatchOps │  │
│  └──────────────────────────┬───────────────────────────┬─────────────────┘  │
└─────────────────────────────┼───────────────────────────┼────────────────────┘
                              │ HTTPS / WebChannel        │ Google OAuth Popup
                              ▼                           ▼
┌─────────────────────────────────────────┐   ┌────────────────────────────────┐
│   Cloud Firestore (Named DB)            │   │   Firebase Authentication      │
│   ai-studio-51a2505d-8099-482a-b80f-... │   │   Google Provider Only         │
│   Default-Deny Rules + 8 Pillars        │   │   email_verified == true       │
│                                         │   └────────────────────────────────┘
│  Zero-PII Public Get Only:              │
│   • publicTags  • tagCodes  • alertStatus
│  Owner / Admin Private Data:            │
│   • users  • tagPrivate  • guardians    │
│   • alertSessions  • orders             │
│   • abuseReports  • blockRules          │
│  B2B Anonymized Wall:                   │
│   • organisations  • tagBatches         │
│   • orgRoster (unitAlias + status only) │
│  Governance & MVP Logs:                 │
│   • admins  • roleAssignments           │
│   • simulatedComms                      │
└─────────────────────────────────────────┘
```

### Trust Boundaries (Current State)
1. **Unauthenticated Public Boundary**: Zero-login finders can `get` exact documents in `publicTags`, `tagCodes`, and `alertStatus` (never `list`). They may create `alertSessions` + `alertStatus` + `simulatedComms` only for existing `active`/`lost_mode`/`grace` tags when not blocked by `blockRules`.
2. **Authenticated Owner Boundary**: `email_verified == true` users can read/manage only documents where `ownerId == request.auth.uid` (or `buyerUid == request.auth.uid` for orders). They cannot see `b2b` or `admin` routes or data.
3. **B2B Privacy Wall Boundary**: `org_admin` users access only their assigned `organisations`, `tagBatches`, `orgRoster`, and org-scoped `publicTags`. They are mathematically blocked from reading `tagPrivate`, `guardians`, `users`, or `alertSessions`.
4. **Super Admin Boundary**: Locked to verified `mahishika.digital@gmail.com` or `/admins/{uid}`.

### Key Architectural Characteristics (MVP)
- **Routing**: `react-router-dom` v7 client-side routing with `vercel.json` fallback rewrite (`/(.*) → /index.html`).
- **Real-Time Sync**: `onSnapshot` listeners bound strictly to `alertSessions` and `simulatedComms` (owners/admins only) and single-doc `alertStatus/{sessionId}` (finder reply view).
- **Offline / Startup Check**: `src/lib/firebase.ts` runs `testConnection()` against `test/connection` to surface offline misconfigurations early.
- **UI Asset Bundling**: Static assets under `src/assets/images/` imported via ES modules so Vite bundles/hashes them cleanly.

---

## 2. Production Target State Architecture (Planned Phase 2–3)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    CLIENT APPS (Web / Mobile PWA)                       │
│   Public Scanner (/t/:token)  ·  Owner / B2B / Super Admin Consoles     │
└────────────────────────────────────┬────────────────────────────────────┘
                                     │ HTTPS + App Check + Bearer ID Token
                                     ▼
┌─────────────────────────────────────────────────────────────────────────┐
│              CLOUD RUN / EDGE API GATEWAY (asia-south1)                 │
│   WAF · IP & Token Rate Limiter · CORS Allowlist · Correlation Logging  │
├─────────────────────────────────────────────────────────────────────────┤
│                     APPLICATION BACKEND (/api/*)                        │
│  ┌──────────────────┐  ┌───────────────────┐  ┌──────────────────────┐  │
│  │ Auth & RBAC Svc  │  │ Finder Alert Svc  │  │ Commerce & Batch Svc │  │
│  │ Custom Claims +  │  │ Server OTP Verify │  │ Server Catalog Price │  │
│  │ roleAssignments  │  │ HMAC Fingerprint  │  │ Razorpay HMAC Hook   │  │
│  │ Audit Trail      │  │ Signed OTP Token  │  │ Atomic Tag Issuance  │  │
│  └────────┬─────────┘  └─────────┬─────────┘  └──────────┬───────────┘  │
└───────────┼──────────────────────┼───────────────────────┼──────────────┘
            │                      │                       │
            ▼                      ▼                       ▼
┌─────────────────────┐  ┌─────────────────────┐  ┌───────────────────────┐
│  Firestore (Server  │  │  Async Job Queue    │  │  External Providers   │
│  Admin SDK Only for │  │  (Cloud Tasks)      │  │  • MSG91 / Verify OTP │
│  Sensitive Writes)  │  │  • 60s SMS Fallback │  │  • Meta WhatsApp API  │
│  • PITR Backups     │  │  • Renewal Reminders│  │  • DLT SMS Gateway    │
│  • Immutable Audit  │  │  • Print Fulfillment│  │  • Exotel Masked Call │
│    Logs Collection  │  │                     │  │  • Razorpay / UPI PG  │
└─────────────────────┘  └─────────────────────┘  └───────────────────────┘
```

### Key Upgrades Moving to Production
| Concern | Current MVP | Production Target |
|---|---|---|
| **OTP Verification** | Client-side generated & compared; logged in `simulatedComms` | Server-side MSG91/Twilio Verify issuing short-lived signed JWT |
| **Alert Dispatch & Fallback** | Client writes `alertSessions` directly + client-triggered fallback | Server verifies OTP JWT, checks Redis rate limits, dispatches WhatsApp, schedules 60s Cloud Task SMS fallback |
| **Masked Voice Calling** | Simulated bridge number (`+91 80 4719 XXXX`) | Exotel / Knowlarity click-to-call dual-leg bridge |
| **Checkout & Issuance** | Client UPI QR + manual UTR + temporary ₹0/₹1 test tick | Server-side order creation + Razorpay/Cashfree HMAC webhook minting tags atomically |
| **RBAC Claims** | Email bootstrap + `/roleAssignments` + `users` doc sync | Firebase Auth Custom Claims (`role`, `orgId`) minted server-side + instant token revocation |
| **Data Residency & Logs** | Client console error logging (email redacted in prod) | Google Cloud Logging + SIEM alerts in `asia-south1` (Mumbai) for DPDP Act 2023 alignment |

---

## 3. Application Route Map

| Route Pattern | Access Level | Component | Purpose |
|---|---|---|---|
| `/` | Public (when signed out) | `PublicLandingPage` | Marketing story, 320–340px scanner hero, Login / Create Free Account |
| `/public` | Public (always) | `PublicLandingPage` | Signed-in preview of public homepage |
| `/buy` | Public (always) | `BuyTagCheckout` | D2C tag storefront with compact sticky scanner |
| `/t/:publicToken` | Public (always, zero login) | `MobileFinderView` | Live QR scan destination (EN/HI, OTP, alert, SOS, 112/1098) |
| `/owner/family-tags` | `owner`, `super_admin` | `OwnerDashboard` | Manage tags, Lost Mode, quiet hours, plate last-4, QR download |
| `/owner/alert-history` | `owner`, `super_admin` | `OwnerDashboard` | Real-time alerts, quick replies, SOS claim, resolve, block/report |
| `/owner/guardians` | `owner`, `super_admin` | `OwnerDashboard` | Up to 4 priority emergency guardians & consent status |
| `/owner/blocked-devices` | `owner`, `super_admin` | `OwnerDashboard` | Active per-tag/global finder block rules |
| `/owner/buy-tag` | `owner`, `super_admin` | `OwnerDashboard` | Authenticated additional tag purchase |
| `/owner/activate` | `owner`, `super_admin` | `TagActivationFlow` | 2-minute PIN-verified tag claim & configuration |
| `/b2b/overview` | `org_admin`, `super_admin` | `B2bConsole` | Activation KPIs & organisation summary |
| `/b2b/roster` | `org_admin`, `super_admin` | `B2bConsole` | Anonymized unit/student alias assignment, nudges, CSV export |
| `/b2b/batches` | `org_admin`, `super_admin` | `B2bConsole` | Assigned print batch summaries |
| `/admin/users` | `super_admin` only | `AdminConsole` | Email-based Owner/B2B role assignment & live user directory |
| `/admin/batches` | `super_admin` only | `AdminConsole` | Non-sequential QR batch generator + QR preview + print CSV |
| `/admin/organisations` | `super_admin` only | `AdminConsole` | Create/manage RWA, School & Dealer partners with `adminEmail` |
| `/admin/abuse-queue` | `super_admin` only | `AdminConsole` | Moderate harassment reports & issue global bans |
| `/admin/tag-lookup` | `super_admin` only | `AdminConsole` | Support lookup across all tags & admin status override (`revoke`) |
| `/admin/orders` | `super_admin` only | `AdminConsole` | Paid/refunded tag orders ledger |
| `/finder-studio` | Any signed-in user | `MobileFinderView` (embedded) | 390px live preview & zero-PII JSON payload verifier |
