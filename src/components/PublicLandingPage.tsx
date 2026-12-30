import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
} from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Menu,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { TAG_PACK_CATALOG } from '../lib/qrscanService';
import { StickyScannerBar } from './StickyScannerBar';
import {
  CommunityRolloutEstimator,
  LiveScanPhoneSimulator,
  PrivacyBeforeAfterSlider,
  TactileStickerPreviewer,
} from './LandingInteractiveLabs';

import heroWindshieldImg from '../assets/images/hero_windshield_qr_1796544824068.jpg';
import parkingAlertImg from '../assets/images/story_parking_alert_1796544819488.jpg';
import childBackpackImg from '../assets/images/story_child_backpack_1796544823635.jpg';
import societyRolloutImg from '../assets/images/story_society_rollout_1796544822525.jpg';

interface Props {
  isSignedIn?: boolean;
  dashboardPath?: string;
  showUxMeasurementsLink?: boolean;
  signingIn: boolean;
  authError: string;
  onLogin: () => void;
  onCreateAccount: () => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

const NAV_LINKS = [
  { href: '#privacy-lab', label: 'Privacy Lab' },
  { href: '#live-demo', label: 'Live Demo' },
  { href: '#stickers', label: 'Stickers' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#faq', label: 'FAQ' },
];

const TRUST_METRICS = [
  { value: '0', label: 'Phone numbers exposed', sub: 'Masked at database layer' },
  { value: '3', label: 'Ways to scan a tag', sub: 'QR, Token, or Tag Code' },
  { value: '60s', label: 'SMS escalation timer', sub: 'Automatic unread fallback' },
  { value: '112 / 1098', label: 'Child SOS helplines', sub: 'Always pinned on screen' },
];

const USE_CASES = [
  {
    title: 'Vehicles & everyday parking',
    caption: 'Blocked driveway, lights on, or tow alerts in 20 seconds',
    image: parkingAlertImg,
    alt: 'Person scanning a privacy QR sticker on a parked car windshield',
    detail:
      'Replace taped phone numbers on glass with a weatherproof tag. Neighbours notify you politely via verified WhatsApp or masked call while your mobile stays hidden.',
    meta: 'Optional last 4 plate digits · Quiet hours · Block repeat spam',
  },
  {
    title: 'Child & school bag safety',
    caption: 'Zero child identity displayed to strangers',
    image: childBackpackImg,
    alt: 'Student backpack fitted with a privacy-first QR safety tag',
    detail:
      'Database rules lock child tags to show only “Verified Child Safety Tag” and emergency SOS options. Up to 4 family guardians are alerted together.',
    meta: '112 & 1098 pinned · EN / हिन्दी · Bypasses quiet hours',
  },
  {
    title: 'Housing societies, schools & dealers',
    caption: 'Coordinated zero-PII rollout at community scale',
    image: societyRolloutImg,
    alt: 'Residential society entrance using coordinated QR safety tag rollout',
    detail:
      'Hand out numbered batches across towers, school grades, or car deliveries. Track active tags cleanly without storing parent or resident phone directories.',
    meta: 'Tenant-isolated console · Batch tracking · Print-ready codes',
  },
];

const STORIES = [
  {
    quote:
      'Someone alerted me in 20 seconds when a basement pipe leaked above my parked car. I moved it before any damage happened—and stopped taping my personal number to the glass.',
    name: 'Karthik Subramanian',
    role: 'Car Owner · Whitefield, Bengaluru',
    outcome: 'Replaced paper windshield card after 2 unwanted late-night spam calls.',
  },
  {
    quote:
      'We used to worry about writing our daughter’s name and phone numbers on her school bag. Her lanyard now carries only a QR tag—reaching both parents and her grandmother together while 112 and 1098 stay pinned.',
    name: 'Meera & Rohit Deshmukh',
    role: 'Parents of Grade 3 Student · Baner, Pune',
    outcome: '3 family guardians reached in parallel with zero child identity shown.',
  },
];

const FAQS = [
  {
    q: 'Does someone scanning my QR sticker need to download an app or log in?',
    a: 'No. Scanning opens a fast bilingual (English & हिन्दी) web page in any phone camera browser. To block prank messages, the finder completes a quick one-time 6-digit OTP before sending an alert or starting a masked call.',
  },
  {
    q: 'Will my personal phone number or my child’s name ever appear on screen?',
    a: 'Never. Vehicle tags display only a safe label (such as “Silver Sedan”) and optional last 4 digits of the plate. Child tags are locked at the database layer to show only “Verified Child Safety Tag” — zero name, photo, or school details.',
  },
  {
    q: 'What if the QR sticker is scratched or there is windshield glare?',
    a: 'Every sticker can be opened three ways from the deep forest scanner band above: live camera or photo upload, the 10-character Public Token, or the short printed Tag Code (like QRS-V4821).',
  },
  {
    q: 'What happens if I miss a WhatsApp alert while driving or sleeping?',
    a: 'If a vehicle alert goes unacknowledged for 60 seconds, QR Scan escalates automatically via SMS fallback. For Child SOS alerts, up to 4 verified guardians are notified at once, bypassing quiet hours.',
  },
  {
    q: 'What happens when my 1-year plan expires?',
    a: 'Every tag includes a 30-day safety grace period after expiry so emergency finders can still reach you while you renew from your Family Dashboard.',
  },
];

function WarmMediaFrame({
  src,
  alt,
  caption,
  aspectClass = 'aspect-[16/10]',
}: {
  src: string;
  alt: string;
  caption?: string;
  aspectClass?: string;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="group space-y-2.5">
      <div
        className={`${aspectClass} w-full rounded-2xl overflow-hidden bg-[#ede4d3] border border-[#e3d9c6] shadow-[0_14px_36px_-22px_rgba(13,74,70,0.35)]`}
      >
        {failed ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-[#0d4a46] bg-[#ede4d3]">
            <QrCode className="w-8 h-8" />
            {caption && <span className="text-xs font-medium text-center">{caption}</span>}
          </div>
        ) : (
          <img
            src={src}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.035]"
          />
        )}
      </div>
      {caption && <p className="text-xs font-medium text-[#526965] px-0.5">{caption}</p>}
    </div>
  );
}

export function PublicLandingPage({
  isSignedIn = false,
  dashboardPath = '/owner/family-tags',
  showUxMeasurementsLink = false,
  signingIn,
  authError,
  onLogin,
  onCreateAccount,
}: Props) {
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { scrollYProgress } = useScroll();
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 240,
    damping: 32,
    restDelta: 0.001,
  });

  const packs = Object.values(TAG_PACK_CATALOG);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#f7f3ec] text-[#102624] flex flex-col">
        {/* Sticky Warm Paper-White Header + Scroll Progress Bar */}
        <header className="sticky top-0 z-40 bg-[#fffdf9]/95 backdrop-blur-md border-b border-[#e3d9c6]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-6">
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                className="lg:hidden min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl border border-[#d8cbb5] text-[#102624] hover:bg-[#f7f3ec]"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
              <Link
                to="/"
                className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-[#0d4a46] whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-5 h-5 text-[#d97706]" />
                QR Scan
              </Link>
            </div>

            <nav
              aria-label="Primary navigation"
              className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#38504d]"
            >
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="hover:text-[#0d4a46] transition-colors whitespace-nowrap shrink-0"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {isSignedIn ? (
                <Link
                  to={dashboardPath}
                  className="min-h-[40px] px-4 py-2 text-xs sm:text-sm font-semibold text-[#fffdf9] bg-[#0d4a46] hover:bg-[#0a3a37] rounded-xl inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  Open Dashboard
                  <ArrowRight className="w-4 h-4 text-[#f59e0b]" />
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onLogin}
                    disabled={signingIn}
                    className="min-h-[40px] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#102624] bg-[#fffdf9] hover:bg-[#ede4d3] border border-[#d8cbb5] rounded-xl disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={onCreateAccount}
                    disabled={signingIn}
                    className="min-h-[40px] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold text-[#fffdf9] bg-[#0d4a46] hover:bg-[#0a3a37] rounded-xl disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <span className="hidden sm:inline">
                      {signingIn ? 'Signing In…' : 'Create Free Account'}
                    </span>
                    <span className="sm:hidden">{signingIn ? 'Wait…' : 'Sign Up'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Scroll-Linked Progress Line */}
          <motion.div
            style={{ scaleX: smoothProgress, transformOrigin: '0% 50%' }}
            aria-hidden="true"
            className="h-[2.5px] w-full bg-gradient-to-r from-[#0d4a46] via-[#117069] to-[#f59e0b]"
          />

          {/* Mobile Drawer */}
          <AnimatePresence>
            {mobileMenuOpen && (
              <motion.nav
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
                aria-label="Mobile navigation"
                className="lg:hidden border-t border-[#e3d9c6] bg-[#fffdf9] px-4 py-3 space-y-1"
              >
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-h-[44px] flex items-center justify-between text-sm font-medium text-[#102624] border-b border-[#f0e9db] last:border-b-0"
                  >
                    <span>{link.label}</span>
                    <ArrowRight className="w-4 h-4 text-[#5b716e]" />
                  </a>
                ))}
                <Link
                  to="/buy"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] flex items-center justify-between text-sm font-semibold text-[#0d4a46] pt-1"
                >
                  <span>Order Safety Tags</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </motion.nav>
            )}
          </AnimatePresence>
        </header>

        {/* Preserved Full 340px Deep Forest Teal 3-Way Scanner Hero */}
        <StickyScannerBar variant="hero" />

        {authError && (
          <div className="bg-red-50 border-b border-red-200">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 text-xs sm:text-sm font-medium text-red-800">
              {authError}
            </div>
          </div>
        )}

        <main className="flex-1">
          {/* Asymmetric Warm Story Hero */}
          <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 lg:py-20 space-y-12">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
                className="lg:col-span-6 space-y-6"
              >
                <p className="font-mono text-xs font-semibold text-[#92400e]">
                  Privacy-First Physical Safety Tags · Built for India
                </p>
                <h1
                  className="font-display text-[clamp(2.2rem,4.3vw,3.55rem)] font-bold text-[#102624] leading-[1.08] tracking-tight"
                  style={{ textWrap: 'balance' }}
                >
                  Be reachable when it matters. Keep your phone number private.
                </h1>
                <p className="text-base sm:text-lg text-[#38504d] leading-relaxed max-w-[52ch]">
                  One weatherproof QR tag protects your car windshield, scooter, or child’s school
                  bag—letting verified helpers reach your family via WhatsApp, SMS escalation, or
                  masked call without exposing personal details.
                </p>

                <div className="flex flex-wrap items-center gap-3.5 pt-1">
                  <motion.div whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}>
                    <Link
                      to="/buy"
                      className="min-h-[50px] px-7 py-3 text-sm font-bold text-[#fffdf9] bg-[#0d4a46] hover:bg-[#0a3a37] rounded-xl inline-flex items-center gap-2 transition-colors shadow-[0_10px_24px_-12px_rgba(13,74,70,0.6)]"
                    >
                      Order Your Safety Tag
                      <ArrowRight className="w-4 h-4 text-[#f59e0b]" />
                    </Link>
                  </motion.div>
                  <a
                    href="#live-demo"
                    className="min-h-[50px] px-5 py-3 text-sm font-semibold text-[#102624] bg-[#fffdf9] hover:bg-[#ede4d3] border border-[#d8cbb5] rounded-xl inline-flex items-center gap-2 transition-colors"
                  >
                    Try Interactive Demo
                  </a>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 22 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.1, ease: EASE_OUT }}
                className="lg:col-span-6 relative"
              >
                <WarmMediaFrame
                  src={heroWindshieldImg}
                  alt="Weatherproof QR Scan privacy sticker placed neatly on a car windshield"
                  aspectClass="aspect-[16/11]"
                />
                {/* Tactile Floating Outcome Callout */}
                <div className="mt-4 sm:mt-0 sm:absolute sm:-bottom-5 sm:-left-5 bg-[#fffdf9] border border-[#e3d9c6] rounded-2xl p-4 shadow-[0_16px_38px_-16px_rgba(16,38,36,0.3)] flex items-center gap-3.5 max-w-xs">
                  <div className="w-10 h-10 rounded-xl bg-[#fef3c7] text-[#92400e] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="text-xs leading-snug">
                    <div className="font-semibold text-[#102624]">Zero digits printed on glass</div>
                    <div className="text-[#38504d]">Digital QR ready immediately after checkout</div>
                  </div>
                </div>
              </motion.div>
            </div>

            {/* 4-Point Warm Trust Strip */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
              className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-4"
            >
              {TRUST_METRICS.map((m) => (
                <div
                  key={m.label}
                  className="p-5 rounded-2xl bg-[#fffdf9] border border-[#e3d9c6] space-y-1 hover:border-[#b7d6d1] transition-colors"
                >
                  <div className="font-mono text-2xl sm:text-3xl font-bold text-[#0d4a46] tabular-nums">
                    {m.value}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold text-[#102624]">{m.label}</div>
                  <div className="text-[11px] text-[#526965]">{m.sub}</div>
                </div>
              ))}
            </motion.div>
          </section>

          {/* Lab 1: Before & After Privacy Slider */}
          <section
            id="privacy-lab"
            className="bg-[#fffdf9] border-y border-[#e3d9c6] py-16 lg:py-24"
          >
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8"
            >
              <div className="max-w-2xl space-y-2.5">
                <p className="font-mono text-xs font-semibold text-[#92400e]">
                  Before &amp; After Comparison
                </p>
                <h2
                  className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-[#102624] tracking-tight leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  Slide away the exposed windshield phone card
                </h2>
                <p className="text-sm sm:text-base text-[#38504d] leading-relaxed">
                  See why taping your mobile number on glass invites spam and safety risks—and how
                  one QR tag keeps communication polite, fast, and masked.
                </p>
              </div>

              <PrivacyBeforeAfterSlider />
            </motion.div>
          </section>

          {/* Lab 2: Live Scan, OTP & Alert Flow Phone Simulator */}
          <section id="live-demo" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-24">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
            >
              <LiveScanPhoneSimulator />
            </motion.div>
          </section>

          {/* Lab 3: Tactile Sticker Previewer */}
          <section
            id="stickers"
            className="bg-[#ede4d3]/65 border-y border-[#e3d9c6] py-16 lg:py-24"
          >
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="max-w-6xl mx-auto px-4 sm:px-6"
            >
              <TactileStickerPreviewer />
            </motion.div>
          </section>

          {/* Use Case Gallery + Attributable Stories */}
          <section className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-24 space-y-14">
            <div className="max-w-2xl space-y-2.5">
              <p className="font-mono text-xs font-semibold text-[#92400e]">
                Everyday Protection
              </p>
              <h2
                className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-[#102624] tracking-tight leading-tight"
                style={{ textWrap: 'balance' }}
              >
                Built for city parking, school runs, and gated communities
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {USE_CASES.map((uc, idx) => (
                <motion.article
                  key={uc.title}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{ duration: 0.4, delay: idx * 0.08, ease: EASE_OUT }}
                  className="bg-[#fffdf9] border border-[#e3d9c6] rounded-2xl p-4 flex flex-col gap-4 hover:shadow-[0_14px_34px_-18px_rgba(13,74,70,0.28)] transition-shadow"
                >
                  <WarmMediaFrame
                    src={uc.image}
                    alt={uc.alt}
                    aspectClass="aspect-[4/3]"
                  />
                  <div className="space-y-2 px-1 pb-2 flex-1 flex flex-col">
                    <div className="font-mono text-[11px] font-semibold text-[#92400e]">
                      {uc.caption}
                    </div>
                    <h3 className="font-display text-lg font-bold text-[#102624]">{uc.title}</h3>
                    <p className="text-sm text-[#38504d] leading-relaxed flex-1">{uc.detail}</p>
                    <p className="text-[11px] font-mono text-[#0d4a46] pt-2 border-t border-[#f0e9db]">
                      {uc.meta}
                    </p>
                  </div>
                </motion.article>
              ))}
            </div>

            {/* Real-World Owner & Parent Stories */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              {STORIES.map((story) => (
                <blockquote
                  key={story.name}
                  className="rounded-2xl bg-[#fffdf9] border border-[#e3d9c6] p-6 sm:p-7 space-y-4"
                >
                  <p className="text-sm sm:text-base text-[#102624] leading-relaxed font-medium">
                    “{story.quote}”
                  </p>
                  <footer className="pt-3 border-t border-[#f0e9db] space-y-0.5">
                    <div className="text-sm font-bold text-[#102624]">{story.name}</div>
                    <div className="text-xs text-[#526965]">{story.role}</div>
                    <div className="text-xs font-medium text-[#0d4a46] pt-0.5">{story.outcome}</div>
                  </footer>
                </blockquote>
              ))}
            </div>
          </section>

          {/* Lab 4: School, RWA & Dealer Rollout Estimator */}
          <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16 lg:pb-24">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
            >
              <CommunityRolloutEstimator />
            </motion.div>
          </section>

          {/* Transparent Live Pricing Packs */}
          <section
            id="pricing"
            className="bg-[#fffdf9] border-t border-[#e3d9c6] py-16 lg:py-24"
          >
            <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="max-w-2xl space-y-2">
                  <p className="font-mono text-xs font-semibold text-[#92400e]">
                    Simple Annual Plans
                  </p>
                  <h2
                    className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-[#102624] tracking-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    Pay once via UPI. Digital QR ready right away.
                  </h2>
                  <p className="text-sm text-[#38504d]">
                    Every pack includes a weatherproof physical sticker shipped to your city plus
                    instant digital activation after checkout.
                  </p>
                </div>
                <Link
                  to="/buy"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0d4a46] hover:text-[#0a3a37] shrink-0"
                >
                  Open full checkout
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {packs.map((pack) => {
                  const isCombo = pack.id === 'family_combo';
                  return (
                    <motion.div
                      key={pack.id}
                      whileHover={{ y: -3 }}
                      transition={{ duration: 0.2, ease: EASE_OUT }}
                      className={`rounded-2xl p-6 sm:p-7 flex flex-col justify-between gap-6 border ${
                        isCombo
                          ? 'bg-[#0d4a46] text-[#fffdf9] border-[#0a3a37] shadow-[0_22px_48px_-22px_rgba(13,74,70,0.55)]'
                          : 'bg-[#f7f3ec] text-[#102624] border-[#e3d9c6]'
                      }`}
                    >
                      <div className="space-y-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1">
                            {isCombo && (
                              <div className="font-mono text-[11px] font-semibold text-[#fde68a]">
                                Most Chosen Family Pack
                              </div>
                            )}
                            <h3 className="font-display text-lg font-bold">{pack.name}</h3>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono text-2xl sm:text-3xl font-bold tabular-nums leading-none">
                              ₹{pack.priceInr}
                            </div>
                            <div
                              className={`text-[11px] mt-1 ${
                                isCombo ? 'text-[#cbe8e3]' : 'text-[#526965]'
                              }`}
                            >
                              per year
                            </div>
                          </div>
                        </div>

                        <p
                          className={`text-xs sm:text-sm leading-relaxed ${
                            isCombo ? 'text-[#d8efeb]' : 'text-[#38504d]'
                          }`}
                        >
                          {pack.summary}
                        </p>

                        <ul className="space-y-2.5 text-xs sm:text-sm pt-2">
                          {pack.highlights.map((h) => (
                            <li key={h} className="flex items-start gap-2.5">
                              <CheckCircle2
                                className={`w-4 h-4 shrink-0 mt-0.5 ${
                                  isCombo ? 'text-[#f59e0b]' : 'text-[#0d4a46]'
                                }`}
                              />
                              <span className={isCombo ? 'text-[#f2faf8]' : 'text-[#102624]'}>
                                {h}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <Link
                        to={`/buy?pack=${pack.id}`}
                        className={`w-full min-h-[48px] rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                          isCombo
                            ? 'bg-[#f59e0b] hover:bg-[#d97706] text-[#102624]'
                            : 'bg-[#0d4a46] hover:bg-[#0a3a37] text-[#fffdf9]'
                        }`}
                      >
                        Order {pack.name}
                        <ArrowRight className="w-4 h-4" />
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Animated FAQ Accordion */}
          <section id="faq" className="max-w-4xl mx-auto px-4 sm:px-6 py-16 lg:py-24 space-y-8">
            <div className="text-center space-y-2">
              <p className="font-mono text-xs font-semibold text-[#92400e]">Questions &amp; Answers</p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#102624]">
                Everything you need to know before sticking a tag
              </h2>
            </div>

            <div className="space-y-3">
              {FAQS.map((item, idx) => {
                const open = openFaqIdx === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-2xl bg-[#fffdf9] border border-[#e3d9c6] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(open ? null : idx)}
                      aria-expanded={open}
                      className="w-full min-h-[60px] px-5 sm:px-6 py-4 text-left flex items-center justify-between gap-4 text-sm sm:text-base font-semibold text-[#102624] hover:text-[#0d4a46] transition-colors"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 text-[#0d4a46] transition-transform duration-200 ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {open && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.18, ease: EASE_OUT }}
                          className="px-5 sm:px-6 pb-5 text-sm text-[#38504d] leading-relaxed"
                        >
                          {item.a}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </section>
        </main>

        {/* Quiet Warm Footer */}
        <footer className="border-t border-[#e3d9c6] bg-[#fffdf9]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-[#526965]">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-display text-sm font-bold text-[#0d4a46]">QR Scan</span>
              <span aria-hidden="true">·</span>
              <span>Privacy-First Physical Safety Tag Platform</span>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <a href="#privacy-lab" className="hover:text-[#0d4a46] font-medium">
                Privacy Lab
              </a>
              <a href="#live-demo" className="hover:text-[#0d4a46] font-medium">
                Live Demo
              </a>
              <a href="#stickers" className="hover:text-[#0d4a46] font-medium">
                Stickers
              </a>
              <Link to="/buy" className="hover:text-[#0a3a37] font-semibold text-[#0d4a46]">
                Buy QR Tag
              </Link>
              {isSignedIn ? (
                <Link to={dashboardPath} className="hover:text-[#0a3a37] font-semibold text-[#102624]">
                  Dashboard
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onLogin}
                    className="hover:text-[#0d4a46] font-semibold"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={onCreateAccount}
                    className="hover:text-[#0a3a37] font-semibold text-[#0d4a46]"
                  >
                    Create Free Account
                  </button>
                </>
              )}
              {showUxMeasurementsLink && (
                <Link
                  to="/admin/ux-measurements"
                  className="font-semibold text-[#92400e] hover:text-[#78350f]"
                >
                  UX Measurements
                </Link>
              )}
            </div>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}
