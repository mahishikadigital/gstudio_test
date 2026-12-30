import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import jsQR from 'jsqr';
import {
  Camera,
  QrCode,
  Search,
  Upload,
  X,
  ArrowRight,
  AlertCircle,
  Loader2,
  Hash,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import { resolveTagFromScannerInput } from '../lib/qrscanService';

type ScannerTab = 'camera' | 'token' | 'tag_code';

interface Props {
  variant?: 'hero' | 'compact';
}

function detectInputMode(raw: string): string {
  const t = raw.trim();
  if (!t) return 'Type a Tag Code (QRS-V4821), Public Token, or paste a QR URL';
  if (/\/t\/|[?&]scan=|^https?:\/\//i.test(t)) return 'Detected: QR Scan Link';
  if (/^qrs[- ]?[vc]/i.test(t)) return 'Detected: Printed Tag Code';
  return 'Detected: Public Token';
}

export function StickyScannerBar({ variant = 'hero' }: Props) {
  const navigate = useNavigate();
  const [queryText, setQueryText] = useState('');
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState('');

  // Modal state for full 3-way scanner (Camera QR / Upload QR / Token / Tag Code)
  const [modalOpen, setModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ScannerTab>('camera');
  const [cameraError, setCameraError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [modalInput, setModalInput] = useState('');
  const [modalError, setModalError] = useState('');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const detectedHint = useMemo(() => detectInputMode(queryText), [queryText]);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const resolveAndNavigate = useCallback(
    async (raw: string, target: 'bar' | 'modal') => {
      const cleaned = raw.trim();
      if (!cleaned) return;
      if (target === 'bar') setLookupError('');
      else setModalError('');
      setLookingUp(true);
      try {
        const result = await resolveTagFromScannerInput(cleaned);
        if (!result) {
          const msg =
            'No QR safety tag matched that QR code, token, or tag code (e.g. QRS-V4821).';
          if (target === 'bar') setLookupError(msg);
          else setModalError(msg);
          return;
        }
        stopCamera();
        setModalOpen(false);
        setQueryText('');
        setModalInput('');
        navigate(`/t/${encodeURIComponent(result.tag.publicToken)}`);
      } catch {
        const msg = 'Unable to verify that tag right now. Please try again.';
        if (target === 'bar') setLookupError(msg);
        else setModalError(msg);
      } finally {
        setLookingUp(false);
      }
    },
    [navigate, stopCamera],
  );

  // Live Camera QR Decode Loop
  useEffect(() => {
    if (!modalOpen || activeTab !== 'camera') {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError('');

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Live camera is unavailable in this browser. Upload a QR photo below or enter the Token / Tag Code.',
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraActive(true);
        }

        const scanFrame = () => {
          if (cancelled) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (decoded?.data) {
                stopCamera();
                resolveAndNavigate(decoded.data, 'modal');
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      } catch {
        if (!cancelled) {
          setCameraError(
            'Camera permission was declined or no camera was detected. Upload a QR sticker image below instead.',
          );
        }
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [modalOpen, activeTab, stopCamera, resolveAndNavigate]);

  // Decode QR from an uploaded / captured photo
  const handleQrImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setModalError('');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (!decoded?.data) {
          setModalError(
            'Could not detect a clear QR code in that image. Try closer framing or enter the Tag Code.',
          );
          return;
        }
        resolveAndNavigate(decoded.data, 'modal');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleBarSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    resolveAndNavigate(queryText, 'bar');
  };

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    resolveAndNavigate(modalInput, 'modal');
  };

  const openScannerTab = (tab: ScannerTab) => {
    setActiveTab(tab);
    setModalError('');
    setModalOpen(true);
  };

  return (
    <>
      {variant === 'hero' ? (
        /* ================================================================== */
        /* WARM TACTILE 320px–340px SEARCH & 3-WAY SCANNER STAGE              */
        /* ================================================================== */
        <section
          aria-label="Instant QR Safety Tag Search and Scanner"
          className="relative bg-[#0d4a46] text-[#fffdf9] border-b border-[#093633] overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(245,158,11,0.16),_transparent_55%),radial-gradient(ellipse_at_bottom_left,_rgba(45,212,191,0.12),_transparent_58%)]"
          />

          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 min-h-[320px] sm:min-h-[340px] flex flex-col justify-center gap-6">
            {/* Heading & Editorial Lead */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-9 space-y-1.5">
                <p className="font-mono text-xs text-[#fde68a] tracking-wide">
                  Zero-Login Public Tag Scanner · Scan QR, Token, or Tag Code
                </p>
                <h2
                  className="font-display text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-tight text-[#fffdf9] leading-[1.15]"
                  style={{ textWrap: 'balance' }}
                >
                  Found a parked vehicle or child safety tag? Search or scan right here.
                </h2>
              </div>
              <div className="lg:col-span-3 lg:text-right text-xs text-[#d6eeea] flex items-center lg:justify-end gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#f59e0b] shrink-0" />
                <span>OTP-verified · No app needed</span>
              </div>
            </div>

            {/* Warm Paper-White Tactile Search Console */}
            <div className="bg-[#fffdf9] rounded-2xl p-2.5 sm:p-3 shadow-[0_20px_50px_-20px_rgba(9,54,51,0.65)] border border-[#e3d9c6]">
              <form
                onSubmit={handleBarSubmit}
                className="flex flex-col md:flex-row items-stretch gap-2.5 sm:gap-3"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="w-6 h-6 text-[#0d4a46] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={queryText}
                    onChange={(e) => {
                      setQueryText(e.target.value);
                      if (lookupError) setLookupError('');
                    }}
                    placeholder="Type QRS-V4821, Public Token, or QR link…"
                    aria-label="Enter QR link, public token, or printed tag code"
                    className="w-full h-16 sm:h-[72px] pl-13 pr-11 text-lg sm:text-2xl font-semibold tracking-tight text-[#102624] placeholder:text-[#5b716e] placeholder:font-normal bg-[#f7f3ec] focus:bg-white border-2 border-[#d8cbb5] focus:border-[#0d4a46] rounded-xl focus:outline-none transition-colors"
                  />
                  {queryText && (
                    <button
                      type="button"
                      onClick={() => {
                        setQueryText('');
                        setLookupError('');
                      }}
                      aria-label="Clear search text"
                      className="absolute right-3 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[#38504d] hover:text-[#102624] rounded-lg hover:bg-[#ede4d3] transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 md:flex items-stretch gap-2.5 shrink-0">
                  <button
                    type="submit"
                    disabled={lookingUp || !queryText.trim()}
                    className="min-h-[56px] sm:h-[72px] px-5 sm:px-8 text-base sm:text-lg font-bold text-[#102624] bg-[#f59e0b] hover:bg-[#d97706] disabled:bg-[#ede4d3] disabled:text-[#5b716e] rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shadow-xs"
                  >
                    {lookingUp ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>Searching…</span>
                      </>
                    ) : (
                      <>
                        <span>Find Tag</span>
                        <ArrowRight className="w-5 h-5" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openScannerTab('camera')}
                    className="min-h-[56px] sm:h-[72px] px-4 sm:px-6 text-base sm:text-lg font-semibold text-[#fffdf9] bg-[#0d4a46] hover:bg-[#0a3a37] rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                  >
                    <Camera className="w-5 h-5 text-[#fde68a] shrink-0" />
                    <span>Scan QR</span>
                  </button>
                </div>
              </form>

              {/* Live Typing Status & Error Feedback */}
              <div className="mt-2.5 px-2 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                {lookupError ? (
                  <div className="flex items-center gap-2 text-red-700 font-medium">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{lookupError}</span>
                  </div>
                ) : (
                  <span className="text-[#38504d] font-medium">{detectedHint}</span>
                )}
                <span className="font-mono text-[11px] text-[#0d4a46] font-semibold">
                  Try sample code: QRS-V4821
                </span>
              </div>
            </div>

            {/* 3 Tactile Quick-Tap Way Selector Tiles */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => openScannerTab('camera')}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0a3a37]/90 hover:bg-[#09322f] border border-[#246661] hover:border-[#f59e0b]/70 text-left flex items-center justify-between gap-3 transition-colors"
              >
                <span className="flex items-center gap-2.5 text-sm font-semibold text-[#fffdf9]">
                  <Camera className="w-4 h-4 text-[#fde68a] shrink-0" />
                  1. Scan QR Camera / Photo
                </span>
                <ArrowRight className="w-4 h-4 text-[#b4dad4] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openScannerTab('token')}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0a3a37]/90 hover:bg-[#09322f] border border-[#246661] hover:border-[#f59e0b]/70 text-left flex items-center justify-between gap-3 transition-colors"
              >
                <span className="flex items-center gap-2.5 text-sm font-semibold text-[#fffdf9]">
                  <KeyRound className="w-4 h-4 text-[#fde68a] shrink-0" />
                  2. Lookup Public Token
                </span>
                <ArrowRight className="w-4 h-4 text-[#b4dad4] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openScannerTab('tag_code')}
                className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0a3a37]/90 hover:bg-[#09322f] border border-[#246661] hover:border-[#f59e0b]/70 text-left flex items-center justify-between gap-3 transition-colors"
              >
                <span className="flex items-center gap-2.5 text-sm font-semibold text-[#fffdf9]">
                  <Hash className="w-4 h-4 text-[#fde68a] shrink-0" />
                  3. Enter Tag Code (QRS-V…)
                </span>
                <ArrowRight className="w-4 h-4 text-[#b4dad4] shrink-0" />
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* ================================================================== */
        /* COMPACT STICKY FINDER BAR (FOR /buy CHECKOUT PAGE)                 */
        /* ================================================================== */
        <div className="sticky top-16 z-30 bg-slate-950 border-b border-slate-800 text-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-200 shrink-0 pr-1">
              <QrCode className="w-4 h-4 text-teal-300 shrink-0" />
              <span className="font-semibold text-white whitespace-nowrap">Tag Scanner</span>
            </div>

            <form onSubmit={handleBarSubmit} className="flex-1 flex items-center gap-2 min-w-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-slate-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={queryText}
                  onChange={(e) => {
                    setQueryText(e.target.value);
                    if (lookupError) setLookupError('');
                  }}
                  placeholder="Type Tag Code (QRS-V4821), Token, or QR link…"
                  aria-label="Enter QR link, public token, or tag code"
                  className="w-full h-11 pl-10 pr-3 text-sm sm:text-base font-semibold bg-white text-slate-950 placeholder:text-slate-500 placeholder:font-normal border border-slate-300 rounded-lg focus:outline-none focus:border-teal-600 transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={lookingUp || !queryText.trim()}
                className="h-11 px-4 text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-600 disabled:bg-slate-700 disabled:text-slate-300 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                {lookingUp ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>Find Tag</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => openScannerTab('camera')}
                className="h-11 px-4 text-xs sm:text-sm font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Camera className="w-4 h-4 text-teal-300" />
                <span>Scan QR</span>
              </button>
            </form>
          </div>

          {lookupError && (
            <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-3 flex items-center justify-between gap-3 text-xs text-amber-200">
              <span className="inline-flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {lookupError}
              </span>
              <button
                type="button"
                onClick={() => setLookupError('')}
                className="text-white hover:underline text-xs shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3-Way Scanner Modal: (1) Live QR Camera / Photo, (2) Token, (3) Tag Code */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="3-Way QR Safety Tag Scanner"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-950">
                  Scan or Lookup Any QR Safety Tag
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Zero login required — choose QR Camera, Public Token, or Printed Tag Code.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setModalOpen(false);
                }}
                aria-label="Close scanner"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-600 hover:text-slate-950 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 3-Way Segmented Tabs */}
            <div className="px-5 pt-4">
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    { id: 'camera', label: '1. QR Code', icon: Camera },
                    { id: 'token', label: '2. Token', icon: KeyRound },
                    { id: 'tag_code', label: '3. Tag Code', icon: Hash },
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setModalError('');
                      }}
                      className={`min-h-[44px] px-2 text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        activeTab === tab.id
                          ? 'bg-white text-slate-950 shadow-xs border border-slate-200'
                          : 'text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-5 space-y-4">
              {/* Way 1: Live Camera + QR Image Upload */}
              {activeTab === 'camera' && (
                <div className="space-y-4">
                  <div className="relative aspect-[4/3] w-full rounded-xl bg-slate-950 overflow-hidden flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
                    />
                    <canvas ref={canvasRef} className="hidden" />

                    {cameraActive && (
                      <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                        <div className="w-52 h-52 border-2 border-teal-400 rounded-2xl relative overflow-hidden">
                          <div className="absolute inset-x-0 top-0 h-0.5 bg-teal-400 animate-[scanline_2.2s_ease-in-out_infinite]" />
                        </div>
                      </div>
                    )}

                    {!cameraActive && !cameraError && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-200 text-sm">
                        <Loader2 className="w-6 h-6 animate-spin text-teal-300" />
                        <span>Starting camera scanner…</span>
                      </div>
                    )}

                    {cameraError && (
                      <div className="absolute inset-0 p-6 flex flex-col items-center justify-center text-center gap-2 text-slate-200 text-xs sm:text-sm">
                        <Camera className="w-7 h-7 text-slate-300" />
                        <p className="max-w-xs leading-relaxed">{cameraError}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-xs sm:text-sm text-slate-700">
                      Have a photo or screenshot of the sticker?
                    </span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleQrImageUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-xl transition-colors whitespace-nowrap"
                    >
                      <Upload className="w-4 h-4" />
                      Upload / Snap QR Image
                    </button>
                  </div>
                </div>
              )}

              {/* Way 2: Public Token */}
              {activeTab === 'token' && (
                <form onSubmit={handleModalSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-sm font-semibold text-slate-900">
                      Public Token (printed below the QR code)
                    </label>
                    <input
                      type="text"
                      required
                      value={modalInput}
                      onChange={(e) => setModalInput(e.target.value)}
                      placeholder="e.g., qrX9k2Lm8p"
                      className="w-full h-14 px-4 text-lg font-mono font-semibold text-slate-950 placeholder:text-slate-500 border-2 border-slate-300 rounded-xl focus:outline-none focus:border-teal-700"
                    />
                    <p className="text-xs text-slate-600">
                      Every sticker carries an unguessable 10-character non-sequential token.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={lookingUp}
                    className="w-full min-h-[48px] text-sm sm:text-base font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-xl inline-flex items-center justify-center gap-2"
                  >
                    {lookingUp ? 'Looking up token…' : 'Open Zero-Login Contact Page'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {/* Way 3: Printed Tag Code */}
              {activeTab === 'tag_code' && (
                <form onSubmit={handleModalSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-sm font-semibold text-slate-900">
                      Printed Tag Code (on the corner of the sticker)
                    </label>
                    <input
                      type="text"
                      required
                      value={modalInput}
                      onChange={(e) => setModalInput(e.target.value.toUpperCase())}
                      placeholder="e.g., QRS-V4821 or QRS-C7314"
                      className="w-full h-14 px-4 text-lg font-mono font-semibold uppercase text-slate-950 placeholder:text-slate-500 border-2 border-slate-300 rounded-xl focus:outline-none focus:border-teal-700"
                    />
                    <p className="text-xs text-slate-600">
                      Useful if windshield glare or a scratched sticker prevents camera scanning.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={lookingUp}
                    className="w-full min-h-[48px] text-sm sm:text-base font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-xl inline-flex items-center justify-center gap-2"
                  >
                    {lookingUp ? 'Looking up tag code…' : 'Locate Safety Tag'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {modalError && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{modalError}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
