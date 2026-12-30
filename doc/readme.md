# QR Scan — Privacy-First Physical Safety Tag Platform

QR Scan lets urban families, vehicle owners, housing societies (RWAs), and schools stick waterproof, non-sequential QR safety tags on cars, two-wheelers, and school backpacks—allowing anyone who finds a vehicle or child to reach the owner or guardians **without logging in and without exposing personal phone numbers, full registration plates, child names, photos, or school names**.

> **Status:** Functional MVP backed by Cloud Firestore (`ai-studio-51a2505d-8099-482a-b80f-fa9f50a2f6a1`). OTP, WhatsApp, SMS fallback, masked call bridges, and UPI test checkout currently run in clearly labeled MVP simulation/test modes alongside hardened Firestore security rules.

---

## Key Capabilities

| Capability | Description | Current Status |
|---|---|---|
| **3-Way Scanner Hero** | Sticky 320–340px scanner bar supporting live Camera/Image QR decode (`jsQR`), direct Public Token lookup, and printed Tag Code lookup (`QRS-V4821`). | Live |
| **Zero-Login Public Finder (`/t/:token`)** | Bilingual (English & हिन्दी) mobile finder screen with zero-PII display, OTP verification flow, quick message, masked call bridge, Child SOS fan-out, and always-pinned Indian helplines (`112`, `1098`). | Live (Simulated OTP/Telephony) |
| **Storefront & Checkout (`/buy`, `/owner/buy-tag`)** | Vehicle (`₹299`), Child (`₹349`), and Family Combo (`₹549`) packs routed to a single merchant UPI QR address (`VITE_MERCHANT_UPI_ID`). Includes temporary **₹0/₹1 MVP Test Mode** checkbox. | Live (Temporary Test Tick Active) |
| **Owner Dashboard (`/owner/*`)** | Dedicated URLs for Family Tags, Alert History, Guardians, Blocked Devices, Buy New Tag, and 2-minute PIN Tag Activation. | Live |
| **B2B Societies & Schools (`/b2b/*`)** | Anonymized rollout console for RWAs/Schools showing unit/bus aliases, activation status, CSV alias export, and batch distribution—strict privacy wall from resident alerts & PII. | Live |
| **Super Admin Console (`/admin/*`)** | Platform control strictly locked to `mahishika.digital@gmail.com`: User & Role Access assignments, non-sequential QR Batch Generator + print-sheet CSV, B2B Partner creation, Abuse Moderation Queue, Support Tag Lookup, and Orders Ledger. | Live |
| **Comms Simulator Drawer** | Interactive QA tray displaying live OTP codes, WhatsApp dispatches, 60-second SMS fallback escalation, masked bridge numbers, and switchable verified mobile fingerprints for testing Block Rules. | Live (MVP QA Tool) |

---

## Documentation Index (`doc/`)

- [`PRD.md`](./PRD.md) — Product vision, problem statement, personas, requirements, and KPIs
- [`phase.md`](./phase.md) — Delivery phases (MVP → Pilot → Production SaaS → Scale) & exit gates
- [`implement_plan.md`](./implement_plan.md) — Actionable execution plan for production hardening
- [`architecture.md`](./architecture.md) — System architecture (Current MVP vs Production Target State)
- [`api.md`](./api.md) — Current client-side service API & planned backend `/api/*` REST/webhook contracts
- [`database.md`](./database.md) — Complete 16-collection Firestore schema, PII boundaries, indexes & retention
- [`design.md`](./design.md) — Design system, Poppins typography, WCAG AA contrast tokens & responsive rules
- [`security_specs.md`](./security_specs.md) — Threat model, loopholes fixed, RBAC matrix, dependency audit & launch gates
- [`incident_response.md`](./incident_response.md) — P0–P3 playbooks (Child SOS, harassment, PII leak, outage, payment dispute)
- [`log_management.md`](./log_management.md) — Structured logging, redaction rules, retention & monitoring alerts
- [`rules.md`](./rules.md) — Non-negotiable engineering, privacy, security & code-style rules
- [`agent.md`](./agent.md) — Onboarding and operating guide for AI coding agents working on this repo
- [`memory.md`](./memory.md) — Durable project history, key decisions, role bindings & resolved bugs

---

## Local Development Setup

### Prerequisites
- Node.js 20+ (or Bun 1.4+)
- Configured `firebase-applet-config.json` in the project root (pointing to the named Firestore database ID `ai-studio-51a2505d-8099-482a-b80f-fa9f50a2f6a1` — never `(default)`)

### Environment Variables (`.env`)
Copy `.env.example` to `.env` for local overrides (never commit secrets):

```env
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
VITE_MERCHANT_UPI_ID="yourname@okaxis"
```

### Common Commands
```bash
npm install                   # Install dependencies
npm run dev                   # Start Vite dev server on http://localhost:3000
npm run lint                  # TypeScript check (tsc --noEmit)
npx eslint firestore.rules    # Lint Firestore security rules
npm run build                 # Production static build to dist/
npm run preview               # Preview built bundle locally
```

---

## Role-Based Access Accounts (MVP)

| Account Email | Role | Landing Route | Allowed Surfaces |
|---|---|---|---|
| `mahishika.digital@gmail.com` | `super_admin` | `/admin/users` | Super Admin + B2B + Owner + Tools |
| `pintu.collegedunia@gmail.com` | `org_admin` (`org_nps_indiranagar`) | `/b2b/overview` | B2B School Console + Tools only |
| `designerpin2@gmail.com` | `owner` | `/owner/family-tags` | Owner Dashboard + Tools only |
| Any other public Google account | `owner` (default) | `/owner/family-tags` (or `/owner/buy-tag` on signup) | Owner Dashboard + Tools only |

---

## Deployment Notes

- **AI Studio / Cloud Run Preview**: Automatically builds and serves on port 3000.
- **Vercel Deployment**: Uses `vercel.json` for SPA route rewrites (`/(.*) → /index.html`) and safe HTTP security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
- **Authorized Domains**: When deploying to any custom domain (e.g., `gstudiotest.vercel.app`), add that hostname under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In popups succeed.
- **Before Public Launch**: Complete every item in [`security_specs.md` → Pre-Launch Exit Checklist](./security_specs.md#pre-launch-exit-checklist), especially removing the temporary ₹0/₹1 UPI test mode tick mark and replacing simulated OTP/payment/comms with server-side providers.
