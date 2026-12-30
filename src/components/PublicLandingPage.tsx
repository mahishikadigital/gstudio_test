import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShieldCheck,
  Car,
  Baby,
  Building2,
  ArrowRight,
  LogIn,
  ShoppingBag,
  PhoneOff,
  MessageSquare,
  PhoneCall,
  Lock,
  BellRing,
  ChevronDown,
  QrCode,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Menu,
  X,
  UserPlus,
} from 'lucide-react';
import { TAG_PACK_CATALOG } from '../lib/qrscanService';
import { StickyScannerBar } from './StickyScannerBar';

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

const FAQS = [
  {
    q: 'Does a stranger scanning my QR sticker need to download an app or log in?',
    a: 'No. Scanning opens a fast bilingual (English & हिन्दी) web screen right inside any phone camera browser. To prevent prank messages, the finder verifies their mobile number once with a 6-digit OTP before sending an alert or masked call.',
  },
  {
    q: 'Will my personal phone number or my child’s name ever appear on screen?',
    a: 'Never. Vehicle tags only display a safe description (like “Silver Sedan”) and optional last 4 digits of the plate. Child tags are locked at the database layer to show only “Verified Child Safety Tag” — zero name, photo, or school details.',
  },
  {
    q: 'What if the QR sticker is scratched or there is windshield glare?',
    a: 'Every QR Scan sticker can be looked up three ways from the sticky top finder bar: live QR camera scan, the 10-character Public Token, or the short printed Tag Code (such as QRS-V4821).',
  },
  {
    q: 'What happens if I miss a WhatsApp alert while driving or in a meeting?',
    a: 'If a vehicle alert goes unacknowledged for 60 seconds, QR Scan automatically escalates via SMS fallback. For Child SOS alerts, up to 4 verified family guardians are notified simultaneously, bypassing quiet hours.',
  },
  {
    q: 'What happens when my 1-year plan expires?',
    a: 'Every tag includes a 30-day safety grace period after expiry so emergency finders can still reach you while you renew from your Family Dashboard.',
  },
];

const STORIES = [
  {
    quote:
      'Someone left a polite alert in 20 seconds when my basement parking bay had a water pipe leak above my car. I came down before any damage happened—without handing out my phone number to the entire apartment block.',
    name: 'Karthik Subramanian',
    role: 'Car Owner · Whitefield, Bengaluru',
    outcome: 'Replaced paper windshield phone card after 2 unwanted late-night spam calls.',
  },
  {
    quote:
      'We used to hesitate writing our daughter’s name and our mobile numbers on her school bag. Now her lanyard carries only a QR tag—any helper can reach both parents and her grandmother at once, while 112 and 1098 stay pinned.',
    name: 'Meera & Rohit Deshmukh',
    role: 'Parents of Grade 3 Student · Baner, Pune',
    outcome: 'Linked 3 verified guardians in under 2 minutes with zero child identity printed.',
  },
  {
    quote:
      'Residents refused to share personal numbers for our society parking register. QR Scan gave our RWA 400 non-sequential stickers and an anonymized flat-wise activation dashboard—zero resident phone numbers stored on our end.',
    name: 'Suresh Kulkarni',
    role: 'Estate Manager · Prestige Lakeside RWA',
    outcome: 'Reached 86% resident sticker activation within 18 days without a single privacy complaint.',
  },
];

function ResilientEditorialImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br from-slate-800 via-teal-950 to-slate-900 flex flex-col items-center justify-center p-6 text-center text-white ${className}`}
      >
        <QrCode className="w-10 h-10 text-teal-400 mb-3" />
        <span className="font-display text-sm font-semibold">{fallbackTitle}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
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
  const [demoScenario, setDemoScenario] = useState<'vehicle' | 'child'>('vehicle');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Sticky Top Menu Bar with Login + Create Free Account */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-100"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-2 font-display text-base sm:text-lg font-bold tracking-tight text-slate-950 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-5 h-5 text-teal-700" />
              QR Scan
            </Link>
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-700">
            <a
              href="#the-problem"
              className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              The Problem
            </a>
            <a
              href="#how-it-works"
              className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#use-cases"
              className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              Use Cases
            </a>
            <a
              href="#pricing"
              className="hover:text-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <Link
              to="/buy"
              className="text-teal-800 hover:text-teal-950 font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              Buy Tag
            </Link>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {isSignedIn ? (
              <Link
                to={dashboardPath}
                className="min-h-[40px] px-3.5 sm:px-4 inline-flex items-center justify-center text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Open Dashboard
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onLogin}
                  disabled={signingIn}
                  className="min-h-[40px] px-2.5 sm:px-4 text-xs sm:text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {signingIn ? 'Signing In…' : 'Login'}
                </button>
                <button
                  type="button"
                  onClick={onCreateAccount}
                  disabled={signingIn}
                  className="min-h-[40px] px-2.5 sm:px-4 text-xs sm:text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Create Free Account
                </button>
              </>
            )}
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            {[
              { href: '#the-problem', label: 'The Problem' },
              { href: '#how-it-works', label: 'How It Works' },
              { href: '#use-cases', label: 'Use Cases' },
              { href: '#pricing', label: 'Pricing' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="block min-h-[44px] px-3 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-100 rounded-lg"
              >
                {item.label}
              </a>
            ))}
            <Link
              to="/buy"
              onClick={() => setMobileMenuOpen(false)}
              className="block min-h-[44px] px-3 py-2.5 text-sm font-semibold text-teal-800 hover:bg-teal-50 rounded-lg"
            >
              Buy QR Safety Tag
            </Link>
          </div>
        )}
      </header>

      {/* Large 320–340px Search & 3-Way Scanner Stage directly below Menu Bar */}
      <StickyScannerBar variant="hero" />

      <main className="flex-1">
        {/* ================================================================= */}
        {/* SECTION 1: HERO STORY + MOTION GRAPHIC OVERLAY                    */}
        {/* ================================================================= */}
        <section className="relative overflow-hidden bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              {/* Left Copy Column */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: EASE_OUT }}
                className="lg:col-span-6 flex flex-col justify-between space-y-7"
              >
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-teal-800">
                    <span>Zero-PII Vehicle & Child Safety Tags</span>
                    <span aria-hidden="true" className="text-slate-400">
                      ·
                    </span>
                    <span className="text-slate-600 font-medium">
                      English & हिन्दी · Built for Urban India
                    </span>
                  </div>

                  <h1 className="font-display text-3xl sm:text-4xl lg:text-[42px] font-bold text-slate-950 leading-[1.15] tracking-tight">
                    Never leave your phone number on a windshield—or your child’s name on a backpack.
                  </h1>

                  <p className="text-base text-slate-700 leading-relaxed max-w-xl">
                    Every day, parked cars block driveways, headlights drain batteries, and children get separated in crowded places. QR Scan lets any helpful bystander reach you in seconds through OTP-verified WhatsApp, SMS fallback, and masked calls—while keeping your personal number and child identity completely invisible.
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    {isSignedIn ? (
                      <>
                        <Link
                          to="/buy"
                          className="min-h-[48px] inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-xl transition-colors whitespace-nowrap"
                        >
                          <ShoppingBag className="w-4 h-4" />
                          Order Your QR Safety Tag — ₹299
                        </Link>
                        <Link
                          to={dashboardPath}
                          className="min-h-[48px] inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl transition-colors whitespace-nowrap"
                        >
                          <ArrowRight className="w-4 h-4" />
                          Back to My Dashboard
                        </Link>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={onCreateAccount}
                          disabled={signingIn}
                          className="min-h-[48px] inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                        >
                          <UserPlus className="w-4 h-4" />
                          Create Free Account & Buy Tag
                        </button>
                        <button
                          type="button"
                          onClick={onLogin}
                          disabled={signingIn}
                          className="min-h-[48px] inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                        >
                          <LogIn className="w-4 h-4" />
                          {signingIn ? 'Opening Google…' : 'Login to My Account'}
                        </button>
                      </>
                    )}
                  </div>

                  {authError && (
                    <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                      {authError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 pt-1">
                    <span>No app required to scan</span>
                    <span aria-hidden="true">·</span>
                    <span>6-digit OTP blocks pranksters</span>
                    <span aria-hidden="true">·</span>
                    <span>Instant digital QR + physical sticker</span>
                  </div>
                </div>
              </motion.div>

              {/* Right Focal Visual: Bespoke Hero Photograph + Animated Live Scan Motion Graphic */}
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.65, delay: 0.08, ease: EASE_OUT }}
                className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-slate-200 min-h-[340px] lg:min-h-[430px]"
              >
                <ResilientEditorialImage
                  src={heroWindshieldImg}
                  alt="Helpful urban resident scanning a weatherproof QR Scan windshield tag on a silver sedan without needing the owner's phone number"
                  fallbackTitle="Weatherproof Windshield QR Safety Tag"
                  className="lg:h-full"
                />

                {/* Measured Dark Scrim for High-Contrast Animated Story Overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/20 to-transparent" />

                {/* Motion Graphic: Animated Live Masked Alert Relay Card */}
                <div className="absolute inset-x-4 bottom-4 sm:inset-x-5 sm:bottom-5">
                  <motion.div
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.25, ease: EASE_OUT }}
                    className="bg-slate-950/85 backdrop-blur-md border border-white/15 rounded-xl p-4 text-white space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-teal-300">
                      <span>QRSCANNED · QRS-V4821</span>
                      <span>ZERO DIGITS EXPOSED</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <motion.div
                        animate={{ opacity: [0.75, 1, 0.75] }}
                        transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
                        className="p-2 rounded-lg bg-white/10"
                      >
                        <div className="text-[10px] text-slate-300">1. Finder Scans</div>
                        <div className="font-semibold text-white mt-0.5 truncate">
                          No App / Login
                        </div>
                      </motion.div>
                      <motion.div
                        animate={{ opacity: [0.75, 1, 0.75] }}
                        transition={{
                          duration: 2.8,
                          delay: 0.9,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className="p-2 rounded-lg bg-white/10"
                      >
                        <div className="text-[10px] text-slate-300">2. Mobile OTP</div>
                        <div className="font-semibold text-teal-300 mt-0.5 truncate">
                          Verified Caller
                        </div>
                      </motion.div>
                      <motion.div
                        animate={{ opacity: [0.75, 1, 0.75] }}
                        transition={{
                          duration: 2.8,
                          delay: 1.8,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        className="p-2 rounded-lg bg-teal-500/20 border border-teal-400/30"
                      >
                        <div className="text-[10px] text-teal-200">3. Owner Alert</div>
                        <div className="font-semibold text-white mt-0.5 truncate">
                          WhatsApp + Call
                        </div>
                      </motion.div>
                    </div>
                  </motion.div>
                </div>
              </motion.div>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* SECTION 2: QUANTIFIED SAFETY GUARANTEES BAR                       */}
        {/* ================================================================= */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 -mt-6 relative z-10">
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200 shadow-xs">
            <div className="p-5">
              <div className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tabular-nums">
                0 digits
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Owner mobile digits revealed on any scan
              </div>
            </div>
            <div className="p-5">
              <div className="font-display text-2xl sm:text-3xl font-bold text-teal-800 tabular-nums">
                60 sec
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Auto SMS fallback if WhatsApp goes unread
              </div>
            </div>
            <div className="p-5">
              <div className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tabular-nums">
                4 guardians
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Simultaneous Child SOS alert fan-out
              </div>
            </div>
            <div className="p-5">
              <div className="font-display text-2xl sm:text-3xl font-bold text-slate-950 tabular-nums">
                3 ways
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Instant lookup via QR, Token, or Tag Code
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* SECTION 3: THE REAL-WORLD PROBLEM STATEMENT (BEFORE VS. AFTER)    */}
        {/* ================================================================= */}
        <section id="the-problem" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-24 space-y-10">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
            className="max-w-3xl space-y-3"
          >
            <div className="text-xs font-semibold text-teal-800">Why QR Scan Exists</div>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-slate-950 leading-tight">
              In an emergency, people need to reach you—without owning your private identity forever.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Today, families are stuck choosing between two bad options: expose personal phone numbers and child details in public, or stay completely unreachable when something goes wrong.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            {/* Documentary Photo */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.55, ease: EASE_OUT }}
              className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 min-h-[280px] relative"
            >
              <ResilientEditorialImage
                src={parkingAlertImg}
                alt="Parked SUV in an Indian apartment basement with headlights accidentally left glowing and a QR Scan sticker on the windshield"
                fallbackTitle="Apartment Basement Vehicle Alert"
                className="lg:h-full"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-4 right-4 text-white space-y-1">
                <div className="font-display text-sm font-bold">
                  9:15 PM · Basement Bay B-24
                </div>
                <p className="text-xs text-slate-200 leading-relaxed">
                  Headlights left on, double-parked car, or open window in monsoon rain—solved in 20 seconds without exposing your number.
                </p>
              </div>
            </motion.div>

            {/* Before vs After Problem Resolution Matrix */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.55, delay: 0.1, ease: EASE_OUT }}
              className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4"
            >
              {/* The Old Broken Way */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Without QR Scan</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    Risky exposure—or costly silence.
                  </h3>
                  <ul className="space-y-3 text-xs text-slate-600 leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <PhoneOff className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <span>
                        <strong>Dashboard phone cards</strong> get photographed by strangers, leading to spam calls and late-night harassment—especially for women drivers.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <span>
                        <strong>Printed child bag tags</strong> advertise a child’s full name, school, and parent number to anyone standing at a bus stop or park.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                      <span>
                        <strong>No contact tag at all</strong> leads to towed vehicles, dead batteries, scratched doors, and frantic guards searching paper registers.
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="pt-3 border-t border-slate-100 text-[11px] font-medium text-slate-500">
                  Unverified · Permanent PII Exposure
                </div>
              </div>

              {/* The QR Scan Way */}
              <div className="bg-slate-950 text-white border border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-teal-400">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>With QR Scan</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-white">
                    Instant reachability. Zero exposed PII.
                  </h3>
                  <ul className="space-y-3 text-xs text-slate-300 leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-white">Zero-login public scan:</strong> Any camera scans the tag, verifies via 6-digit mobile OTP, and alerts you in seconds.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-white">Masked relay & quiet hours:</strong> WhatsApp alerts + 60-second SMS fallback + masked bridge calling keep both sides private.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-white">One-tap anti-abuse block:</strong> Block any OTP-verified number permanently from your dashboard if someone misuses a scan.
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="pt-3 border-t border-slate-800 text-[11px] font-mono text-teal-300">
                  OTP Authenticated · Privacy-First Architecture
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* SECTION 4: INTERACTIVE MOTION DEMO — HOW IT WORKS IN 3 STEPS      */}
        {/* ================================================================= */}
        <section id="how-it-works" className="bg-white border-y border-slate-200 py-16 lg:py-24">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-12">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-2xl space-y-2.5">
                <div className="text-xs font-semibold text-teal-800">How It Works</div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
                  From scan to safe resolution in under 30 seconds.
                </h2>
              </div>

              {/* Interactive Scenario Toggle */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => setDemoScenario('vehicle')}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    demoScenario === 'vehicle'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Car className="w-3.5 h-3.5 text-teal-700" />
                  Vehicle Alert Flow
                </button>
                <button
                  type="button"
                  onClick={() => setDemoScenario('child')}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    demoScenario === 'child'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Baby className="w-3.5 h-3.5 text-teal-700" />
                  Child SOS Flow
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              {/* Left 7 Cols: Numbered Editorial Steps */}
              <div className="lg:col-span-7 space-y-4">
                {[
                  {
                    num: '01.',
                    title: 'Scan QR, Type Token, or Enter Tag Code',
                    desc: 'No app installation or account required. A bystander scans your weatherproof sticker—or types the printed Tag Code (like QRS-V4821) into the sticky top bar.',
                  },
                  {
                    num: '02.',
                    title: '6-Digit Mobile OTP Authenticates the Request',
                    desc: 'Before any alert reaches you, the finder verifies their 10-digit mobile number via OTP. Pranksters are deterred automatically, and you can block abusive numbers with one tap.',
                  },
                  {
                    num: '03.',
                    title:
                      demoScenario === 'vehicle'
                        ? 'Instant WhatsApp Alert, 60s SMS Fallback & Masked Call'
                        : 'Simultaneous 4-Guardian SOS Fan-Out + Pinned 112 / 1098',
                    desc:
                      demoScenario === 'vehicle'
                        ? 'You receive an instant alert with one-tap privacy-safe replies (“Coming in 5 mins”) that appear live on the finder’s screen—without sharing your real number.'
                        : 'All verified family guardians are alerted together, bypassing quiet hours. The first parent to tap “I’ve Got This” updates everyone else and reassures the finder live.',
                  },
                ].map((step, idx) => (
                  <motion.div
                    key={step.num}
                    initial={{ opacity: 0, x: -12 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, margin: '-40px' }}
                    transition={{ duration: 0.45, delay: idx * 0.08, ease: EASE_OUT }}
                    className="p-5 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-1.5"
                  >
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono text-sm font-bold text-teal-700">{step.num}</span>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {step.title}
                      </h3>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed pl-8">
                      {step.desc}
                    </p>
                  </motion.div>
                ))}
              </div>

              {/* Right 5 Cols: Animated Interactive Phone Simulation Preview */}
              <div className="lg:col-span-5 flex justify-center">
                <div className="w-full max-w-sm bg-slate-950 rounded-3xl p-4 border border-slate-800 shadow-xl text-white">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pb-3 border-b border-slate-800">
                    <span>LIVE FINDER VIEW</span>
                    <span>EN / हिन्दी</span>
                  </div>

                  <AnimatePresence mode="wait">
                    {demoScenario === 'vehicle' ? (
                      <motion.div
                        key="vehicle-demo"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.22, ease: EASE_OUT }}
                        className="py-4 space-y-3.5"
                      >
                        <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 space-y-1">
                          <div className="text-[11px] font-mono text-teal-400">QRS-V4821 · ACTIVE</div>
                          <div className="font-display text-base font-bold">
                            Silver Sedan · *4821
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Owner name & full number stay hidden
                          </div>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div className="p-3 rounded-xl bg-teal-500/15 border border-teal-400/30 flex items-center gap-2.5">
                            <MessageSquare className="w-4 h-4 text-teal-300 shrink-0" />
                            <div>
                              <div className="font-semibold text-white">Quick Parking Alert Sent</div>
                              <div className="text-[11px] text-teal-200">
                                “Headlights left on” · OTP Verified
                              </div>
                            </div>
                          </div>
                          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center gap-2.5">
                            <PhoneCall className="w-4 h-4 text-slate-300 shrink-0" />
                            <div>
                              <div className="font-semibold text-white">Masked Bridge Available</div>
                              <div className="text-[11px] text-slate-400 font-mono">
                                +91 80471 00219 (Temporary Relay)
                              </div>
                            </div>
                          </div>
                          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-[11px]">
                            <strong className="text-emerald-100 block">Owner replied live:</strong>
                            “Coming down in 2 minutes, thank you!”
                          </div>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="child-demo"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.22, ease: EASE_OUT }}
                        className="py-4 space-y-3.5"
                      >
                        <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-500/30 space-y-1">
                          <div className="text-[11px] font-mono text-red-300">
                            QRS-C7314 · ZERO-PII LOCK
                          </div>
                          <div className="font-display text-base font-bold">
                            Verified Child Safety Tag
                          </div>
                          <div className="text-[11px] text-red-200/80">
                            No child name, photo, or school shown
                          </div>
                        </div>

                        <div className="space-y-2 text-xs">
                          <div className="p-3 rounded-xl bg-red-600/25 border border-red-400/40 flex items-center gap-2.5">
                            <BellRing className="w-4 h-4 text-red-300 shrink-0" />
                            <div>
                              <div className="font-semibold text-white">
                                SOS Dispatched to 3 Guardians
                              </div>
                              <div className="text-[11px] text-red-200">
                                Quiet hours bypassed · OTP Verified Finder
                              </div>
                            </div>
                          </div>
                          <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-[11px]">
                            <strong className="text-emerald-100 block">
                              Claimed by Mother (Primary Guardian):
                            </strong>
                            “On my way to the main gate now — thank you for staying with them.”
                          </div>
                          <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                            <div className="p-2 rounded-lg bg-slate-900 border border-slate-700 text-center text-white">
                              112 · Emergency
                            </div>
                            <div className="p-2 rounded-lg bg-slate-900 border border-slate-700 text-center text-white">
                              1098 · Childline
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* SECTION 5: ASYMMETRIC BENTO SHOWCASE (CHILD, PRIVACY & B2B RWA)   */}
        {/* ================================================================= */}
        <section id="use-cases" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-24 space-y-10">
          <div className="max-w-2xl space-y-2.5">
            <div className="text-xs font-semibold text-teal-800">One Family Account · Every Scenario</div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
              Engineered for urban vehicles, school backpacks, and entire communities.
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Marquee 8-Col Bento Card: Zero-PII Child Safety */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.5, ease: EASE_OUT }}
              className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12"
            >
              <div className="md:col-span-6 min-h-[240px]">
                <ResilientEditorialImage
                  src={childBackpackImg}
                  alt="School backpack with a matte-teal QR Scan waterproof child safety tag clipped cleanly to the strap with no personal name printed"
                  fallbackTitle="Zero-PII Child Backpack Safety Tag"
                />
              </div>
              <div className="md:col-span-6 p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                    <Baby className="w-4 h-4" />
                    <span>Zero-PII Child & Elder Tags</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900">
                    Protect kids on buses and outings without printing their name.
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Strangers never see your child’s name, photo, or school. When Lost Mode is switched on from your phone, only a safe note (such as a food allergy or spoken languages) appears—while one tap alerts up to 4 verified guardians together.
                  </p>
                </div>
                <Link
                  to="/buy?pack=child_single"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-teal-950"
                >
                  Order Child Safety Tag (₹349/yr)
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </motion.div>

            {/* Asymmetric 4-Col Card: Custom Inline SVG Privacy Architecture */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.5, delay: 0.08, ease: EASE_OUT }}
              className="lg:col-span-4 bg-slate-950 text-white border border-slate-800 rounded-2xl p-6 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-teal-400">
                  <Lock className="w-4 h-4" />
                  <span>Database-Level Privacy Lock</span>
                </div>
                <h3 className="font-display text-lg font-bold text-white">
                  Private phone vault. Non-sequential tokens.
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Public scans read only an isolated zero-PII document. Owner mobile numbers, full license plates, and activation PINs live behind strict owner-only rules—impossible to scrape or enumerate.
                </p>
              </div>

              {/* Clean Architectural Flow Diagram SVG */}
              <div className="p-3.5 rounded-xl bg-slate-900 border border-slate-800 font-mono text-[11px] space-y-2">
                <div className="flex items-center justify-between text-slate-300">
                  <span>Public Scan</span>
                  <span className="text-teal-400">Safe Title Only</span>
                </div>
                <div className="h-px bg-slate-800" />
                <div className="flex items-center justify-between text-slate-300">
                  <span>Finder Auth</span>
                  <span className="text-teal-400">6-Digit Mobile OTP</span>
                </div>
                <div className="h-px bg-slate-800" />
                <div className="flex items-center justify-between text-slate-300">
                  <span>Owner Vault</span>
                  <span className="text-emerald-400">Hidden & Masked</span>
                </div>
              </div>
            </motion.div>

            {/* Full-Width Split 12-Col Card: Housing Societies (RWAs) & Schools */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.5, delay: 0.12, ease: EASE_OUT }}
              className="lg:col-span-12 bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12"
            >
              <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                    <Building2 className="w-4 h-4" />
                    <span>B2B Housing Societies (RWAs) & Schools</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold text-slate-900">
                    Roll out 500+ community stickers without collecting a single resident phone number.
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Estate managers and school transport leads receive print-ready cryptographic QR batches with 6-digit scratch activation PINs. Track flat-wise and bus-route activation progress in an anonymized B2B console—enforcing a strict privacy wall between resident alerts and committee admins.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={onLogin}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Login to B2B Partner Portal
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs text-slate-600">
                    Includes CSV alias export & activation nudges
                  </span>
                </div>
              </div>

              <div className="lg:col-span-6 min-h-[260px]">
                <ResilientEditorialImage
                  src={societyRolloutImg}
                  alt="Modern gated Indian residential apartment community entrance with neatly parked family cars and electric scooters"
                  fallbackTitle="Gated Residential Community Rollout"
                />
              </div>
            </motion.div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* SECTION 6: ATTRIBUTABLE COMMUNITY PROOF                           */}
        {/* ================================================================= */}
        <section className="bg-white border-y border-slate-200 py-16 lg:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-semibold text-teal-800">Real Urban Stories</div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
                Built around real parking, parenting, and RWA moments.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {STORIES.map((story) => (
                <div
                  key={story.name}
                  className="bg-slate-50 border border-slate-200 rounded-2xl p-6 flex flex-col justify-between space-y-5"
                >
                  <p className="text-sm text-slate-700 leading-relaxed">“{story.quote}”</p>
                  <div className="pt-4 border-t border-slate-200 space-y-1">
                    <div className="font-display text-sm font-bold text-slate-900">
                      {story.name}
                    </div>
                    <div className="text-xs text-slate-500">{story.role}</div>
                    <div className="text-[11px] font-medium text-teal-800 pt-1">
                      {story.outcome}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* SECTION 7: TRANSPARENT PRICING & DIRECT UPI CHECKOUT              */}
        {/* ================================================================= */}
        <section id="pricing" className="max-w-6xl mx-auto px-4 sm:px-6 py-16 lg:py-24 space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-semibold text-teal-800">Simple Annual Safety Plans</div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
                Pay once via UPI. Activate your QR tag in 2 minutes.
              </h2>
              <p className="text-sm text-slate-600">
                Every pack includes a weatherproof physical sticker shipped to your city plus instant digital QR access right after checkout.
              </p>
            </div>
            <Link
              to="/buy"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 hover:text-teal-950"
            >
              Open Full Checkout
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {Object.values(TAG_PACK_CATALOG).map((pack) => {
              const isCombo = pack.id === 'family_combo';
              return (
                <div
                  key={pack.id}
                  className={`rounded-2xl p-6 flex flex-col justify-between space-y-6 border ${
                    isCombo
                      ? 'bg-slate-950 text-white border-slate-800'
                      : 'bg-white text-slate-900 border-slate-200'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-base font-bold">{pack.name}</h3>
                      <div className="text-right">
                        <span className="font-display text-2xl font-bold tabular-nums">
                          ₹{pack.priceInr}
                        </span>
                        <span
                          className={`text-xs block ${
                            isCombo ? 'text-slate-300' : 'text-slate-600'
                          }`}
                        >
                          per year
                        </span>
                      </div>
                    </div>
                    <p
                      className={`text-xs ${isCombo ? 'text-teal-300 font-medium' : 'text-slate-600'}`}
                    >
                      {pack.summary}
                    </p>
                    <ul
                      className={`space-y-2 text-xs pt-2 ${
                        isCombo ? 'text-slate-200' : 'text-slate-700'
                      }`}
                    >
                      {pack.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2">
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              isCombo ? 'text-teal-300' : 'text-teal-700'
                            }`}
                          />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    to={`/buy?pack=${pack.id}`}
                    className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 text-sm font-semibold rounded-xl transition-colors ${
                      isCombo
                        ? 'bg-teal-400 hover:bg-teal-300 text-slate-950'
                        : 'bg-teal-700 hover:bg-teal-800 text-white'
                    }`}
                  >
                    Order {pack.name}
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              );
            })}
          </div>
        </section>

        {/* ================================================================= */}
        {/* SECTION 8: FREQUENTLY ASKED QUESTIONS                             */}
        {/* ================================================================= */}
        <section className="bg-white border-t border-slate-200 py-16">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="space-y-2">
              <div className="text-xs font-semibold text-teal-800">Common Questions</div>
              <h2 className="font-display text-2xl font-bold text-slate-950">
                Everything you need to know before ordering
              </h2>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden bg-white">
              {FAQS.map((item, idx) => {
                const open = openFaqIdx === idx;
                return (
                  <div key={item.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(open ? null : idx)}
                      aria-expanded={open}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 transition-colors"
                    >
                      <span className="font-display text-sm font-semibold text-slate-900">
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                          open ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {open && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.18 }}
                          className="px-5 pb-4 text-xs sm:text-sm text-slate-600 leading-relaxed"
                        >
                          {item.a}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-slate-50 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-slate-900">QR Scan</span>
            <span aria-hidden="true">·</span>
            <span>Privacy-First Physical Safety Tag Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#the-problem" className="hover:text-slate-950 font-medium">
              The Problem
            </a>
            <a href="#how-it-works" className="hover:text-slate-950 font-medium">
              How It Works
            </a>
            <Link to="/buy" className="hover:text-teal-950 font-semibold text-teal-800">
              Buy QR Tag
            </Link>
            <button type="button" onClick={onLogin} className="hover:text-slate-950 font-semibold">
              Login
            </button>
            <button
              type="button"
              onClick={onCreateAccount}
              className="hover:text-teal-950 font-semibold text-teal-800"
            >
              Create Free Account
            </button>
            {showUxMeasurementsLink && (
              <Link
                to="/admin/ux-measurements"
                className="hover:text-teal-950 font-semibold text-teal-800"
              >
                UX Measurements
              </Link>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
