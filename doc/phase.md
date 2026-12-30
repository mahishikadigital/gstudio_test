# Delivery Phases & Roadmap — QR Scan

## Overview

| Phase | Name | Status | Primary Goal |
|---|---|---|---|
| **Phase 0** | Foundation & Core Flows | Complete | Zero-login scan, Owner/B2B/Admin consoles, Firestore PII split, initial rules |
| **Phase 1** | UX Overhaul, RBAC & Security Hardening | Complete | 320–340px 3-way scanner, dual auth buttons, strict role isolation, Poppins WCAG AA theme, hardened rules & `doc/` suite |
| **Phase 2** | Real Carrier & Payment Pilot (Closed Beta) | Planned | Replace simulated OTP, WhatsApp, SMS fallback, masked calls & test UPI tick with live server-side APIs |
| **Phase 3** | Public Launch & B2B Scale | Planned | Production monitoring, DPDP compliance, custom claims, multi-tenant RWA/school billing & print fulfillment |

---

## Phase 0 — Foundation & Core Flows (Complete)
- Initial React + Vite + Tailwind + Firebase Firestore setup (`ai-studio-51a2505d-8099-482a-b80f-fa9f50a2f6a1`).
- Split Zero-PII public projection (`publicTags`, `tagCodes`, `alertStatus`) from owner-private data (`tagPrivate`, `users`, `guardians`, `alertSessions`).
- Built bilingual (EN/HI) Mobile Finder View, Owner Dashboard, B2B Console, Super Admin Console, and interactive Comms Simulator drawer.
- Hierarchical URL routing (`/owner/*`, `/b2b/*`, `/admin/*`, `/t/:token`, `/buy`).

## Phase 1 — UX Overhaul, RBAC & Security Hardening (Complete)
- Story-driven Public Landing Page with editorial imagery, motion transitions, and sticky 320–340px **3-Way Scanner Hero** (QR Camera/Image, Token, Tag Code).
- Dual header buttons: **Login** (role-scoped redirect) and **Create Free Account** (owner signup → `/owner/buy-tag`).
- Strict Role-Based Access Control across UI routes and Firestore rules:
  - Super Admin locked exclusively to `mahishika.digital@gmail.com` with `/admin/users` assignment panel.
  - B2B School Admin (`pintu.collegedunia@gmail.com`) scoped to `org_nps_indiranagar`.
  - Single Owner (`designerpin2@gmail.com` + all public signups) scoped to Owner Dashboard only.
- Global **Poppins** typography (`JetBrains Mono` for codes/figures), WCAG AA contrast updates, and mobile `>= 44px` touch targets.
- Security hardening: synchronized `roleAssignments` & `adminEmail` rules, closed unpaid direct tag minting bypass, enforced `orders` pack/quantity integrity, enforced `simulatedComms` session integrity, added `abuseReports` ownership checks, CSV formula neutralization, `crypto.getRandomValues()` IDs, prod email log redaction, and Vercel security headers.
- Complete 14-file documentation handbook created in `doc/`.

---

## Phase 2 — Real Carrier & Payment Pilot (Planned)
**Goal:** Replace every MVP simulation with verified server-side integrations and run a 100–500 tag closed beta (1 housing society + 1 school).

### Key Deliverables
1. **Express / Cloud Run Backend (`/api/*`)**: Authenticated server layer with Firebase Admin ID token verification, rate limiting, and structured Cloud Logging.
2. **Real OTP Verification**: Integrate MSG91 / Twilio Verify with signed short-lived verification JWTs (eliminates client-side OTP bypass).
3. **Real Messaging & Telephony**:
   - Meta WhatsApp Business Cloud API template alerts with delivery webhooks.
   - Automatic 60-second **DLT-registered SMS fallback** scheduled via Cloud Tasks / queue.
   - Exotel / Knowlarity masked voice call bridge with zero raw number exposure.
4. **Live Payment Gateway**:
   - Razorpay / Cashfree Order creation + HMAC-SHA256 webhook verification.
   - **Remove temporary ₹0/₹1 test mode tick mark** and restore `orders.amountInr >= 299` server/rule validation.
5. **Firebase Security Rules Tests**: Automated emulator test suite (`firestore.rules.test.ts`) verifying all 16 adversarial payloads in root `security_spec.md`.

### Exit Criteria for Phase 2
- [ ] Zero simulated OTP/WhatsApp/SMS/call paths left in production build.
- [ ] Temporary ₹0/₹1 test payment toggle removed and verified gone.
- [ ] All 16 adversarial Firestore tests passing in CI.
- [ ] Pilot RWA/School hits `>= 75%` activation and `< 2%` abuse escape rate.

---

## Phase 3 — Public Launch & B2B Scale (Planned)
**Goal:** Operational excellence, Indian DPDP Act readiness, automated physical fulfillment, and multi-city B2B onboarding.

### Key Deliverables
- Migrate role checks from email bootstrap strings to server-assigned Firebase Auth Custom Claims (`role`, `orgId`) with `/admins/{uid}` and `/roleAssignments` kept as authoritative backing records.
- Multi-admin support per B2B organisation (primary admin + transport/security coordinators).
- Automated physical sticker fulfillment webhook (Shiprocket / print vendor API) + GST invoicing.
- DPDP Act 2023 self-service data export, account deletion cascade, and consent audit logs.
- Renewal reminder workflows (30 days / 7 days / grace period) with one-tap UPI AutoPay or payment link.
- Automated dependency updates & uptime/error-budget alerting (PagerDuty/Slack/Email).
- Multi-region backups, scheduled PITR recovery drills, and external penetration test before broad consumer marketing.
