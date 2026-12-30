import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Baby,
  BellRing,
  Building2,
  Car,
  CheckCircle2,
  GraduationCap,
  Lock,
  MessageSquare,
  MoveHorizontal,
  PhoneCall,
  PhoneOff,
  QrCode,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

// Deterministic stylized QR matrix (purely visual preview — not a real DB token)
const QR_PREVIEW_GRID: number[][] = [
  [1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1],
  [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1],
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0],
  [0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1],
  [1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0],
  [1, 1, 1, 1, 1, 1, 1, 0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1],
  [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0],
  [1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0, 1],
  [1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 1, 0, 1],
  [1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0],
  [1, 1, 1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1],
];

function MiniQrArtwork({ fgColor }: { fgColor: string }) {
  return (
    <svg
      viewBox="0 0 19 19"
      className="w-full h-full"
      aria-hidden="true"
      shapeRendering="crispEdges"
    >
      {QR_PREVIEW_GRID.map((row, y) =>
        row.map((cell, x) =>
          cell === 1 ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill={fgColor} /> : null,
        ),
      )}
    </svg>
  );
}

/* ========================================================================= */
/* LAB 1: INTERACTIVE BEFORE / AFTER PRIVACY SLIDER                          */
/* ========================================================================= */
export function PrivacyBeforeAfterSlider() {
  const [splitPct, setSplitPct] = useState(52);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const rangeId = useId();

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(8, Math.min(92, Math.round(raw))));
  };

  return (
    <div className="space-y-4">
      <div
        ref={containerRef}
        onPointerDown={(e) => {
          draggingRef.current = true;
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
          updateFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        className="relative w-full aspect-[16/10] sm:aspect-[16/8.5] rounded-2xl overflow-hidden border border-[#d8cbb5] shadow-[0_14px_40px_-20px_rgba(13,74,70,0.28)] select-none touch-none cursor-ew-resize bg-[#102624]"
      >
        {/* RIGHT / UNDERLAY: Protected QR Scan Windshield */}
        <div className="absolute inset-0 bg-gradient-to-br from-[#0d4a46] via-[#0f5852] to-[#0a3330] p-5 sm:p-8 flex flex-col justify-between text-[#fffdf9]">
          <div className="flex items-center justify-between text-xs font-mono text-[#c8e8e3]">
            <span>After · QR Scan Privacy Tag</span>
            <span>Zero Digits Exposed</span>
          </div>

          <div className="flex items-center justify-end sm:justify-center">
            <div className="w-full max-w-sm rounded-2xl bg-[#fffdf9] text-[#102624] p-4 sm:p-5 shadow-lg border border-[#e3d9c6] flex items-center gap-4">
              <div className="w-16 h-16 sm:w-20 sm:h-20 p-2 rounded-xl bg-[#f7f3ec] border border-[#e3d9c6] shrink-0">
                <MiniQrArtwork fgColor="#0d4a46" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="font-mono text-[11px] font-semibold text-[#0d4a46]">
                  QRS-V4821 · Verified
                </div>
                <div className="font-display text-sm sm:text-base font-bold leading-snug">
                  Scan to alert owner safely
                </div>
                <div className="text-[11px] text-[#38504d]">
                  OTP-verified WhatsApp · Masked call · Zero spam
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#d6eeea]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <ShieldCheck className="w-4 h-4 text-[#f59e0b]" />
              Phone number stays hidden in the database
            </span>
            <span className="font-mono text-[11px] text-[#b4dad4]">60s SMS fallback</span>
          </div>
        </div>

        {/* LEFT / OVERLAY: Exposed Paper Phone Card */}
        <div
          style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
          className="absolute inset-0 bg-gradient-to-br from-[#ede4d3] via-[#f4eee2] to-[#e4d5bc] p-5 sm:p-8 flex flex-col justify-between text-[#102624]"
        >
          <div className="flex items-center justify-between text-xs font-mono text-[#7c2d12]">
            <span>Before · Paper Phone Card</span>
            <span>Exposed To Everyone</span>
          </div>

          <div className="flex items-center justify-start sm:justify-center">
            <div className="w-full max-w-sm rounded-xl bg-white p-4 sm:p-5 border-2 border-dashed border-[#b45309]/50 -rotate-1 shadow-md space-y-2">
              <div className="font-mono text-[11px] text-[#9a3412] font-semibold">
                Handwritten on Windshield
              </div>
              <div className="font-display text-lg sm:text-xl font-bold text-[#102624]">
                Call if parked wrong:
              </div>
              <div className="font-mono text-xl sm:text-2xl font-bold tracking-wider text-[#9a3412] tabular-nums">
                +91 98450 •••••
              </div>
              <div className="text-[11px] text-[#574534]">
                Copied by passersby · Prank calls · Data broker scrapers
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7c2d12]">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <PhoneOff className="w-4 h-4" />
              No OTP check, no call masking, no blocklist
            </span>
          </div>
        </div>

        {/* Draggable Split Handle */}
        <div
          style={{ left: `${splitPct}%` }}
          className="absolute inset-y-0 w-0.5 bg-[#f59e0b] -translate-x-1/2 pointer-events-none"
        >
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-[#f59e0b] text-[#102624] shadow-lg border-2 border-[#fffdf9] flex items-center justify-center">
            <MoveHorizontal className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Accessible Range Control */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
        <label htmlFor={rangeId} className="text-xs font-medium text-[#38504d]">
          Drag the handle or slide to compare exposed vs. protected parking contact:
        </label>
        <div className="flex items-center gap-3 min-w-[210px]">
          <span className="font-mono text-[11px] text-[#7c2d12]">Paper</span>
          <input
            id={rangeId}
            type="range"
            min={8}
            max={92}
            value={splitPct}
            onChange={(e) => setSplitPct(Number(e.target.value))}
            className="flex-1 accent-[#0d4a46] cursor-pointer h-2"
            aria-label="Privacy comparison slider"
          />
          <span className="font-mono text-[11px] text-[#0d4a46] font-semibold">QR Tag</span>
        </div>
      </div>
    </div>
  );
}

/* ========================================================================= */
/* LAB 2: INTERACTIVE SCAN -> OTP -> ALERT PHONE SIMULATOR                   */
/* ========================================================================= */
type SimStep = 'idle' | 'scanning' | 'otp' | 'dispatched';

export function LiveScanPhoneSimulator() {
  const [scenario, setScenario] = useState<'vehicle' | 'child'>('vehicle');
  const [step, setStep] = useState<SimStep>('idle');
  const [otpInput, setOtpInput] = useState('');
  const [smsEscalated, setSmsEscalated] = useState(false);
  const scanTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) window.clearTimeout(scanTimerRef.current);
    };
  }, []);

  const clearTimer = () => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
  };

  const handleSwitchScenario = (next: 'vehicle' | 'child') => {
    clearTimer();
    setScenario(next);
    setStep('idle');
    setOtpInput('');
    setSmsEscalated(false);
  };

  const handleStartScan = () => {
    clearTimer();
    setSmsEscalated(false);
    setOtpInput('');
    setStep('scanning');
    scanTimerRef.current = window.setTimeout(() => {
      setStep('otp');
    }, 1150);
  };

  const handleVerifyOtp = () => {
    if (otpInput.length < 6) {
      setOtpInput('482910');
    }
    setStep('dispatched');
  };

  const handleReset = () => {
    clearTimer();
    setStep('idle');
    setOtpInput('');
    setSmsEscalated(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
      {/* Left Interactive Narrative & Stepper */}
      <div className="lg:col-span-6 space-y-6">
        <div className="space-y-2.5">
          <p className="font-mono text-xs font-semibold text-[#92400e]">
            Interactive Demo · Zero Database Writes
          </p>
          <h2
            className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-[#102624] tracking-tight leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Walk through a real scan in 10 seconds
          </h2>
          <p className="text-sm sm:text-base text-[#38504d] leading-relaxed">
            Test both a parked car scenario and a school bag emergency. Every step runs right inside
            any phone browser with no app install.
          </p>
        </div>

        {/* Shared-Element Scenario Tabs */}
        <div
          role="tablist"
          aria-label="Choose simulation scenario"
          className="inline-flex p-1 rounded-xl bg-[#ede4d3] border border-[#d8cbb5]"
        >
          {(
            [
              { id: 'vehicle', label: 'Vehicle Tag', icon: Car },
              { id: 'child', label: 'Child Bag Tag', icon: Baby },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = scenario === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSwitchScenario(tab.id)}
                className={`relative min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors ${
                  active ? 'text-[#fffdf9]' : 'text-[#102624] hover:text-[#0d4a46]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="simScenarioPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg bg-[#0d4a46]"
                  />
                )}
                <Icon className="w-4 h-4 relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Stepper Checklist */}
        <ol className="space-y-3">
          {[
            {
              key: 'idle',
              num: '01',
              title: 'Point phone camera at sticker',
              desc: 'Opens directly in Chrome or Safari without login.',
              active: step === 'idle' || step === 'scanning',
              done: step === 'otp' || step === 'dispatched',
            },
            {
              key: 'otp',
              num: '02',
              title: 'One-time 6-digit finder OTP',
              desc: 'Blocks prank calls and logs device fingerprint for abuse protection.',
              active: step === 'otp',
              done: step === 'dispatched',
            },
            {
              key: 'dispatched',
              num: '03',
              title:
                scenario === 'vehicle'
                  ? 'WhatsApp alert + 60s SMS escalation'
                  : 'Simultaneous 4-guardian Child SOS',
              desc:
                scenario === 'vehicle'
                  ? 'Unanswered alerts escalate automatically via SMS fallback.'
                  : 'Bypasses quiet hours while 112 and 1098 stay pinned.',
              active: step === 'dispatched',
              done: false,
            },
          ].map((s) => (
            <li
              key={s.key}
              className={`p-4 rounded-xl border transition-colors flex items-start gap-3.5 ${
                s.active
                  ? 'bg-[#fffdf9] border-[#0d4a46] shadow-sm'
                  : s.done
                    ? 'bg-[#e7f2f0] border-[#b7d6d1]'
                    : 'bg-[#f7f3ec] border-[#e3d9c6]'
              }`}
            >
              <span
                className={`font-mono text-xs font-bold mt-0.5 shrink-0 ${
                  s.done ? 'text-[#0d4a46]' : s.active ? 'text-[#b45309]' : 'text-[#5b716e]'
                }`}
              >
                {s.done ? '✓' : s.num}
              </span>
              <div className="space-y-0.5">
                <div className="text-sm font-semibold text-[#102624]">{s.title}</div>
                <div className="text-xs text-[#38504d]">{s.desc}</div>
              </div>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap items-center gap-3">
          {step === 'idle' && (
            <button
              type="button"
              onClick={handleStartScan}
              className="min-h-[48px] px-6 py-2.5 text-sm font-semibold rounded-xl bg-[#f59e0b] hover:bg-[#d97706] text-[#102624] inline-flex items-center gap-2 transition-colors shadow-sm"
            >
              <QrCode className="w-4 h-4" />
              Simulate Live Scan
            </button>
          )}
          {step !== 'idle' && (
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[44px] px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-[#fffdf9] hover:bg-[#ede4d3] text-[#102624] border border-[#d8cbb5] inline-flex items-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Replay Demo
            </button>
          )}
        </div>
      </div>

      {/* Right Tactile Phone Frame */}
      <div className="lg:col-span-6 flex justify-center">
        <div className="w-full max-w-[360px] rounded-[2rem] bg-[#102624] p-3 shadow-[0_24px_60px_-20px_rgba(13,74,70,0.45)] border border-[#1d3e3b]">
          <div className="rounded-[1.5rem] bg-[#fffdf9] overflow-hidden min-h-[450px] flex flex-col">
            {/* Phone Status Strip */}
            <div className="px-5 py-3 bg-[#0d4a46] text-[#fffdf9] flex items-center justify-between text-xs font-mono">
              <span>{scenario === 'vehicle' ? 'QRS-V4821' : 'QRS-C7314'}</span>
              <span>EN / हिन्दी</span>
            </div>

            <div className="flex-1 p-5 flex flex-col justify-between">
              <AnimatePresence mode="wait">
                {step === 'idle' && (
                  <motion.div
                    key={`idle-${scenario}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.22, ease: EASE_OUT }}
                    className="flex-1 flex flex-col items-center justify-center text-center gap-5 py-6"
                  >
                    <div className="w-32 h-32 p-3 rounded-2xl bg-[#f7f3ec] border-2 border-[#d8cbb5] shadow-inner">
                      <MiniQrArtwork fgColor="#0d4a46" />
                    </div>
                    <div className="space-y-1.5">
                      <div className="font-display text-lg font-bold text-[#102624]">
                        {scenario === 'vehicle' ? 'Silver Sedan · 4821' : 'Verified Child Safety Tag'}
                      </div>
                      <p className="text-xs text-[#38504d] max-w-[230px] mx-auto leading-relaxed">
                        {scenario === 'vehicle'
                          ? 'Tap below to watch a helper scan this windshield sticker safely.'
                          : 'Zero name, photo, or phone shown. Ready to trigger guardian SOS.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleStartScan}
                      className="w-full min-h-[46px] rounded-xl bg-[#0d4a46] hover:bg-[#0a3a37] text-[#fffdf9] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <Smartphone className="w-4 h-4 text-[#f59e0b]" />
                      Simulate Camera Scan
                    </button>
                  </motion.div>
                )}

                {step === 'scanning' && (
                  <motion.div
                    key="scanning"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="flex-1 flex flex-col items-center justify-center gap-5 py-8"
                  >
                    <div className="relative w-40 h-40 rounded-2xl bg-[#102624] p-4 flex items-center justify-center overflow-hidden">
                      <div className="w-28 h-28 p-2 rounded-lg bg-[#fffdf9]/95">
                        <MiniQrArtwork fgColor="#102624" />
                      </div>
                      <motion.div
                        initial={{ y: -62 }}
                        animate={{ y: 62 }}
                        transition={{
                          repeat: Infinity,
                          repeatType: 'reverse',
                          duration: 0.85,
                          ease: 'easeInOut',
                        }}
                        className="absolute inset-x-3 h-0.5 bg-[#f59e0b] shadow-[0_0_12px_#f59e0b]"
                      />
                    </div>
                    <div className="text-center space-y-1">
                      <div className="font-display text-sm font-bold text-[#102624]">
                        Reading encrypted token…
                      </div>
                      <div className="font-mono text-[11px] text-[#38504d]">
                        Checking zero-PII record
                      </div>
                    </div>
                  </motion.div>
                )}

                {step === 'otp' && (
                  <motion.div
                    key="otp"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.22, ease: EASE_OUT }}
                    className="flex-1 flex flex-col justify-between gap-4 py-2"
                  >
                    <div className="space-y-2">
                      <div className="font-mono text-[11px] font-semibold text-[#92400e]">
                        Step 2 · Anti-Spam Check
                      </div>
                      <h4 className="font-display text-lg font-bold text-[#102624] leading-snug">
                        {scenario === 'vehicle'
                          ? 'Verify once to message owner'
                          : 'Verify to dispatch Child SOS'}
                      </h4>
                      <p className="text-xs text-[#38504d] leading-relaxed">
                        {scenario === 'vehicle'
                          ? '“Car is blocking driveway / gate.” Enter sample OTP to send.'
                          : 'All 4 registered family guardians receive your alert instantly.'}
                      </p>
                    </div>

                    <div className="space-y-3">
                      <div className="p-3 rounded-xl bg-[#f7f3ec] border border-[#e3d9c6] flex items-center justify-between">
                        <span className="text-xs text-[#38504d]">Sample OTP:</span>
                        <button
                          type="button"
                          onClick={() => setOtpInput('482910')}
                          className="font-mono text-xs font-bold text-[#0d4a46] underline underline-offset-2"
                        >
                          Fill 482910
                        </button>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="6-digit OTP"
                        aria-label="Simulated OTP code"
                        className="w-full h-12 px-4 rounded-xl border border-[#d8cbb5] bg-white font-mono text-lg font-bold tracking-[0.28em] text-center text-[#102624] focus:outline-none focus:ring-2 focus:ring-[#0d4a46]"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleVerifyOtp}
                      className={`w-full min-h-[48px] rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                        scenario === 'child'
                          ? 'bg-[#b45309] hover:bg-[#92400e] text-[#fffdf9]'
                          : 'bg-[#0d4a46] hover:bg-[#0a3a37] text-[#fffdf9]'
                      }`}
                    >
                      {scenario === 'child' ? (
                        <>
                          <ShieldAlert className="w-4 h-4" />
                          Verify &amp; Trigger Child SOS
                        </>
                      ) : (
                        <>
                          <MessageSquare className="w-4 h-4" />
                          Verify &amp; Send WhatsApp Alert
                        </>
                      )}
                    </button>
                  </motion.div>
                )}

                {step === 'dispatched' && (
                  <motion.div
                    key={`done-${scenario}`}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.24, ease: EASE_OUT }}
                    className="flex-1 flex flex-col justify-between gap-4 py-2"
                  >
                    <div className="space-y-3">
                      <div className="w-11 h-11 rounded-xl bg-[#e7f2f0] text-[#0d4a46] flex items-center justify-center">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <h4 className="font-display text-lg font-bold text-[#102624] leading-snug">
                        {scenario === 'vehicle'
                          ? smsEscalated
                            ? 'Escalated via SMS fallback'
                            : 'WhatsApp alert delivered'
                          : 'SOS dispatched to 4 guardians'}
                      </h4>
                      <p className="text-xs text-[#38504d] leading-relaxed">
                        {scenario === 'vehicle'
                          ? smsEscalated
                            ? 'Owner missed WhatsApp after 60s, so a high-priority SMS fallback fired automatically.'
                            : 'The car owner received your message immediately—your number and theirs remain masked.'
                          : 'Quiet hours were bypassed on all 4 guardian phones. Keep the child safe nearby.'}
                      </p>
                    </div>

                    {scenario === 'vehicle' ? (
                      <div className="space-y-2.5">
                        {!smsEscalated && (
                          <button
                            type="button"
                            onClick={() => setSmsEscalated(true)}
                            className="w-full min-h-[44px] rounded-xl bg-[#fef3c7] hover:bg-[#fde68a] border border-[#f59e0b]/60 text-[#78350f] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                          >
                            <BellRing className="w-4 h-4" />
                            Simulate 60s Unread → SMS Fallback
                          </button>
                        )}
                        <div className="p-3 rounded-xl bg-[#f7f3ec] border border-[#e3d9c6] flex items-center justify-between text-xs text-[#102624]">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <PhoneCall className="w-3.5 h-3.5 text-[#0d4a46]" />
                            Masked voice call available
                          </span>
                          <span className="font-mono text-[11px] text-[#0d4a46]">Protected</span>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#e3d9c6]">
                        <div className="p-3 rounded-xl bg-[#f7f3ec] border border-[#e3d9c6]">
                          <div className="text-[11px] text-[#38504d]">Emergency</div>
                          <div className="font-mono text-xl font-bold text-[#102624] tabular-nums">
                            112
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-[#f7f3ec] border border-[#e3d9c6]">
                          <div className="text-[11px] text-[#38504d]">Childline</div>
                          <div className="font-mono text-xl font-bold text-[#102624] tabular-nums">
                            1098
                          </div>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleReset}
                      className="w-full min-h-[42px] rounded-xl border border-[#d8cbb5] text-xs font-semibold text-[#102624] hover:bg-[#f7f3ec] transition-colors"
                    >
                      Run Another Scenario
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ========================================================================= */
/* LAB 3: TACTILE STICKER PREVIEWER                                          */
/* ========================================================================= */
type FinishId = 'forest' | 'amber' | 'ink';

const FINISH_STYLES: Record<
  FinishId,
  {
    label: string;
    cardBg: string;
    text: string;
    subText: string;
    accentBg: string;
    qrFg: string;
    swatch: string;
  }
> = {
  forest: {
    label: 'Forest Teal',
    cardBg: 'bg-[#0d4a46]',
    text: 'text-[#fffdf9]',
    subText: 'text-[#cbe8e3]',
    accentBg: 'bg-[#f59e0b] text-[#102624]',
    qrFg: '#0d4a46',
    swatch: 'bg-[#0d4a46]',
  },
  amber: {
    label: 'Sunlit Amber',
    cardBg: 'bg-[#f59e0b]',
    text: 'text-[#102624]',
    subText: 'text-[#451a03]',
    accentBg: 'bg-[#102624] text-[#fffdf9]',
    qrFg: '#102624',
    swatch: 'bg-[#f59e0b]',
  },
  ink: {
    label: 'Midnight Ink',
    cardBg: 'bg-[#102624]',
    text: 'text-[#fffdf9]',
    subText: 'text-[#c4d5d2]',
    accentBg: 'bg-[#fffdf9] text-[#102624]',
    qrFg: '#102624',
    swatch: 'bg-[#102624]',
  },
};

export function TactileStickerPreviewer() {
  const [kind, setKind] = useState<'vehicle' | 'child'>('vehicle');
  const [finish, setFinish] = useState<FinishId>('forest');
  const [label, setLabel] = useState('Silver Sedan');
  const [last4, setLast4] = useState('4821');

  const style = FINISH_STYLES[finish];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
      {/* Live Physical Sticker Card */}
      <div className="lg:col-span-6 flex items-center justify-center order-2 lg:order-1">
        <motion.div
          whileHover={{ y: -4, rotate: kind === 'vehicle' ? -0.6 : 0.6 }}
          transition={{ duration: 0.24, ease: EASE_OUT }}
          className={`w-full max-w-[400px] rounded-3xl p-6 sm:p-7 shadow-[0_28px_60px_-24px_rgba(16,38,36,0.45)] ${style.cardBg} ${style.text} space-y-5`}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-display text-sm font-bold">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              QR Scan
            </div>
            <span className={`font-mono text-[11px] font-bold px-2.5 py-1 rounded-md ${style.accentBg}`}>
              {kind === 'vehicle' ? 'VEHICLE TAG' : 'CHILD SOS'}
            </span>
          </div>

          <div className="flex items-center gap-5">
            <div className="w-28 h-28 sm:w-32 sm:h-32 p-2.5 rounded-2xl bg-[#fffdf9] shadow-sm shrink-0">
              <MiniQrArtwork fgColor={style.qrFg} />
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className={`font-mono text-xs font-semibold ${style.subText}`}>
                {kind === 'vehicle' ? 'QRS-V4821' : 'QRS-C7314'}
              </div>
              <div className="font-display text-lg sm:text-xl font-bold leading-tight truncate">
                {kind === 'vehicle' ? label.trim() || 'Private Vehicle' : 'Verified Child Tag'}
              </div>
              <div className={`text-xs leading-snug ${style.subText}`}>
                {kind === 'vehicle'
                  ? last4.trim()
                    ? `Plate ending ${last4.trim()} · Zero phone shown`
                    : 'Scan to reach owner safely'
                  : 'Zero name, photo, or phone displayed'}
              </div>
            </div>
          </div>

          <div className={`pt-4 border-t border-current/20 flex items-center justify-between text-[11px] font-mono ${style.subText}`}>
            <span>{kind === 'vehicle' ? 'EN / HI · WhatsApp + SMS' : 'SOS: 112 · Childline: 1098'}</span>
            <span>UV Waterproof</span>
          </div>
        </motion.div>
      </div>

      {/* Controls */}
      <div className="lg:col-span-6 space-y-6 order-1 lg:order-2">
        <div className="space-y-2.5">
          <p className="font-mono text-xs font-semibold text-[#92400e]">
            Physical Sticker Studio
          </p>
          <h2
            className="font-display text-2xl sm:text-3xl font-bold text-[#102624] tracking-tight leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Preview how your weatherproof sticker looks
          </h2>
          <p className="text-sm sm:text-base text-[#38504d] leading-relaxed">
            Pick a finish and test our built-in privacy lock—try switching to a Child Bag Tag to see
            personal details disappear automatically.
          </p>
        </div>

        {/* Tag Type */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#102624]">Tag type</div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setKind('vehicle')}
              className={`min-h-[46px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                kind === 'vehicle'
                  ? 'bg-[#0d4a46] border-[#0d4a46] text-[#fffdf9]'
                  : 'bg-[#fffdf9] border-[#d8cbb5] text-[#102624] hover:border-[#0d4a46]'
              }`}
            >
              <Car className="w-4 h-4" />
              Vehicle Sticker
            </button>
            <button
              type="button"
              onClick={() => setKind('child')}
              className={`min-h-[46px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                kind === 'child'
                  ? 'bg-[#0d4a46] border-[#0d4a46] text-[#fffdf9]'
                  : 'bg-[#fffdf9] border-[#d8cbb5] text-[#102624] hover:border-[#0d4a46]'
              }`}
            >
              <Baby className="w-4 h-4" />
              Child Bag Tag
            </button>
          </div>
        </div>

        {/* Finish Swatches */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#102624]">Sticker finish</div>
          <div className="flex flex-wrap gap-2.5">
            {(Object.keys(FINISH_STYLES) as FinishId[]).map((id) => {
              const f = FINISH_STYLES[id];
              const selected = finish === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFinish(id)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors ${
                    selected
                      ? 'bg-[#fffdf9] border-[#0d4a46] ring-1 ring-[#0d4a46] text-[#102624]'
                      : 'bg-[#fffdf9] border-[#d8cbb5] text-[#38504d] hover:border-[#0d4a46]'
                  }`}
                >
                  <span className={`w-3.5 h-3.5 rounded-full border border-black/10 ${f.swatch}`} />
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Safe Descriptor Controls OR Locked Child Privacy Notice */}
        {kind === 'vehicle' ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="sm:col-span-2 block space-y-1.5">
              <span className="text-xs font-semibold text-[#102624]">Safe vehicle descriptor</span>
              <input
                type="text"
                maxLength={22}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g., Silver Sedan"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#d8cbb5] bg-[#fffdf9] text-sm font-medium text-[#102624] focus:outline-none focus:ring-2 focus:ring-[#0d4a46]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-[#102624]">Last 4 digits</span>
              <input
                type="text"
                maxLength={4}
                value={last4}
                onChange={(e) => setLast4(e.target.value.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4))}
                placeholder="4821"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#d8cbb5] bg-[#fffdf9] font-mono text-sm font-bold text-[#102624] focus:outline-none focus:ring-2 focus:ring-[#0d4a46]"
              />
            </label>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-[#e7f2f0] border border-[#b7d6d1] flex items-start gap-3 text-xs text-[#102624]">
            <Lock className="w-4 h-4 text-[#0d4a46] shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <span className="font-semibold">Zero-PII Child Privacy Lock:</span> Custom names,
              school labels, photos, and parent numbers are intentionally disabled on public child
              tags so strangers see only emergency help options and{' '}
              <span className="font-mono font-semibold">112 / 1098</span>.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

/* ========================================================================= */
/* LAB 4: SCHOOL, RWA & DEALER ROLLOUT ESTIMATOR                             */
/* ========================================================================= */
type OrgType = 'school' | 'rwa' | 'dealer';

const ORG_CONFIG: Record<
  OrgType,
  { label: string; unit: string; icon: typeof Building2; note: string; baseUnitPrice: number }
> = {
  school: {
    label: 'School',
    unit: 'students',
    icon: GraduationCap,
    note: 'Includes zero-PII parent handover sheets and grade-wise batch codes.',
    baseUnitPrice: 179,
  },
  rwa: {
    label: 'Housing Society (RWA)',
    unit: 'vehicles / flats',
    icon: Building2,
    note: 'Replaces exposed paper gate registers with private tower-level rollouts.',
    baseUnitPrice: 199,
  },
  dealer: {
    label: 'Auto Dealer',
    unit: 'deliveries / yr',
    icon: Car,
    note: 'Pre-mapped sticker batches ready to place on windshields at delivery.',
    baseUnitPrice: 189,
  },
};

export function CommunityRolloutEstimator() {
  const [orgType, setOrgType] = useState<OrgType>('school');
  const [quantity, setQuantity] = useState(350);
  const sliderId = useId();

  const estimate = useMemo(() => {
    const cfg = ORG_CONFIG[orgType];
    const discountPct = quantity >= 1000 ? 0.28 : quantity >= 500 ? 0.2 : quantity >= 200 ? 0.12 : 0;
    const perTag = Math.round(cfg.baseUnitPrice * (1 - discountPct));
    const annualTotal = perTag * quantity;
    const batches = Math.ceil(quantity / 100);
    return { cfg, discountPct, perTag, annualTotal, batches };
  }, [orgType, quantity]);

  return (
    <div className="rounded-3xl bg-[#0d4a46] text-[#fffdf9] p-6 sm:p-10 shadow-[0_24px_60px_-24px_rgba(13,74,70,0.5)] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
      <div className="lg:col-span-7 space-y-6">
        <div className="space-y-2">
          <p className="font-mono text-xs text-[#f59e0b]">
            For Schools, Societies &amp; Dealerships
          </p>
          <h2
            className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Estimate your community rollout in seconds
          </h2>
          <p className="text-sm text-[#d2ebe7] leading-relaxed max-w-[54ch]">
            Drag the slider to preview indicative annual pricing, number of print-ready QR batches,
            and volume savings—all with zero personal phone numbers stored in your admin console.
          </p>
        </div>

        {/* Org Type Selector */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Organisation type">
          {(Object.keys(ORG_CONFIG) as OrgType[]).map((id) => {
            const Icon = ORG_CONFIG[id].icon;
            const active = orgType === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setOrgType(id)}
                className={`min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                  active
                    ? 'bg-[#f59e0b] text-[#102624]'
                    : 'bg-[#0a3a37] text-[#e5f3f1] border border-[#246661] hover:border-[#f59e0b]/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                {ORG_CONFIG[id].label}
              </button>
            );
          })}
        </div>

        {/* Scale Slider */}
        <div className="space-y-3 pt-1">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor={sliderId} className="text-xs sm:text-sm font-medium text-[#d2ebe7]">
              Rollout size ({estimate.cfg.unit})
            </label>
            <span className="font-mono text-2xl font-bold text-[#fffdf9] tabular-nums">
              {quantity.toLocaleString('en-IN')}
            </span>
          </div>
          <input
            id={sliderId}
            type="range"
            min={50}
            max={2000}
            step={50}
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            className="w-full accent-[#f59e0b] cursor-pointer h-2"
          />
          <div className="flex justify-between font-mono text-[11px] text-[#b4dad4] tabular-nums">
            <span>50</span>
            <span>500</span>
            <span>1,000</span>
            <span>2,000</span>
          </div>
        </div>
      </div>

      {/* Output Summary Card */}
      <div className="lg:col-span-5 rounded-2xl bg-[#fffdf9] text-[#102624] p-6 space-y-5 shadow-lg">
        <div className="space-y-1 border-b border-[#e3d9c6] pb-4">
          <div className="font-mono text-[11px] text-[#92400e] font-semibold">
            Indicative Annual Estimate
          </div>
          <div className="font-mono text-3xl sm:text-4xl font-bold text-[#0d4a46] tabular-nums">
            ₹{estimate.annualTotal.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-[#38504d] font-mono tabular-nums">
            ₹{estimate.perTag} / tag / yr
            {estimate.discountPct > 0
              ? ` · ${Math.round(estimate.discountPct * 100)}% volume tier`
              : ' · Starter tier'}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[#f7f3ec] border border-[#e3d9c6]">
            <div className="text-[#38504d]">QR batches</div>
            <div className="font-mono text-lg font-bold text-[#102624] tabular-nums mt-0.5">
              {estimate.batches}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#f7f3ec] border border-[#e3d9c6]">
            <div className="text-[#38504d]">PII exposed</div>
            <div className="font-mono text-lg font-bold text-[#0d4a46] tabular-nums mt-0.5">
              0
            </div>
          </div>
        </div>

        <p className="text-xs text-[#38504d] leading-relaxed">{estimate.cfg.note}</p>

        <Link
          to="/buy"
          className="w-full min-h-[48px] rounded-xl bg-[#0d4a46] hover:bg-[#0a3a37] text-[#fffdf9] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          Request Rollout Pack
          <ArrowRight className="w-4 h-4 text-[#f59e0b]" />
        </Link>
      </div>
    </div>
  );
}
