# Product Requirements Document (PRD) — QR Scan

## 1. Product Summary
**QR Scan** is a privacy-first physical safety tag platform built for Indian urban families, vehicle owners, gated housing societies (RWAs), and schools. Weatherproof, non-sequential QR stickers bridge the gap between a bystander/finder and a vehicle owner or child's guardians—**with zero app download, zero finder account login, and zero exposed personal data**.

## 2. Problem Statement
1. **Vehicles**: Leaving a handwritten phone number on a car windshield or scooter dashboard exposes families—especially women—to spam, harassment, stalking, and cold calls. Yet without a contact channel, wrong-parking, towing alerts, open windows, or emergency obstruction escalate into conflict or damage.
2. **School-Age Children**: Traditional ID cards and bag tags print a child's full name, school, bus route, address, and parents' numbers in plain sight—creating physical safety and privacy risks if lost or photographed in public.
3. **Housing Societies & Schools (B2B)**: RWAs and schools need rapid mass distribution of safety tags across hundreds of vehicles or students **without** becoming custodians of residents' phone numbers or private alert transcripts.

## 3. Target Personas

| Persona | Goal | Authentication | Key Pain Solved |
|---|---|---|---|
| **Public Finder / Bystander** | Alert owner about parking/damage or reunite a lost child in under 20 seconds | **Zero login** (OTP-verified mobile only for contact authenticity) | Reaches owner/guardian instantly without downloading an app or seeing PII |
| **Family / Vehicle Owner** | Protect cars, scooters, and kids while keeping phone number & child identity hidden | Google Sign-In (`owner`) | Stops spam, enables quiet hours, Lost Mode, guardian escalation & instant device blocking |
| **B2B Society / School Admin** | Roll out 50–500+ tags, track unit/bus activation rates, export unactivated aliases | Google Sign-In (`org_admin`, assigned by Super Admin) | Zero liability for resident PII or private alert logs |
| **Platform Super Admin** | Generate cryptographic tag batches, manage B2B partners & user roles, moderate abuse, audit orders | Google Sign-In (`super_admin` locked to `mahishika.digital@gmail.com`) | Centralized governance, anti-harassment bans & print-ready CSV export |

## 4. Core Functional Requirements

### 4.1 Public Discovery & 3-Way Scanner
- **FR-01 (Story-Driven Landing Page)**: Communicate the real-world problem, solution, privacy guarantee, vehicle/child/B2B stories, pricing, and clear **Login** vs **Create Free Account** entry points.
- **FR-02 (320–340px Hero Scanner Bar)**: Prominent responsive scanner stage directly below the top menu supporting:
  1. **QR Code** (live device camera via `jsQR` or image upload)
  2. **Public Token** (non-sequential token e.g. `qrXXXXXXXXXX`)
  3. **Tag Code** (printed human code e.g. `QRS-V4821` / `QRSV4821`)

### 4.2 Zero-Login Finder Experience (`/t/:publicToken`)
- **FR-03 (Zero-PII Display)**: Public scan screen never exposes owner phone numbers, full registration plates (optional last 4 digits only for vehicles), child names, photos, schools, or addresses.
- **FR-04 (Bilingual Support)**: Instant English ↔ हिन्दी toggle across all labels, presets, OTP prompts, and emergency banners.
- **FR-05 (OTP-Verified Authentic Contact)**: Before dispatching a message, masked call, or Child SOS, the finder verifies their 10-digit mobile number via 6-digit OTP (masked from owner, mapped to a mobile fingerprint for anti-abuse blocking).
- **FR-06 (Escalation & Safety Net)**:
  - Vehicle tags: WhatsApp primary alert → automatic 60-second SMS fallback if unacknowledged; masked call bridge.
  - Child tags: One-tap simultaneous **Child SOS fan-out** to all verified guardians + always-pinned **112 (Emergency)** and **1098 (Childline)** direct dial links.
- **FR-07 (Live Reply Status)**: Finder polls/subscribes to zero-PII `alertStatus/{sessionId}` to see owner quick replies or guardian claim confirmation.

### 4.3 Storefront & Tag Activation
- **FR-08 (Public & Owner Checkout)**: Support 3 packs—Vehicle Single (`₹299`), Child Single (`₹349`), Family Combo (`₹549`)—routed to a single merchant UPI ID (`VITE_MERCHANT_UPI_ID`).
- **FR-09 (Temporary Test Mode)**: Clearly labeled MVP test checkbox allowing ₹0 or ₹1 payment entry during live testing; must be removed prior to public launch.
- **FR-10 (Post-Purchase Activation)**: Orders issue `unactivated` QR tags with 6-digit scratch activation PINs. Owners complete a 2-minute activation flow (`/owner/activate`) before tags become scannable.

### 4.4 Hierarchical Dashboards & Strict RBAC
- **FR-11 (Owner Dashboard `/owner/*`)**: Separate URLs for `family-tags`, `alert-history`, `guardians`, `blocked-devices`, `buy-tag`, and `activate`. Supports status toggles (`active`, `paused`, `lost_mode`, `grace`), quiet hours, plate last-4 visibility, guardian consent management, quick replies, SOS claim, resolve, and block + abuse report filing.
- **FR-12 (B2B Console `/b2b/*`)**: Separate URLs for `overview`, `roster`, and `batches`. Displays anonymized `unitAlias` entries (e.g., `Tower B · Flat 402`, `Grade 4B · Bus Route 04`), activation KPIs, distribution reminder counters, and formula-safe CSV alias exports.
- **FR-13 (Super Admin Console `/admin/*`)**: Separate URLs for `users`, `batches`, `organisations`, `abuse-queue`, `tag-lookup`, and `orders`. Includes email-based role assignment (`owner` vs `org_admin` + org binding), non-sequential batch generation with print-sheet CSV/QR preview, global finder banning, and order ledger inspection.
- **FR-14 (Strict Role Isolation)**: Login routes each user exclusively to their own workspace; unauthorized URL navigation redirects silently to the user's home route and is enforced at the Firestore security rules layer.

## 5. Non-Functional Requirements
- **Privacy & Security**: Default-deny Firestore rules, strict PII collection splitting, non-sequential tokens via `crypto.getRandomValues()`, zero public listing of tags/users/orders/alerts.
- **Accessibility & Typography**: **Poppins** UI font (`JetBrains Mono` for codes/tabular figures), WCAG AA (`>= 4.5:1`) contrast ratios, visible `:focus-visible` outlines, minimum `44px` mobile touch targets.
- **Performance & Mobile UX**: Responsive from `360px` phones to `1440px+` desktops with zero horizontal overflow; bounded Firestore queries (`limit(...)`).
- **Compliance Target (Production)**: DPDP Act 2023 (India) consent & retention readiness, TRAI DLT-registered SMS templates, and RBI-compliant PG webhooks (Razorpay/Cashfree).

## 6. Success Metrics (KPIs)
- **Scan-to-Alert Time**: `< 25 seconds` median from QR scan to delivered owner alert.
- **Zero PII Exposure**: `0` personal phone numbers, child names, or unmasked plates returned on unauthenticated `/t/:token` routes.
- **Owner Activation Rate**: `>= 75%` of issued B2B society/school stickers activated within 14 days.
- **False/Abusive Alert Containment**: `< 2%` blocked-repeat attempts succeeding after owner block.
- **Alert Acknowledgement**: `>= 85%` of vehicle alerts acknowledged before 60-second SMS fallback; `< 60 seconds` median guardian claim on Child SOS.

## 7. Out of Scope (Current MVP)
- Native iOS/Android apps (web SPA/PWA-ready covers mobile camera scanning).
- Live GPS hardware tracking beacons (QR Scan is passive sticker + human finder initiated).
- Real SMS/WhatsApp/telephony carrier billing & automated Razorpay webhook fulfillment (scheduled for Phase 2 Production).
