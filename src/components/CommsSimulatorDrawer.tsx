import { X, Radio, Smartphone, MessageSquare, PhoneCall, ShieldAlert, Copy, RefreshCw } from 'lucide-react';
import type { LocalSimEvent, SimulatedComm } from '../types/qrscan';
import { formatShortTime } from './StatusText';

interface Props {
  open: boolean;
  onClose: () => void;
  localEvents: LocalSimEvent[];
  persistedComms: SimulatedComm[];
  finderFingerprint: string;
  onChangeFingerprint: (fp: string) => void;
  onCopyOtp?: (otp: string) => void;
}

export function CommsSimulatorDrawer({
  open,
  onClose,
  localEvents,
  persistedComms,
  finderFingerprint,
  onChangeFingerprint,
  onCopyOtp,
}: Props) {
  if (!open) return null;

  const generateFreshDevice = () => {
    const bytes = new Uint8Array(3);
    crypto.getRandomValues(bytes);
    const rand = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    onChangeFingerprint(`fnd_${rand}`);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[1px]">
      <div className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col shadow-xl">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Communications Simulator
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live OTP codes, WhatsApp dispatches, 60s SMS fallback, and masked bridges
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close communications simulator"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Verified Mobile Fingerprint Controls (for testing Block Rules) */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-700">
              Mapped OTP-Verified Mobile ID
            </span>
            <button
              type="button"
              onClick={generateFreshDevice}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reset ID
            </button>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={finderFingerprint}
              onChange={(e) => onChangeFingerprint(e.target.value)}
              className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-teal-600"
              aria-label="Mapped verified mobile fingerprint"
            />
            <button
              type="button"
              onClick={() => onChangeFingerprint('fnd_spam4410')}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
            >
              Test Repeat ID
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Verifying any 10-digit mobile via OTP maps to its deterministic ID here so owners can block repeat abuse without exposing raw numbers.
          </p>
        </div>

        {/* Stream Body */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {localEvents.length > 0 && (
            <div className="p-5 space-y-3">
              <div className="text-xs font-semibold text-slate-900">
                Active Session Events ({localEvents.length})
              </div>
              <div className="space-y-3">
                {localEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                        {ev.channel === 'otp' && <Smartphone className="w-3.5 h-3.5 text-teal-700" />}
                        {ev.channel === 'whatsapp' && <MessageSquare className="w-3.5 h-3.5 text-emerald-700" />}
                        {ev.channel === 'sms_fallback' && <Radio className="w-3.5 h-3.5 text-amber-700" />}
                        {ev.channel === 'masked_call' && <PhoneCall className="w-3.5 h-3.5 text-teal-700" />}
                        {ev.channel === 'child_sos' && <ShieldAlert className="w-3.5 h-3.5 text-red-700" />}
                        {ev.title}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {ev.timestamp}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{ev.detail}</p>
                    <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                      <span className="font-mono">{ev.recipient}</span>
                      {ev.otpCode && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(ev.otpCode || '');
                            onCopyOtp?.(ev.otpCode || '');
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 font-mono font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded hover:bg-teal-100 transition-colors"
                        >
                          OTP: {ev.otpCode}
                          <Copy className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                Persisted Delivery Log ({persistedComms.length})
              </span>
              <span className="text-[11px] text-slate-500">Stored in Firestore</span>
            </div>

            {persistedComms.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                No simulated messages dispatched yet. Send a Vehicle alert, Masked Call OTP, or Child SOS from the Mobile Finder preview to watch live routing here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg bg-white">
                {persistedComms.map((comm) => (
                  <div key={comm.commId} className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-900">{comm.recipientLabel}</span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {formatShortTime(comm.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{comm.summary}</p>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 font-mono">
                      <span>{comm.channel.replace('_', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span>{comm.recipientMasked}</span>
                      <span aria-hidden="true">·</span>
                      <span>{comm.deliveryState.replace('_', ' ')}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
