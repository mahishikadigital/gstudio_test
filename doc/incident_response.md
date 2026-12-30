# Incident Response Plan — QR Scan

## 1. Severity Levels & SLAs

| Severity | Description | Initial Ack | Target Mitigation | Primary Owner |
|---|---|---|---|---|
| **P0 — Critical** | Active Child Safety / SOS escalation failure, live PII leak on `/t/:token`, Super Admin account compromise, or mass DB outage | **≤ 15 min** | **≤ 1 hour** | Founder / Super Admin + On-Call Lead |
| **P1 — High** | Harassment/stalking report on a tag, blocked-finder bypass, WhatsApp + SMS delivery outage, or payment taken with no tag issued | **≤ 1 hour** | **≤ 4 hours** | Operations + Engineering |
| **P2 — Medium** | Single B2B organisation rollout issue, CSV export bug, Google Sign-In domain error on new deployment, delayed non-urgent alerts | **≤ 4 hours** | **≤ 24 hours** | Support / Engineering |
| **P3 — Low** | Cosmetic UI bug, copy/translation typo, non-blocking simulator issue | **≤ 1 business day** | Next release | Product / Engineering |

---

## 2. Core Incident Playbooks

### Playbook A — Child Safety / SOS Escalation Incident (P0)
1. **Immediate Action**: Confirm whether the bystander can reach **112 (Emergency)** or **1098 (Childline)** directly from the pinned helpline buttons on `/t/:token`.
2. **Verify Tag & Guardians**: In Super Admin → **Support Tag Lookup** (`/admin/tag-lookup`), verify tag status is `active` or `lost_mode` and confirm `hasVerifiedGuardians == true`.
3. **Dispatch / Coordinate**: Contact registered primary guardians out-of-band if carrier/WhatsApp/SMS delivery shows failure.
4. **Preserve Evidence**: Export relevant `alertSessions` and `notificationLogs` / `simulatedComms` records (read-only snapshot) before modifying status.
5. **Post-Incident**: Conduct a blameless root-cause review within 24 hours; verify automated fallback path.

### Playbook B — Harassment, Spam, or Stalking Report (P1)
1. **Owner Immediate Relief**: Confirm owner's tag-level block rule (`blockRules/{publicToken}_{finderFingerprint}`) is active and tag can be temporarily switched to `paused` if requested.
2. **Admin Triage**: Open **Super Admin → Abuse Moderation** (`/admin/abuse-queue`), review the `abuseReports` record and repeat `finderFingerprint` history.
3. **Escalate to Global Ban**: If repeated across multiple tags or threatening, apply **Global Block** (`blockRules/global_{finderFingerprint}`), update report status to `resolved`, and document `adminAction`.
4. **Law Enforcement**: Retain masked metadata and logs safely if formal police request arrives (follow legal/DPDP verification process before releasing any records).

### Playbook C — Accidental PII Exposure / Security Breach (P0)
1. **Contain Immediately**:
   - Inspect `publicTags/{token}`, `tagCodes/{code}`, and `alertStatus/{sessionId}` to confirm no phone numbers, full plates, child names, or school names were written into public projections.
   - If compromised via misconfigured rule or account, revoke affected tag (`status: 'revoked'`), tighten `firestore.rules`, and deploy immediately.
2. **Account Lockdown**: If an admin/owner account is compromised, revoke refresh tokens via Firebase Auth, remove compromised UID from `/admins/{uid}`, and rotate all server secrets (`GEMINI_API_KEY`, Razorpay, WhatsApp, MSG91).
3. **Assess & Notify**: Determine exact scope (affected UIDs, fields, timeframe). Prepare DPDP Act 2023 breach notifications (CERT-In / Data Protection Board / affected users) if personal data is impacted.
4. **Patch & Prevent**: Add a regression payload to root `security_spec.md` and CI tests.

### Playbook D — Payment Captured But Tag Not Issued (P1)
1. **Verify Payment**: Match buyer's UTR / Razorpay `paymentId` against merchant bank/UPI/PG dashboard (confirm settled funds — never trust screenshots alone).
2. **Check Ledger**: Open **Super Admin → Orders & Payments** (`/admin/orders`) to confirm whether `orders/{orderId}` exists.
3. **Remediate**: If paid but unissued (e.g., closed browser during sign-in redirect), either issue replacement unactivated tags from **QR Batch Generator** and share the token + 6-digit PIN securely, or refund the payment and mark the order `refunded`.

### Playbook E — Google Sign-In Blocked on Custom Domain (P2)
- **Symptom**: `"Sign-in is blocked on <host> because this domain is not allowlisted"`.
- **Fix**: Add `<host>` under **Firebase Console → Authentication → Settings → Authorized domains**, verify `vercel.json` SPA rewrites, and confirm HTTPS is active.

### Playbook F — Temporary Rules Rollback
- Restore last known-good `firestore.rules` from Git history, run `npx eslint firestore.rules`, and redeploy via Firebase DeployRules / CLI immediately. Never deploy `allow read, write: if true;`.

---

## 3. Post-Incident Review Template (Complete Within 48 Hours)
- **Incident ID & Severity**:
- **Start / Detection / Resolution Timestamps (IST & UTC)**:
- **User Impact** (count of tags / alerts / orgs / orders affected):
- **Root Cause**:
- **Containment & Fix Applied**:
- **Follow-Up Preventive Actions** (with owner & due date):
