import type {
  AbuseReportStatus,
  AlertSessionStatus,
  GuardianConsentStatus,
  TagStatus,
} from '../types/qrscan';

const TAG_STATUS_MAP: Record<TagStatus, { label: string; tone: string }> = {
  active: { label: 'Active', tone: 'text-emerald-700' },
  lost_mode: { label: 'Lost Mode', tone: 'text-red-700 font-semibold' },
  paused: { label: 'Paused', tone: 'text-slate-500' },
  grace: { label: 'Grace Period', tone: 'text-amber-700' },
  unactivated: { label: 'Unactivated', tone: 'text-slate-600' },
  expired: { label: 'Expired', tone: 'text-amber-800' },
  revoked: { label: 'Revoked', tone: 'text-red-700' },
};

export function TagStatusText({ status }: { status: TagStatus }) {
  const cfg = TAG_STATUS_MAP[status] || { label: status, tone: 'text-slate-600' };
  return <span className={`text-xs font-medium whitespace-nowrap ${cfg.tone}`}>{cfg.label}</span>;
}

const ALERT_STATUS_MAP: Record<AlertSessionStatus, { label: string; tone: string }> = {
  whatsapp_sent: { label: 'WhatsApp Sent', tone: 'text-teal-700' },
  sms_fallback_sent: { label: 'SMS Fallback Sent', tone: 'text-amber-700 font-semibold' },
  sos_dispatched: { label: 'Child SOS Active', tone: 'text-red-700 font-semibold' },
  owner_replied: { label: 'Owner Replied', tone: 'text-emerald-700' },
  guardian_claimed: { label: 'Guardian Claimed', tone: 'text-emerald-700 font-semibold' },
  resolved: { label: 'Resolved', tone: 'text-slate-500' },
  blocked: { label: 'Blocked', tone: 'text-red-700' },
};

export function AlertStatusText({ status }: { status: AlertSessionStatus }) {
  const cfg = ALERT_STATUS_MAP[status] || { label: status, tone: 'text-slate-600' };
  return <span className={`text-xs font-medium whitespace-nowrap ${cfg.tone}`}>{cfg.label}</span>;
}

const GUARDIAN_MAP: Record<GuardianConsentStatus, { label: string; tone: string }> = {
  accepted: { label: 'Consent Verified', tone: 'text-emerald-700' },
  pending: { label: 'Consent Pending', tone: 'text-amber-700 font-medium' },
  revoked: { label: 'Revoked', tone: 'text-slate-500' },
};

export function GuardianConsentText({ status }: { status: GuardianConsentStatus }) {
  const cfg = GUARDIAN_MAP[status];
  return <span className={`text-xs font-medium whitespace-nowrap ${cfg.tone}`}>{cfg.label}</span>;
}

const ABUSE_MAP: Record<AbuseReportStatus, { label: string; tone: string }> = {
  open: { label: 'Open Review', tone: 'text-red-700 font-semibold' },
  investigating: { label: 'Investigating', tone: 'text-amber-700 font-medium' },
  resolved: { label: 'Resolved', tone: 'text-emerald-700' },
  dismissed: { label: 'Dismissed', tone: 'text-slate-500' },
};

export function AbuseStatusText({ status }: { status: AbuseReportStatus }) {
  const cfg = ABUSE_MAP[status];
  return <span className={`text-xs font-medium whitespace-nowrap ${cfg.tone}`}>{cfg.label}</span>;
}

export function formatShortTime(ts: { toDate?: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  const d = ts.toDate();
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function formatShortDateTime(ts: { toDate?: () => Date } | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  const d = ts.toDate();
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
