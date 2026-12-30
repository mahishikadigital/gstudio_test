# Log Management & Observability — QR Scan

This guide defines what events are logged, how PII is protected inside logs, retention periods, and alerting thresholds across both **Current MVP** and **Production Target State**.

---

## 1. Current State Logging (MVP)

| Source | Where Captured | Contents | PII Safeguard |
|---|---|---|---|
| **Firestore Error Wrapper** (`src/lib/firebase.ts`) | Browser console + React `ErrorBoundary` | `error`, `operationType`, `path`, `authInfo` (`userId`, `emailVerified`, `providerId`) | **Email automatically redacted (`***@domain`) in production builds (`import.meta.env.PROD`)** |
| **Communications Simulator** (`simulatedComms` collection) | Firestore (owner/admin scoped) | Simulated OTP, WhatsApp, SMS fallback, masked call, Child SOS summaries | Recipient phones stored masked (`+91 ••••• 2190`); `sessionId` validated in rules |
| **Alert Sessions** (`alertSessions`) | Firestore (owner/admin scoped) | Scan channel, reason, language, masked finder phone, escalation flags | Raw finder mobile never stored in plaintext |
| **Moderation Audit** (`abuseReports`, `blockRules`) | Firestore | Reason, notes, `status`, `adminAction`, timestamp | Owner & Super Admin scoped |
| **Hosting Logs** | AI Studio / Cloud Run / Vercel runtime | HTTP request logs, static asset status, build logs | Default platform masking |

> **Rule:** Never print OTP codes, scratch activation PINs, full phone numbers, full vehicle registration plates, API keys, or OAuth tokens to `console.log` in production code.

---

## 2. Production Target Structured Logging Standard

Every backend `/api/*` request and background job emits **single-line JSON** to Google Cloud Logging (`asia-south1`):

```json
{
  "timestamp": "2026-12-30T12:00:00.000Z",
  "severity": "INFO",
  "service": "qrscan-api",
  "requestId": "req_9f2a4c1d",
  "event": "alert.dispatched",
  "actorType": "finder",
  "actorRef": "hmac_7a2c91e0",
  "publicToken": "qrXXXXXXXXXX",
  "tagCategory": "vehicle",
  "channel": "whatsapp",
  "status": "whatsapp_sent",
  "latencyMs": 142
}
```

### Mandatory Event Categories to Log
1. **Authentication & RBAC**: Login failures, `roleAssignments` create/update/delete, `admins` changes, denied route/rule checks (`PERMISSION_DENIED`).
2. **Tag Lifecycle**: Batch creation, tag activation attempts (success & wrong-PIN failure counts — **never log the PIN itself**), status switches (`lost_mode`, `paused`, `revoked`).
3. **Alerts & Safety**: OTP send/verify/lockout, alert dispatch, 60s SMS fallback trigger, Child SOS fan-out, guardian claim, masked call bridge status.
4. **Moderation**: Abuse report creation, per-tag block, global ban, rule removal.
5. **Commerce**: Order created, webhook signature valid/invalid, payment captured, duplicate webhook idempotency skip, refund processed.

### Strict Redaction Blocklist
Strip or mask before writing any log sink:
- `ownerPhone`, `finderPhone`, `phoneE164`, `email` (mask local part or use UID/HMAC)
- `activationPin`, `otp`, `otpCode`, `password`, `authorization`, `cookie`
- `fullPlateNumber` (log last-4 only if strictly needed)
- `X-Razorpay-Signature`, `GEMINI_API_KEY`, webhook secrets

---

## 3. Log Retention & Storage Policy

| Log Class | Storage Tier | Retention | Reason |
|---|---|---|---|
| Operational / HTTP / Debug Logs | Cloud Logging (`_Default`) | **30 days** | Fast incident triage |
| Security, RBAC & Admin Audit Logs | Locked Audit Bucket (`auditLogs`) | **2 years** | Accountability & breach forensics |
| Payment / GST Webhook Audit | Immutable Archive Bucket | **8 years** | Indian tax & dispute compliance |
| Alert & Notification Delivery Logs | Firestore TTL / Log Sink | **180 days** | Abuse trend review & carrier reconciliation |
| OTP Challenge Audit (hashed only) | Firestore TTL | **15 minutes** (raw) / **30 days** (aggregated count) | Anti-spam tuning |

---

## 4. Monitoring Dashboards & Alert Rules (Phase 2)

| Alert Name | Condition | Severity | Notification |
|---|---|---|---|
| **Child SOS Dispatch Failure** | Any `child_sos` alert fails WhatsApp **and** SMS fallback | **P0** | Immediate SMS/Pager + Slack/Email |
| **Zero-PII Guard Breach** | `publicTags` or `alertStatus` validator flags phone/email regex pattern | **P0** | Immediate Pager + Auto-freeze tag |
| **Payment Webhook Failure** | `>= 2` failed/5xx Razorpay webhooks in 5 min OR signature mismatch spike | **P1** | Slack/Email + On-call |
| **Firestore Permission Denied Spike** | `> 20` `PERMISSION_DENIED` errors in 5 min | **P1** | Slack/Email (check scraping or bad deploy) |
| **OTP Abuse / Bombing** | `> 30` OTP sends from single IP or `> 10` on single tag in 10 min | **P1** | Auto rate-limit + Alert |
| **Activation PIN Brute Force** | `>= 5` wrong PIN attempts on a single `publicToken` in 1 hour | **P1** | Lock PIN entry 1h + Alert |
| **Firestore Quota Warning** | Daily read/write units reach **80%** of plan cap | **P2** | Engineering Email |
