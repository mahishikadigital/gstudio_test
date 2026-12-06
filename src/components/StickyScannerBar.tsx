import { useCallback, useEffect, useRef, useState } from 'react';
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
} from 'lucide-react';
import { resolveTagFromScannerInput } from '../lib/qrscanService';

type ScannerTab = 'camera' | 'token' | 'tag_code';

export function StickyScannerBar() {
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
          setModalError('Could not detect a clear QR code in that image. Try closer framing or enter the Tag Code.');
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

  return (
    <>
      {/* Sticky Universal 3-Way Finder Bar pinned cleanly at the top */}
      <div className="sticky top-16 z-30 bg-slate-950/95 backdrop-blur-md border-b border-slate-800 text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="hidden md:flex items-center gap-2 text-xs text-slate-300 shrink-0 pr-1">
            <QrCode className="w-4 h-4 text-teal-400 shrink-0" />
            <span className="font-semibold text-white whitespace-nowrap">Instant Tag Finder</span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-400 whitespace-nowrap">QR, Token, or Tag Code</span>
          </div>

          <form onSubmit={handleBarSubmit} className="flex-1 flex items-center gap-2 min-w-0">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={queryText}
                onChange={(e) => {
                  setQueryText(e.target.value);
                  if (lookupError) setLookupError('');
                }}
                placeholder="Type Tag Code (QRS-V4821), Token, or paste QR link…"
                aria-label="Enter QR link, public token, or tag code"
                className="w-full h-10 pl-9 pr-3 text-xs sm:text-sm font-mono bg-slate-900 text-white placeholder:text-slate-400 border border-slate-700 rounded-lg focus:outline-none focus:border-teal-400 transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={lookingUp || !queryText.trim()}
              className="h-10 px-3.5 text-xs font-semibold text-slate-950 bg-teal-400 hover:bg-teal-300 disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {lookingUp ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <>
                  <span>Find Tag</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('camera');
                setModalError('');
                setModalOpen(true);
              }}
              className="h-10 px-3.5 text-xs font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Camera className="w-3.5 h-3.5 text-teal-400" />
              <span>Scan QR</span>
            </button>
          </form>
        </div>

        {lookupError && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pb-2.5 flex items-center justify-between gap-3 text-xs text-amber-300">
            <span className="inline-flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {lookupError}
            </span>
            <button
              type="button"
              onClick={() => setLookupError('')}
              className="text-slate-400 hover:text-white text-[11px] underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* 3-Way Scanner Modal: (1) Live QR Camera / Photo, (2) Token, (3) Tag Code */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="3-Way QR Safety Tag Scanner"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Scan or Lookup Any QR Safety Tag
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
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
                className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 3-Way Segmented Tabs */}
            <div className="px-5 pt-4">
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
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
                      className={`h-9 px-2 text-xs font-semibold rounded-md inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        activeTab === tab.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 text-teal-700 shrink-0" />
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
                      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-300 text-xs">
                        <Loader2 className="w-6 h-6 animate-spin text-teal-400" />
                        <span>Starting camera scanner…</span>
                      </div>
                    )}

                    {cameraError && (
                      <div className="absolute inset-0 p-6 flex flex-col items-center justify-center text-center gap-2 text-slate-300 text-xs">
                        <Camera className="w-7 h-7 text-slate-500" />
                        <p className="max-w-xs leading-relaxed">{cameraError}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-slate-500">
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
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Upload / Snap QR Image
                    </button>
                  </div>
                </div>
              )}

              {/* Way 2: Public Token */}
              {activeTab === 'token' && (
                <form onSubmit={handleModalSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-900">
                      Public Token (printed below the QR code)
                    </label>
                    <input
                      type="text"
                      required
                      value={modalInput}
                      onChange={(e) => setModalInput(e.target.value)}
                      placeholder="e.g., qrX9k2Lm8p"
                      className="w-full h-11 px-3.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                    <p className="text-xs text-slate-500">
                      Every sticker carries an unguessable 10-character non-sequential token.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={lookingUp}
                    className="w-full h-11 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-xl inline-flex items-center justify-center gap-2"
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
                    <label className="block text-xs font-semibold text-slate-900">
                      Printed Tag Code (on the corner of the sticker)
                    </label>
                    <input
                      type="text"
                      required
                      value={modalInput}
                      onChange={(e) => setModalInput(e.target.value.toUpperCase())}
                      placeholder="e.g., QRS-V4821 or QRS-C7314"
                      className="w-full h-11 px-3.5 text-sm font-mono uppercase border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                    <p className="text-xs text-slate-500">
                      Useful if a windshield glare or scratched sticker prevents camera scanning.
                    </p>
                  </div>
                  <button
                    type="submit"
                    disabled={lookingUp}
                    className="w-full h-11 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-xl inline-flex items-center justify-center gap-2"
                  >
                    {lookingUp ? 'Looking up tag code…' : 'Locate Safety Tag'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              )}

              {modalError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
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
