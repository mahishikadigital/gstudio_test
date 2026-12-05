import { useEffect, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  ShieldCheck,
  MessageSquare,
  PhoneCall,
  AlertTriangle,
  Phone,
  CheckCircle2,
  Clock,
  Lock,
  ArrowLeft,
  FastForward,
  Baby,
  Car,
  Smartphone,
} from 'lucide-react';
import { db } from '../lib/firebase';
import { FINDER_COPY } from '../lib/i18n';
import {
  deriveMobileFingerprint,
  dispatchFinderAlert,
  generatePin,
  logSimulatedOtp,
  maskPhoneNumber,
  triggerSmsFallbackEscalation,
} from '../lib/qrscanService';
import type { AlertPublicStatus, FinderLang, LocalSimEvent, PublicTag } from '../types/qrscan';
import { TagActivationFlow } from './TagActivationFlow';

interface Props {
  tag: PublicTag | null;
  loading?: boolean;
  uid: string | null;
  finderFingerprint: string;
  onEmitSimEvent: (ev: LocalSimEvent) => void;
  onOpenSimDrawer: () => void;
  onRequireSignIn: () => void;
  onTagActivated: (publicToken: string) => void;
  onVerifiedFingerprintChange?: (fp: string) => void;
  prefillOtp?: string;
}

type FinderPanel = 'home' | 'vehicle_message' | 'masked_call' | 'child_sos' | 'activate' | 'sent';

export function MobileFinderView({
  tag,
  loading = false,
  uid,
  finderFingerprint,
  onEmitSimEvent,
  onOpenSimDrawer,
  onRequireSignIn,
  onTagActivated,
  onVerifiedFingerprintChange,
  prefillOtp,
}: Props) {
  const [lang, setLang] = useState<FinderLang>('en');
  const [panel, setPanel] = useState<FinderPanel>('home');
  const [selectedReason, setSelectedReason] = useState('Vehicle is blocking exit');
  const [finderNote, setFinderNote] = useState('');

  // Unified Public Mobile OTP Verification state (Zero Login Required!)
  const [finderPhone, setFinderPhone] = useState('');
  const [issuedOtp, setIssuedOtp] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const [verifiedMaskedPhone, setVerifiedMaskedPhone] = useState('');
  const [verifiedMobileFp, setVerifiedMobileFp] = useState<string | null>(null);

  // Child SOS location note
  const [childLocation, setChildLocation] = useState('');

  // Live sent session state
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [activeBridgeNumber, setActiveBridgeNumber] = useState('');
  const [liveStatus, setLiveStatus] = useState<AlertPublicStatus | null>(null);
  const [fallbackSeconds, setFallbackSeconds] = useState<number>(60);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Client rate-limit window per tag (max 4 alerts per 60s)
  const rateTrackerRef = useRef<Record<string, number[]>>({});

  const copy = FINDER_COPY[lang];

  // Reset view when switching scanned tag
  useEffect(() => {
    setPanel('home');
    setActiveSessionId(null);
    setLiveStatus(null);
    setActiveBridgeNumber('');
    setErrorMsg('');
    setFinderNote('');
    setChildLocation('');
    setSelectedReason(FINDER_COPY[lang].presetReasons[0].label);
  }, [tag?.publicToken, lang]);

  useEffect(() => {
    if (prefillOtp && issuedOtp && !verifiedPhone) {
      setOtpInput(prefillOtp);
    }
  }, [prefillOtp, issuedOtp, verifiedPhone]);

  // Listen to live zero-PII alertStatus/{sessionId} for owner quick replies & guardian claims
  useEffect(() => {
    if (!activeSessionId) return;
    const unsub = onSnapshot(
      doc(db, 'alertStatus', activeSessionId),
      (snap) => {
        if (snap.exists()) {
          setLiveStatus(snap.data() as AlertPublicStatus);
        }
      },
      () => {
        // non-fatal status poll
      },
    );
    return unsub;
  }, [activeSessionId]);

  // 60-second auto SMS fallback countdown for Vehicle WhatsApp messages
  useEffect(() => {
    if (
      panel !== 'sent' ||
      !activeSessionId ||
      !tag ||
      activeBridgeNumber ||
      tag.category === 'child'
    ) {
      return;
    }
    if (
      liveStatus &&
      (liveStatus.status === 'owner_replied' ||
        liveStatus.status === 'sms_fallback_sent' ||
        liveStatus.status === 'resolved' ||
        liveStatus.status === 'blocked')
    ) {
      return;
    }
    if (fallbackSeconds <= 0) {
      triggerSmsFallbackEscalation({ sessionId: activeSessionId, tag }).then(() => {
        onEmitSimEvent({
          id: `sms_${Date.now()}`,
          channel: 'sms_fallback',
          title: 'Auto 60s SMS Fallback Triggered',
          recipient: 'Owner Primary (+91 ••••• 2190)',
          detail: `No WhatsApp acknowledgement in 60s for ${tag.tagCode}. Priority DLT SMS sent.`,
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        });
      });
      return;
    }
    const timer = window.setTimeout(() => {
      setFallbackSeconds((s) => s - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [panel, activeSessionId, tag, activeBridgeNumber, liveStatus, fallbackSeconds, onEmitSimEvent]);

  const checkRateLimit = (token: string): boolean => {
    const now = Date.now();
    const prev = (rateTrackerRef.current[token] || []).filter((t) => now - t < 60_000);
    if (prev.length >= 4) return false;
    rateTrackerRef.current[token] = [...prev, now];
    return true;
  };

  const activeFingerprint = verifiedMobileFp || finderFingerprint;

  const handleIssueOtp = async (purposeLabel: string) => {
    if (!tag) return;
    setErrorMsg('');
    const digits = finderPhone.replace(/\D/g, '').slice(-10);
    if (digits.length < 10) {
      setErrorMsg(
        lang === 'en'
          ? 'Enter a valid 10-digit mobile number to receive your verification OTP.'
          : 'OTP प्राप्त करने के लिए कृपया 10 अंकों का वैध मोबाइल नंबर दर्ज करें।',
      );
      return;
    }
    const otp = generatePin();
    setIssuedOtp(otp);
    setOtpInput('');
    await logSimulatedOtp({
      tag,
      finderPhoneRaw: digits,
      otpCode: otp,
      purpose: purposeLabel,
    });
    onEmitSimEvent({
      id: `otp_${Date.now()}`,
      channel: 'otp',
      title: 'Public Mobile Verification OTP Issued',
      recipient: `Finder (+91 ••••• ${digits.slice(-4)})`,
      detail: `Use OTP ${otp} to authenticate your contact request for ${tag.tagCode} (${purposeLabel}). No login required.`,
      otpCode: otp,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    });
    onOpenSimDrawer();
  };

  const handleConfirmOtp = () => {
    setErrorMsg('');
    if (!issuedOtp || otpInput.trim() !== issuedOtp) {
      setErrorMsg(
        lang === 'en'
          ? 'OTP does not match. Check the Communications Simulator drawer for your 6-digit code.'
          : 'OTP मेल नहीं खा रहा है। सिम्युलेटर में 6-अंकीय कोड देखें।',
      );
      return;
    }
    const digits = finderPhone.replace(/\D/g, '').slice(-10);
    const { masked } = maskPhoneNumber(digits);
    const fp = deriveMobileFingerprint(digits);
    setVerifiedPhone(digits);
    setVerifiedMaskedPhone(masked);
    setVerifiedMobileFp(fp);
    setIssuedOtp(null);
    setOtpInput('');
    onVerifiedFingerprintChange?.(fp);
  };

  const handleResetVerifiedMobile = () => {
    setVerifiedPhone(null);
    setVerifiedMaskedPhone('');
    setVerifiedMobileFp(null);
    setIssuedOtp(null);
    setOtpInput('');
    setErrorMsg('');
  };

  const handleSendVehicleMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tag) return;
    setErrorMsg('');

    if (!verifiedPhone) {
      setErrorMsg(
        lang === 'en'
          ? 'Please verify your mobile number with OTP first to confirm this request is authentic.'
          : 'कृपया पहले मोबाइल OTP सत्यापित करें।',
      );
      return;
    }
    if (!checkRateLimit(tag.publicToken)) {
      setErrorMsg(copy.rateLimitError);
      return;
    }

    setSubmitting(true);
    try {
      const res = await dispatchFinderAlert({
        tag,
        channel: 'message',
        lang,
        reason: selectedReason,
        finderNote,
        finderPhoneRaw: verifiedPhone,
        finderFingerprint: activeFingerprint,
      });
      setActiveSessionId(res.sessionId);
      setActiveBridgeNumber('');
      setFallbackSeconds(60);
      setPanel('sent');
      onEmitSimEvent({
        id: `wa_${Date.now()}`,
        channel: 'whatsapp',
        title: 'OTP-Verified WhatsApp Alert Delivered',
        recipient: 'Owner (+91 ••••• 2190)',
        detail: `${tag.tagCode} · ${selectedReason} (Verified Finder ${verifiedMaskedPhone})${
          finderNote ? ` — "${finderNote}"` : ''
        }`,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setErrorMsg(msg === 'BLOCKED_OR_INACTIVE' ? copy.blockedError : 'Could not send alert.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConnectMaskedCall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tag) return;
    setErrorMsg('');
    if (!verifiedPhone) {
      setErrorMsg(
        lang === 'en'
          ? 'Verify your mobile number via OTP first to connect a masked call.'
          : 'मास्क्ड कॉल जोड़ने के लिए पहले मोबाइल OTP सत्यापित करें।',
      );
      return;
    }
    if (!checkRateLimit(tag.publicToken)) {
      setErrorMsg(copy.rateLimitError);
      return;
    }
    setSubmitting(true);
    try {
      const res = await dispatchFinderAlert({
        tag,
        channel: 'masked_call',
        lang,
        reason: 'OTP-verified masked call request',
        finderNote: 'Temporary virtual bridge established',
        finderPhoneRaw: verifiedPhone,
        finderFingerprint: activeFingerprint,
      });
      setActiveSessionId(res.sessionId);
      setActiveBridgeNumber(res.bridgeNumber);
      setPanel('sent');
      onEmitSimEvent({
        id: `call_${Date.now()}`,
        channel: 'masked_call',
        title: 'Masked Call Bridge Connected',
        recipient: `Virtual Bridge ${res.bridgeNumber}`,
        detail: `OTP-verified finder (${verifiedMaskedPhone}) bridged to ${tag.tagCode}. Both personal numbers stay hidden.`,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setErrorMsg(msg === 'BLOCKED_OR_INACTIVE' ? copy.blockedError : 'Could not establish masked call.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDispatchChildSos = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tag) return;
    setErrorMsg('');
    if (!verifiedPhone) {
      setErrorMsg(
        lang === 'en'
          ? 'Verify your mobile number via OTP so parents know this alert is genuine and can reach back safely.'
          : 'अभिभावकों तक वास्तविक अलर्ट भेजने के लिए कृपया मोबाइल OTP सत्यापित करें।',
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await dispatchFinderAlert({
        tag,
        channel: 'child_sos',
        lang,
        reason: 'Child Found — OTP-Verified SOS Alert',
        finderNote: childLocation.trim() || 'Finder standing by at scan location',
        finderPhoneRaw: verifiedPhone,
        finderFingerprint: activeFingerprint,
      });
      setActiveSessionId(res.sessionId);
      setActiveBridgeNumber('');
      setPanel('sent');
      onEmitSimEvent({
        id: `sos_${Date.now()}`,
        channel: 'child_sos',
        title: 'OTP-Verified Child SOS Sent to Guardians',
        recipient: 'All Verified Guardians (Priority)',
        detail: `Verified finder (${verifiedMaskedPhone}) alerted guardians for ${tag.tagCode}. Note: "${
          childLocation.trim() || 'Standing by'
        }".`,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setErrorMsg(msg === 'BLOCKED_OR_INACTIVE' ? copy.blockedError : 'Could not dispatch SOS.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFastForwardSms = async () => {
    if (!activeSessionId || !tag) return;
    setFallbackSeconds(0);
    await triggerSmsFallbackEscalation({ sessionId: activeSessionId, tag });
    onEmitSimEvent({
      id: `sms_ff_${Date.now()}`,
      channel: 'sms_fallback',
      title: '60s SMS Fallback Escalated',
      recipient: 'Owner Primary (+91 ••••• 2190)',
      detail: `Fast-forwarded 60s escalation timer for ${tag.tagCode}. DLT SMS sent.`,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
    });
  };

  // Shared inline Mobile OTP Verification widget used across ALL public contact flows
  const renderMobileOtpGate = (purposeLabel: string, accent: 'teal' | 'red' = 'teal') => {
    if (verifiedPhone) {
      return (
        <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <div className="text-xs text-emerald-950 truncate">
              <span className="font-semibold">{copy.otpVerifiedBanner}</span>
              <span className="mx-1.5 text-emerald-400">·</span>
              <span className="font-mono">{verifiedMaskedPhone}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetVerifiedMobile}
            className="text-xs font-medium text-emerald-800 hover:underline shrink-0"
          >
            {copy.otpChangeNumber}
          </button>
        </div>
      );
    }

    const focusBorder = accent === 'red' ? 'focus:border-red-600' : 'focus:border-teal-600';

    return (
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
        <div className="space-y-0.5">
          <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            {copy.otpStepTitle}
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">{copy.otpStepSubtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="tel"
            value={finderPhone}
            onChange={(e) => setFinderPhone(e.target.value)}
            placeholder="+91 98765 43210"
            aria-label={copy.otpPhoneLabel}
            className={`flex-1 min-h-[44px] px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none ${focusBorder}`}
          />
          <button
            type="button"
            onClick={() => handleIssueOtp(purposeLabel)}
            className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {issuedOtp ? 'Resend OTP' : copy.otpSendCta}
          </button>
        </div>

        {issuedOtp && (
          <div className="space-y-2 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-slate-700">{copy.otpEnterLabel}</span>
              <button
                type="button"
                onClick={onOpenSimDrawer}
                className="font-semibold text-teal-700 hover:underline whitespace-nowrap"
              >
                Open Simulator
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpInput}
                onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                placeholder="6-digit OTP"
                className={`flex-1 min-h-[44px] px-3 py-2 text-base font-mono tracking-widest text-center bg-white border border-slate-300 rounded-lg focus:outline-none ${focusBorder}`}
              />
              <button
                type="button"
                onClick={handleConfirmOtp}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {copy.otpVerifyCta}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 animate-pulse">
        <div className="h-5 w-44 bg-slate-200 rounded" />
        <div className="h-24 w-full bg-slate-100 rounded-xl" />
        <div className="h-12 w-full bg-slate-200 rounded-xl" />
      </div>
    );
  }

  if (!tag) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
        <h3 className="font-display text-base font-semibold text-slate-900">Tag Not Found</h3>
        <p className="text-xs text-slate-600 leading-relaxed">
          This QR link does not match an issued QR Scan safety tag. Select a tag from the simulator or check the printed code.
        </p>
      </div>
    );
  }

  const isChild = tag.category === 'child';
  const isLostMode = tag.status === 'lost_mode';
  const isActionable = tag.status === 'active' || tag.status === 'lost_mode' || tag.status === 'grace';

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col">
      {/* Compact Sticky Mobile Top Bar (<= 52px) */}
      <div className="px-4 h-13 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
          <span className="font-display text-sm font-bold text-slate-900 truncate">QR Scan</span>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="font-mono text-[11px] text-slate-500 truncate">{tag.tagCode}</span>
        </div>

        {/* Bilingual EN / हिन्दी segmented switch */}
        <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              lang === 'en' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLang('hi')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              lang === 'hi' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            हिन्दी
          </button>
        </div>
      </div>

      {/* Main Mobile Content Area */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* Status Banners */}
        {isLostMode && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-red-800">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {copy.lostModeBanner}
            </div>
            {tag.lostModeNote && (
              <div className="text-xs text-red-900 bg-white/80 rounded-lg px-3 py-2 border border-red-100">
                <span className="font-semibold">{copy.lostModeSafeNoteLabel}: </span>
                {tag.lostModeNote}
              </div>
            )}
          </div>
        )}

        {tag.status === 'grace' && (
          <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
            {copy.graceBanner}
          </div>
        )}

        {tag.quietHoursActive && !isChild && isActionable && (
          <div className="px-3.5 py-2.5 rounded-lg bg-slate-100 border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-500 shrink-0" />
            <span>{copy.quietHoursBanner}</span>
          </div>
        )}

        {/* Non-Actionable Lifecycle State Screens */}
        {tag.status === 'unactivated' && panel !== 'activate' && (
          <div className="py-5 space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6 text-teal-700" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-lg font-bold text-slate-900">{copy.unactivatedTitle}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{copy.unactivatedBody}</p>
            </div>
            <button
              type="button"
              onClick={() => setPanel('activate')}
              className="w-full min-h-[48px] px-4 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors"
            >
              {copy.activateNowCta}
            </button>
          </div>
        )}

        {panel === 'activate' && tag.status === 'unactivated' && (
          <TagActivationFlow
            uid={uid}
            initialTag={tag}
            onRequireSignIn={onRequireSignIn}
            onActivated={(tok) => {
              setPanel('home');
              onTagActivated(tok);
            }}
            onCancel={() => setPanel('home')}
          />
        )}

        {(tag.status === 'paused' || tag.status === 'expired' || tag.status === 'revoked') && (
          <div className="py-5 space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5 text-slate-500" />
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {tag.status === 'paused'
                  ? copy.pausedTitle
                  : tag.status === 'expired'
                    ? copy.expiredTitle
                    : copy.revokedTitle}
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {tag.status === 'paused'
                  ? copy.pausedBody
                  : tag.status === 'expired'
                    ? copy.expiredBody
                    : copy.revokedBody}
              </p>
            </div>
          </div>
        )}

        {/* Actionable Tag Home Screen (Zero Login Required) */}
        {isActionable && panel === 'home' && (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                {isChild ? <Baby className="w-4 h-4 text-teal-700" /> : <Car className="w-4 h-4 text-teal-700" />}
                <span>{copy.verifiedBadge}</span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 leading-snug">
                {isChild ? copy.childHeading : tag.displayTitle}
              </h3>
              {!isChild && tag.vehiclePlateLast4 && (
                <p className="text-sm text-slate-600 font-mono tabular-nums">
                  {copy.plateEnding} {tag.vehiclePlateLast4}
                </p>
              )}
              <p className="text-xs text-slate-500 leading-relaxed">
                {isChild ? copy.childZeroPiiReassurance : copy.privacyLine}
              </p>
            </div>

            {isChild ? (
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={() => setPanel('child_sos')}
                  className="w-full min-h-[56px] px-4 py-3.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-left transition-colors"
                >
                  <div className="font-display text-sm font-bold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {copy.childSosCta}
                  </div>
                  <div className="text-xs text-red-100 mt-0.5">{copy.childSosSubtitle}</div>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPanel('vehicle_message')}
                  className="w-full min-h-[56px] px-4 py-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-left transition-colors"
                >
                  <div className="font-display text-sm font-semibold flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 shrink-0" />
                    {copy.quickMessageTitle}
                  </div>
                  <div className="text-xs text-teal-100 mt-0.5">{copy.quickMessageSubtitle}</div>
                </button>

                <button
                  type="button"
                  onClick={() => setPanel('masked_call')}
                  className="w-full min-h-[56px] px-4 py-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-900 text-left transition-colors"
                >
                  <div className="font-display text-sm font-semibold flex items-center gap-2">
                    <PhoneCall className="w-4 h-4 text-teal-700 shrink-0" />
                    {copy.callOwnerTitle}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{copy.callOwnerSubtitle}</div>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Vehicle Quick Message Panel (Public + Mobile OTP Verified) */}
        {isActionable && panel === 'vehicle_message' && (
          <form onSubmit={handleSendVehicleMessage} className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setPanel('home');
                setErrorMsg('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 min-h-[36px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {copy.sendAnother}
            </button>

            <div className="space-y-2">
              {copy.presetReasons.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedReason(r.label)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-left text-sm transition-colors ${
                    selectedReason === r.label
                      ? 'border-teal-700 bg-teal-50/70 text-teal-950 font-medium'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <textarea
              rows={2}
              maxLength={240}
              value={finderNote}
              onChange={(e) => setFinderNote(e.target.value)}
              placeholder={copy.optionalNotePlaceholder}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-teal-600"
            />

            {renderMobileOtpGate('Vehicle Quick Message', 'teal')}

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !verifiedPhone}
              className="w-full min-h-[48px] px-4 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-xl transition-colors"
            >
              {submitting ? 'Sending Verified Alert…' : copy.sendAlertCta}
            </button>
          </form>
        )}

        {/* Masked Call Panel (Public + Mobile OTP Verified) */}
        {isActionable && panel === 'masked_call' && (
          <form onSubmit={handleConnectMaskedCall} className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setPanel('home');
                setErrorMsg('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 min-h-[36px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {copy.sendAnother}
            </button>

            {renderMobileOtpGate('Masked Call Bridge', 'teal')}

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !verifiedPhone}
              className="w-full min-h-[48px] px-4 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-xl transition-colors"
            >
              {submitting ? 'Connecting Bridge…' : copy.otpVerifyCallCta}
            </button>
          </form>
        )}

        {/* Child Safety Alert Panel (Public + Mobile OTP Verified) */}
        {isActionable && panel === 'child_sos' && (
          <form onSubmit={handleDispatchChildSos} className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setPanel('home');
                setErrorMsg('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 min-h-[36px]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {copy.sendAnother}
            </button>

            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 leading-relaxed">
              {copy.childZeroPiiReassurance}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700">
                Current Location / Landmark
              </label>
              <textarea
                rows={2}
                maxLength={240}
                value={childLocation}
                onChange={(e) => setChildLocation(e.target.value)}
                placeholder={copy.childLocationPlaceholder}
                className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-red-600"
              />
            </div>

            {renderMobileOtpGate('Child Safety SOS Alert', 'red')}

            {errorMsg && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !verifiedPhone}
              className="w-full min-h-[52px] px-4 py-3 text-sm font-bold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-xl transition-colors"
            >
              {submitting ? 'Alerting Guardians…' : copy.childConfirmSosCta}
            </button>
          </form>
        )}

        {/* Confirmation & Live Owner Reply / SMS Fallback View */}
        {panel === 'sent' && (
          <div className="space-y-4 py-2">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="font-display text-base font-bold text-slate-900">
                  {activeBridgeNumber
                    ? copy.maskedCallConnectedTitle
                    : isChild
                      ? 'All Verified Guardians Alerted'
                      : copy.alertSentTitle}
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {activeBridgeNumber ? copy.maskedCallConnectedBody : copy.alertSentBody}
                </p>
              </div>
            </div>

            {activeBridgeNumber && (
              <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-center space-y-2">
                <div className="text-xs text-teal-800">Temporary Masked Bridge Number</div>
                <div className="font-mono text-xl font-bold text-teal-950 tracking-wide tabular-nums">
                  {activeBridgeNumber}
                </div>
                <a
                  href={`tel:${activeBridgeNumber.replace(/\s/g, '')}`}
                  className="inline-flex items-center justify-center gap-2 w-full min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  Dial Masked Number
                </a>
              </div>
            )}

            {/* Live Owner Quick Reply / Guardian Claim */}
            {liveStatus?.claimedByLabel && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                <div className="text-xs font-semibold text-emerald-900">
                  {copy.guardianClaimedTitle}: {liveStatus.claimedByLabel}
                </div>
                {liveStatus.ownerQuickReply && (
                  <p className="text-sm text-emerald-950">{liveStatus.ownerQuickReply}</p>
                )}
              </div>
            )}

            {!liveStatus?.claimedByLabel && liveStatus?.ownerQuickReply && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                <div className="text-xs font-semibold text-emerald-900">
                  {copy.ownerReplyReceived}
                </div>
                <p className="text-sm font-medium text-emerald-950">“{liveStatus.ownerQuickReply}”</p>
              </div>
            )}

            {/* 60-Second Auto SMS Fallback Indicator for Vehicle Alerts */}
            {!activeBridgeNumber && !isChild && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                {liveStatus?.smsFallbackTriggered ? (
                  <div className="text-xs font-medium text-amber-800">{copy.smsFallbackTriggered}</div>
                ) : liveStatus?.status === 'owner_replied' || liveStatus?.status === 'resolved' ? (
                  <div className="text-xs text-emerald-700 font-medium">
                    Owner acknowledged on WhatsApp — SMS fallback cancelled.
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-600">
                      {copy.smsFallbackCountdown}{' '}
                      <strong className="font-mono text-slate-900 tabular-nums">{fallbackSeconds}s</strong>
                    </span>
                    <button
                      type="button"
                      onClick={handleFastForwardSms}
                      className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
                    >
                      <FastForward className="w-3.5 h-3.5" />
                      Test 60s SMS Now
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setPanel('home');
                setActiveSessionId(null);
                setLiveStatus(null);
                setActiveBridgeNumber('');
              }}
              className="w-full min-h-[44px] px-4 py-2.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
            >
              {copy.sendAnother}
            </button>
          </div>
        )}

        {/* Always-Available Emergency Helplines Footer */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="text-[11px] font-medium text-slate-500">{copy.helplinesTitle}</div>
          <div className="grid grid-cols-2 gap-2">
            <a
              href="tel:112"
              className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800 transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-red-600 shrink-0" />
              <span className="truncate">{copy.emergency112}</span>
            </a>
            <a
              href="tel:1098"
              className="min-h-[44px] px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800 transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-teal-700 shrink-0" />
              <span className="truncate">{copy.childline1098}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
