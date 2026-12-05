import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  ShieldCheck,
  LayoutDashboard,
  Building2,
  SlidersHorizontal,
  Smartphone,
  Radio,
  LogOut,
  LogIn,
  Menu,
  X,
  CheckCircle2,
  KeyRound,
  Car,
  Baby,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { auth, db, googleAuthProvider, handleFirestoreError, OperationType } from './lib/firebase';
import {
  ensureUserProfile,
  fetchAbuseReports,
  fetchAlertSessions,
  fetchAllAdminTags,
  fetchBlockRules,
  fetchOrganisations,
  fetchOrgRoster,
  fetchOwnerGuardians,
  fetchOwnerTags,
  fetchPublicTagByToken,
  fetchSimulatedComms,
  fetchTagBatches,
  getOrCreateFinderFingerprint,
  isSuperAdminEmail,
  seedStarterWorkspaceIfEmpty,
  setCustomFinderFingerprint,
} from './lib/qrscanService';
import type {
  AbuseReport,
  AlertSession,
  BlockRule,
  Guardian,
  LocalSimEvent,
  Organisation,
  OrgRosterEntry,
  PrivateTag,
  PublicTag,
  SimulatedComm,
  TagBatch,
  UserProfile,
  WorkspaceSurface,
} from './types/qrscan';
import { MobileFinderView } from './components/MobileFinderView';
import { OwnerDashboard } from './components/OwnerDashboard';
import { B2bConsole } from './components/B2bConsole';
import { AdminConsole } from './components/AdminConsole';
import { CommsSimulatorDrawer } from './components/CommsSimulatorDrawer';
import { TagStatusText } from './components/StatusText';

function getInitialScanTokenFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const tok = params.get('scan');
    if (tok && /^[a-zA-Z0-9_\-]{6,40}$/.test(tok)) return tok;
    const match = window.location.pathname.match(/^\/t\/([a-zA-Z0-9_\-]{6,40})$/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [urlScanToken, setUrlScanToken] = useState<string | null>(() => getInitialScanTokenFromUrl());
  const [publicScanTag, setPublicScanTag] = useState<PublicTag | null>(null);
  const [publicScanLoading, setPublicScanLoading] = useState(false);

  // Auth & profile state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  // Workspace navigation state
  const [surface, setSurface] = useState<WorkspaceSurface>('owner');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);

  // Firestore data collections
  const [ownerPublicTags, setOwnerPublicTags] = useState<PublicTag[]>([]);
  const [ownerPrivateMap, setOwnerPrivateMap] = useState<Record<string, PrivateTag>>({});
  const [allPublicTags, setAllPublicTags] = useState<PublicTag[]>([]);
  const [allPrivateMap, setAllPrivateMap] = useState<Record<string, PrivateTag>>({});
  const [guardians, setGuardians] = useState<Guardian[]>([]);
  const [alerts, setAlerts] = useState<AlertSession[]>([]);
  const [persistedComms, setPersistedComms] = useState<SimulatedComm[]>([]);
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [batches, setBatches] = useState<TagBatch[]>([]);
  const [orgRoster, setOrgRoster] = useState<OrgRosterEntry[]>([]);
  const [abuseReports, setAbuseReports] = useState<AbuseReport[]>([]);
  const [blockRules, setBlockRules] = useState<BlockRule[]>([]);

  // Mobile Finder Studio & Interactive Simulator state
  const [finderSelectedToken, setFinderSelectedToken] = useState<string>('');
  const [manualLookupInput, setManualLookupInput] = useState('');
  const [manualLookupError, setManualLookupError] = useState('');
  const [simDrawerOpen, setSimDrawerOpen] = useState(false);
  const [localSimEvents, setLocalSimEvents] = useState<LocalSimEvent[]>([]);
  const [finderFingerprint, setFinderFingerprint] = useState<string>(() =>
    getOrCreateFinderFingerprint(),
  );
  const [copiedOtp, setCopiedOtp] = useState('');

  // Subtle toast notification
  const [toast, setToast] = useState<string>('');

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3800);
    return () => window.clearTimeout(t);
  }, [toast]);

  const isAdmin = useMemo(() => isSuperAdminEmail(user?.email), [user?.email]);

  // Direct zero-login scan page loader
  useEffect(() => {
    if (!urlScanToken) return;
    let active = true;
    setPublicScanLoading(true);
    fetchPublicTagByToken(urlScanToken)
      .then((found) => {
        if (active) setPublicScanTag(found);
      })
      .finally(() => {
        if (active) setPublicScanLoading(false);
      });
    return () => {
      active = false;
    };
  }, [urlScanToken]);

  // Auth subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
      }
    });
    return unsub;
  }, []);

  // Load workspace datasets once authenticated
  const refreshWorkspace = useCallback(async () => {
    if (!user) return;
    setDataLoading(true);
    try {
      const userProf = await ensureUserProfile(user);
      setProfile(userProf);
      await seedStarterWorkspaceIfEmpty(user);

      const adminMode = isSuperAdminEmail(user.email);
      const [
        ownerTagRes,
        gList,
        alertList,
        commList,
        orgList,
        repList,
        blockList,
      ] = await Promise.all([
        fetchOwnerTags(user.uid),
        fetchOwnerGuardians(user.uid),
        fetchAlertSessions(user.uid, adminMode),
        fetchSimulatedComms(user.uid, adminMode),
        fetchOrganisations(user.uid, adminMode),
        fetchAbuseReports(user.uid, adminMode),
        fetchBlockRules(user.uid, adminMode),
      ]);

      setOwnerPublicTags(ownerTagRes.publicTags);
      setOwnerPrivateMap(ownerTagRes.privateMap);
      setGuardians(gList);
      setAlerts(alertList);
      setPersistedComms(commList);
      setOrganisations(orgList);
      setAbuseReports(repList);
      setBlockRules(blockList);

      if (adminMode) {
        const [allTagRes, batchList, rosterList] = await Promise.all([
          fetchAllAdminTags(),
          fetchTagBatches('', true),
          fetchOrgRoster('', true),
        ]);
        setAllPublicTags(allTagRes.publicTags);
        setAllPrivateMap(allTagRes.privateMap);
        setBatches(batchList);
        setOrgRoster(rosterList);
        if (!finderSelectedToken && allTagRes.publicTags[0]) {
          setFinderSelectedToken(allTagRes.publicTags[0].publicToken);
        }
      } else {
        setAllPublicTags(ownerTagRes.publicTags);
        setAllPrivateMap(ownerTagRes.privateMap);
        if (orgList[0]) {
          const [batchList, rosterList] = await Promise.all([
            fetchTagBatches(orgList[0].orgId, false),
            fetchOrgRoster(orgList[0].orgId, false),
          ]);
          setBatches(batchList);
          setOrgRoster(rosterList);
        }
        if (!finderSelectedToken && ownerTagRes.publicTags[0]) {
          setFinderSelectedToken(ownerTagRes.publicTags[0].publicToken);
        }
      }
    } finally {
      setDataLoading(false);
    }
  }, [user, finderSelectedToken]);

  useEffect(() => {
    if (authReady && user) {
      refreshWorkspace();
    }
  }, [authReady, user, refreshWorkspace]);

  // Live Firestore listener for Owner's alertSessions so Finder -> Owner updates instantly
  useEffect(() => {
    if (!authReady || !user) return;
    const q = isAdmin
      ? query(collection(db, 'alertSessions'), limit(50))
      : query(collection(db, 'alertSessions'), where('ownerId', '==', user.uid), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as AlertSession)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setAlerts(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'alertSessions');
      },
    );
    return unsub;
  }, [authReady, user, isAdmin]);

  // Live listener for persisted simulatedComms
  useEffect(() => {
    if (!authReady || !user) return;
    const q = isAdmin
      ? query(collection(db, 'simulatedComms'), limit(40))
      : query(collection(db, 'simulatedComms'), where('ownerId', '==', user.uid), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as SimulatedComm)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setPersistedComms(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'simulatedComms');
      },
    );
    return unsub;
  }, [authReady, user, isAdmin]);

  const handleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Sign-in is blocked on "${host}" because this domain is not allowlisted in Firebase yet. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains, then retry.`,
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.',
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in popup was closed before completing login.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Network error while contacting Google Sign-In. Check your connection and try again.');
      } else {
        setAuthError('Unable to complete Google Sign-In right now. Please try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setOwnerPublicTags([]);
    setAllPublicTags([]);
    setAlerts([]);
    setSurface('owner');
  };

  const handleEmitSimEvent = useCallback((ev: LocalSimEvent) => {
    setLocalSimEvents((prev) => [ev, ...prev].slice(0, 30));
  }, []);

  const handleChangeFingerprint = (fp: string) => {
    const clean = setCustomFinderFingerprint(fp);
    setFinderFingerprint(clean);
  };

  const handlePreviewTagInFinder = (tag: PublicTag) => {
    setFinderSelectedToken(tag.publicToken);
    setSurface('finder');
    setMobileNavOpen(false);
  };

  const activeFinderTag = useMemo(() => {
    if (!finderSelectedToken) return allPublicTags[0] || ownerPublicTags[0] || null;
    return (
      allPublicTags.find((t) => t.publicToken === finderSelectedToken) ||
      ownerPublicTags.find((t) => t.publicToken === finderSelectedToken) ||
      publicScanTag
    );
  }, [finderSelectedToken, allPublicTags, ownerPublicTags, publicScanTag]);

  const handleManualTokenScan = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualLookupError('');
    const raw = manualLookupInput.trim();
    if (!raw) return;
    const found = await fetchPublicTagByToken(raw);
    if (!found) {
      setManualLookupError('No tag found for that public token.');
      return;
    }
    setPublicScanTag(found);
    setUrlScanToken(found.publicToken);
  };

  // ===========================================================================
  // STANDALONE ZERO-LOGIN PUBLIC SCAN MODE (/?scan=<token>)
  // ===========================================================================
  if (urlScanToken) {
    return (
      <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-between py-6 px-4">
        <div className="w-full max-w-md space-y-4">
          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                setUrlScanToken(null);
                window.history.replaceState({}, '', '/');
              }}
              className="text-slate-600 hover:text-slate-900 font-medium"
            >
              ← Open Desktop Dashboard
            </button>
            <button
              type="button"
              onClick={() => setSimDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 font-medium text-teal-800 hover:text-teal-900"
            >
              <Radio className="w-3.5 h-3.5" />
              Comms Simulator ({localSimEvents.length})
            </button>
          </div>

          <MobileFinderView
            tag={publicScanTag}
            loading={publicScanLoading}
            uid={user?.uid ?? null}
            finderFingerprint={finderFingerprint}
            onEmitSimEvent={handleEmitSimEvent}
            onOpenSimDrawer={() => setSimDrawerOpen(true)}
            onRequireSignIn={handleSignIn}
            onVerifiedFingerprintChange={handleChangeFingerprint}
            onTagActivated={async (tok) => {
              const updated = await fetchPublicTagByToken(tok);
              setPublicScanTag(updated);
              await refreshWorkspace();
            }}
            prefillOtp={copiedOtp}
          />
        </div>

        <footer className="text-[11px] text-slate-500 pt-6 text-center">
          QR Scan · Zero-login privacy-protected tag lookup
        </footer>

        <CommsSimulatorDrawer
          open={simDrawerOpen}
          onClose={() => setSimDrawerOpen(false)}
          localEvents={localSimEvents}
          persistedComms={persistedComms}
          finderFingerprint={finderFingerprint}
          onChangeFingerprint={handleChangeFingerprint}
          onCopyOtp={(otp) => {
            setCopiedOtp(otp);
            notify(`Filled OTP ${otp}`);
          }}
        />
      </div>
    );
  }

  // ===========================================================================
  // SIGNED-OUT ENTRY LANDING (3-Zone Top Bar + Direct Token Scan + Google Auth)
  // ===========================================================================
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500">Loading QR Scan…</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {/* Strict 3-Zone Top Bar Contract */}
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
            <a
              href="/"
              className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              QR Scan
            </a>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <a href="#how-it-works" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                How It Works
              </a>
              <a href="#child-safety" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Child Privacy
              </a>
              <a href="#b2b-rollout" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Societies & Schools
              </a>
              <a href="#scan-token" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
                Scan a Tag
              </a>
            </nav>

            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {signingIn ? 'Signing In…' : 'Sign In'}
              </button>
            </div>
          </div>
        </header>

        {/* Main Hero & Direct Scan Split */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 lg:py-16 space-y-14">
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-medium text-teal-800">
                  India’s Privacy-First Physical Safety Tag Platform
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 leading-[1.15] max-w-2xl">
                  Reach vehicle owners and parents instantly, without ever exposing a phone number.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-xl">
                  One Family Account for urban cars, two-wheelers, and school-age children—paired with a zero-app bilingual mobile finder experience and an anonymized B2B console for housing societies and schools.
                </p>
              </div>

              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={signingIn}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <LogIn className="w-4 h-4" />
                    {signingIn ? 'Opening Google Sign-In…' : 'Open Desktop Dashboard with Google'}
                  </button>
                </div>
                {authError && (
                  <p className="text-xs text-red-700">{authError}</p>
                )}
                <p className="text-xs text-slate-500">
                  Includes live Owner Dashboard, B2B RWA/School Console, Super Admin QR Batch Generator, and interactive Mobile Finder & Comms Simulator.
                </p>
              </div>
            </div>

            {/* Right Direct Public Tag Lookup Card */}
            <div
              id="scan-token"
              className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-6"
            >
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                  <Smartphone className="w-4 h-4" />
                  Zero-Login Finder Lookup
                </div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Found a QR Scan sticker?
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Finders never need an app or account. Enter a printed QR public token below to open its privacy-protected English / हिन्दी contact page directly.
                </p>
              </div>

              <form onSubmit={handleManualTokenScan} className="space-y-3">
                <input
                  type="text"
                  value={manualLookupInput}
                  onChange={(e) => setManualLookupInput(e.target.value)}
                  placeholder="Enter public tag token (e.g., qrX9k2Lm8p)"
                  className="w-full h-11 px-3.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
                {manualLookupError && (
                  <p className="text-xs text-red-700">{manualLookupError}</p>
                )}
                <button
                  type="submit"
                  className="w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Open Zero-Login Finder Screen
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="pt-4 border-t border-slate-100 space-y-2 text-xs text-slate-500">
                <div className="flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>Zero login to scan — mobile OTP verifies every contact request as authentic.</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span>Child tags never reveal name, photo, or school; vehicle numbers stay masked.</span>
                </div>
              </div>
            </div>
          </section>

          {/* 3-Column Feature Proof Strip */}
          <section
            id="how-it-works"
            className="grid grid-cols-1 md:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y md:divide-y-0 md:divide-x divide-slate-200"
          >
            <div className="p-6 space-y-2">
              <div className="flex items-center gap-2 text-sm font-display font-semibold text-slate-900">
                <Car className="w-4 h-4 text-teal-700" />
                Urban Vehicle Safety
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Open public QR scan with zero login. Finders verify via 6-digit mobile OTP to send authentic WhatsApp alerts (with 60s SMS fallback) or connect masked calls.
              </p>
            </div>
            <div id="child-safety" className="p-6 space-y-2">
              <div className="flex items-center gap-2 text-sm font-display font-semibold text-slate-900">
                <Baby className="w-4 h-4 text-teal-700" />
                Zero-PII Child Tags
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Zero child identity exposed on scan. OTP-verified finders alert up to 4 guardians simultaneously, bypassing quiet hours, with 112 / 1098 helplines always pinned.
              </p>
            </div>
            <div id="b2b-rollout" className="p-6 space-y-2">
              <div className="flex items-center gap-2 text-sm font-display font-semibold text-slate-900">
                <Building2 className="w-4 h-4 text-teal-700" />
                RWA & School Rollouts
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Non-sequential cryptographic QR batches with scratch activation PINs and anonymized flat/bus-route activation dashboards—zero resident phone numbers leaked.
              </p>
            </div>
          </section>
        </main>

        <footer className="border-t border-slate-200 bg-white py-5">
          <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>QR Scan · Physical Safety Tag Platform</span>
            <span>English & हिन्दी · Privacy-First Architecture</span>
          </div>
        </footer>
      </div>
    );
  }

  // ===========================================================================
  // AUTHENTICATED 1440px DESKTOP DASHBOARD SHELL + MOBILE FINDER STUDIO
  // ===========================================================================
  const openAlertsCount = alerts.filter(
    (a) => a.status === 'whatsapp_sent' || a.status === 'sms_fallback_sent' || a.status === 'sos_dispatched',
  ).length;
  const openAbuseCount = abuseReports.filter(
    (r) => r.status === 'open' || r.status === 'investigating',
  ).length;

  const navItems: { id: WorkspaceSurface; label: string; desc: string; icon: typeof LayoutDashboard; badge?: number }[] = [
    {
      id: 'owner',
      label: 'Owner Dashboard',
      desc: 'Family tags, guardians & alerts',
      icon: LayoutDashboard,
      badge: openAlertsCount || undefined,
    },
    {
      id: 'finder',
      label: 'Mobile Finder Studio',
      desc: 'Test EN / हिन्दी live scans',
      icon: Smartphone,
    },
    {
      id: 'b2b',
      label: 'B2B Society & School',
      desc: 'Anonymized rollout roster',
      icon: Building2,
    },
    {
      id: 'admin',
      label: 'Super Admin & Ops',
      desc: 'QR batches & abuse queue',
      icon: SlidersHorizontal,
      badge: isAdmin && openAbuseCount > 0 ? openAbuseCount : undefined,
    },
  ];

  const currentBreadcrumb =
    surface === 'owner'
      ? 'Owner Dashboard'
      : surface === 'finder'
        ? 'Mobile Finder Studio'
        : surface === 'b2b'
          ? 'B2B Society & School Console'
          : 'Super Admin & Operations';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Left Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" />
          <span className="font-display text-base font-bold text-slate-900 whitespace-nowrap">
            QR Scan
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = surface === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSurface(item.id)}
                className={`w-full px-3 py-2.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? 'bg-teal-50 text-teal-950 font-semibold'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs leading-tight truncate">{item.label}</div>
                    <div className="text-[11px] font-normal text-slate-500 truncate mt-0.5">
                      {item.desc}
                    </div>
                  </div>
                </div>
                {item.badge !== undefined && (
                  <span className="font-mono text-[11px] font-semibold text-red-700 tabular-nums shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {profile?.displayName || user.displayName || 'Family Account'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
            <div className="text-[11px] font-mono text-teal-700 mt-0.5">
              {isAdmin ? 'Super Admin + Owner' : 'Family Owner'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-slate-900/40">
          <div className="w-72 bg-white h-full flex flex-col border-r border-slate-200">
            <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-700" />
                <span className="font-display text-base font-bold text-slate-900">QR Scan</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-2 text-slate-500"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setSurface(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 rounded-lg text-left flex items-center gap-2.5 text-sm ${
                      surface === item.id
                        ? 'bg-teal-50 text-teal-950 font-semibold'
                        : 'text-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0 text-teal-700" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
              >
                Sign Out
              </button>
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Breadcrumb Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-700"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline">QR Scan</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {currentBreadcrumb}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setSimDrawerOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Radio className="w-3.5 h-3.5 text-teal-700" />
              Comms Simulator
              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                ({localSimEvents.length + persistedComms.length})
              </span>
            </button>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {dataLoading && ownerPublicTags.length === 0 && allPublicTags.length === 0 ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-24 bg-white border border-slate-200 rounded-xl" />
              <div className="h-72 bg-white border border-slate-200 rounded-xl" />
            </div>
          ) : (
            <>
              {surface === 'owner' && (
                <OwnerDashboard
                  uid={user.uid}
                  userPhone={profile?.phone || '+91 98450 22190'}
                  publicTags={ownerPublicTags}
                  privateMap={ownerPrivateMap}
                  guardians={guardians}
                  alerts={alerts}
                  blockRules={blockRules.filter((b) => b.ownerId === user.uid)}
                  onRefresh={refreshWorkspace}
                  onPreviewTagInFinder={handlePreviewTagInFinder}
                  onNotify={notify}
                />
              )}

              {surface === 'b2b' && (
                <B2bConsole
                  organisations={organisations}
                  roster={orgRoster}
                  onRefresh={refreshWorkspace}
                  onPreviewTagInFinder={handlePreviewTagInFinder}
                  onNotify={notify}
                />
              )}

              {surface === 'admin' && (
                <AdminConsole
                  adminUid={user.uid}
                  isAdmin={isAdmin}
                  organisations={organisations}
                  batches={batches}
                  allPublicTags={allPublicTags}
                  allPrivateMap={allPrivateMap}
                  abuseReports={abuseReports}
                  blockRules={blockRules}
                  onRefresh={refreshWorkspace}
                  onPreviewTagInFinder={handlePreviewTagInFinder}
                  onNotify={notify}
                />
              )}

              {/* MOBILE FINDER STUDIO (Full 12-Col Split Desktop QA Workspace) */}
              {surface === 'finder' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left 7 Cols: Tag Selector, Activation PIN Hints & Zero-PII Payload Inspector */}
                  <div className="lg:col-span-7 space-y-5">
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-5 py-4 border-b border-slate-200">
                        <h2 className="font-display text-sm font-semibold text-slate-900">
                          Select Tag to Simulate Mobile Camera Scan
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Test Vehicle Quick Messages, OTP Masked Calls, Child SOS, Lost Mode, Grace Period, or Unactivated Sticker Activation live.
                        </p>
                      </div>
                      <div className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
                        {(allPublicTags.length > 0 ? allPublicTags : ownerPublicTags).map((t) => {
                          const priv = allPrivateMap[t.publicToken] || ownerPrivateMap[t.publicToken];
                          const isSelected = activeFinderTag?.publicToken === t.publicToken;
                          return (
                            <button
                              key={t.publicToken}
                              type="button"
                              onClick={() => setFinderSelectedToken(t.publicToken)}
                              className={`w-full px-5 py-3 text-left flex items-center justify-between gap-3 transition-colors ${
                                isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 truncate">
                                  {priv?.privateLabel || t.displayTitle}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 font-mono mt-0.5">
                                  <span>{t.tagCode}</span>
                                  <span aria-hidden="true">·</span>
                                  <span>{t.publicToken}</span>
                                  {t.status === 'unactivated' && priv?.activationPin && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-teal-800 font-semibold">
                                        PIN: {priv.activationPin}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>
                              <TagStatusText status={t.status} />
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Zero-PII Network Payload Proof */}
                    {activeFinderTag && (
                      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                            <KeyRound className="w-4 h-4 text-teal-700" />
                            Public Scan Payload Verification (Zero PII)
                          </div>
                          <span className="font-mono text-[11px] text-slate-500">
                            Device: {finderFingerprint}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          This is the exact Firestore document returned to an unauthenticated phone camera scanning{' '}
                          <span className="font-mono text-slate-900">
                            /?scan={activeFinderTag.publicToken}
                          </span>
                          . Notice owner phone numbers, full registration plates, and child names/photos are absent at the database layer.
                        </p>
                        <pre className="p-3.5 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
                          {JSON.stringify(
                            {
                              publicToken: activeFinderTag.publicToken,
                              tagCode: activeFinderTag.tagCode,
                              category: activeFinderTag.category,
                              status: activeFinderTag.status,
                              displayTitle: activeFinderTag.displayTitle,
                              vehiclePlateLast4: activeFinderTag.vehiclePlateLast4 || '(hidden)',
                              lostModeNote:
                                activeFinderTag.status === 'lost_mode'
                                  ? activeFinderTag.lostModeNote
                                  : '(hidden unless Lost Mode)',
                              quietHoursActive: activeFinderTag.quietHoursActive,
                            },
                            null,
                            2,
                          )}
                        </pre>
                      </div>
                    )}
                  </div>

                  {/* Right 5 Cols: Live 390px Mobile Finder Viewport */}
                  <div className="lg:col-span-5 flex flex-col items-center">
                    <div className="w-full max-w-[390px] space-y-2">
                      <div className="flex items-center justify-between text-xs text-slate-500 px-1">
                        <span>Live Mobile Finder Preview (390px)</span>
                        <span className="font-mono text-[11px]">Zero-Login View</span>
                      </div>
                      <MobileFinderView
                        tag={activeFinderTag}
                        uid={user.uid}
                        finderFingerprint={finderFingerprint}
                        onEmitSimEvent={handleEmitSimEvent}
                        onOpenSimDrawer={() => setSimDrawerOpen(true)}
                        onRequireSignIn={handleSignIn}
                        onVerifiedFingerprintChange={handleChangeFingerprint}
                        onTagActivated={async (tok) => {
                          await refreshWorkspace();
                          setFinderSelectedToken(tok);
                          notify('Tag activated! Now live in your Owner Dashboard.');
                        }}
                        prefillOtp={copiedOtp}
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Interactive Communications Simulator Drawer */}
      <CommsSimulatorDrawer
        open={simDrawerOpen}
        onClose={() => setSimDrawerOpen(false)}
        localEvents={localSimEvents}
        persistedComms={persistedComms}
        finderFingerprint={finderFingerprint}
        onChangeFingerprint={handleChangeFingerprint}
        onCopyOtp={(otp) => {
          setCopiedOtp(otp);
          notify(`Copied & filled OTP ${otp}`);
        }}
      />

      {/* Crisp Completion Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 text-xs font-medium">
          <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
