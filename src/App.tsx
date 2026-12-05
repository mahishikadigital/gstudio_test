import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  ShieldCheck,
  Building2,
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
  Tags,
  Bell,
  Users,
  Ban,
  ShoppingBag,
  QrCode,
  LayoutGrid,
  ClipboardList,
  Layers,
  ShieldAlert,
  Search,
  Receipt,
  ArrowLeft,
} from 'lucide-react';
import { auth, db, googleAuthProvider, handleFirestoreError, OperationType } from './lib/firebase';
import {
  ensureUserProfile,
  fetchAbuseReports,
  fetchAlertSessions,
  fetchAllAdminTags,
  fetchBlockRules,
  fetchOrders,
  fetchOrganisations,
  fetchOrgRoster,
  fetchOwnerGuardians,
  fetchOwnerTags,
  fetchPublicTagByToken,
  fetchSimulatedComms,
  fetchTagBatches,
  getOrCreateFinderFingerprint,
  isSuperAdminEmail,
  purchasePaidTagPack,
  seedStarterWorkspaceIfEmpty,
  setCustomFinderFingerprint,
  TAG_PACK_CATALOG,
} from './lib/qrscanService';
import type {
  AbuseReport,
  AlertSession,
  BlockRule,
  Guardian,
  LocalSimEvent,
  Organisation,
  OrgRosterEntry,
  PendingPublicPurchase,
  PrivateTag,
  PublicTag,
  SimulatedComm,
  TagBatch,
  TagOrder,
  UserProfile,
} from './types/qrscan';
import { MobileFinderView } from './components/MobileFinderView';
import { OwnerDashboard } from './components/OwnerDashboard';
import { B2bConsole } from './components/B2bConsole';
import { AdminConsole } from './components/AdminConsole';
import { BuyTagCheckout } from './components/BuyTagCheckout';
import { CommsSimulatorDrawer } from './components/CommsSimulatorDrawer';
import { TagStatusText } from './components/StatusText';

const PENDING_PURCHASE_STORAGE_KEY = 'qrscan_pending_public_purchase_v1';

interface BreadcrumbMeta {
  group: string;
  page: string;
}

function getBreadcrumbMeta(pathname: string): BreadcrumbMeta {
  const map: Record<string, BreadcrumbMeta> = {
    '/owner/family-tags': { group: 'Owner Dashboard', page: 'Family Tags' },
    '/owner/alert-history': { group: 'Owner Dashboard', page: 'Alert History' },
    '/owner/guardians': { group: 'Owner Dashboard', page: 'Guardians' },
    '/owner/blocked-devices': { group: 'Owner Dashboard', page: 'Blocked Devices' },
    '/owner/buy-tag': { group: 'Owner Dashboard', page: 'Buy New Tag' },
    '/owner/activate': { group: 'Owner Dashboard', page: 'Activate Tag' },
    '/b2b/overview': { group: 'B2B Societies & Schools', page: 'Partner Overview' },
    '/b2b/roster': { group: 'B2B Societies & Schools', page: 'Rollout Roster' },
    '/b2b/batches': { group: 'B2B Societies & Schools', page: 'Assigned Batches' },
    '/admin/batches': { group: 'Super Admin', page: 'QR Batch Generator' },
    '/admin/organisations': { group: 'Super Admin', page: 'B2B Partners' },
    '/admin/abuse-queue': { group: 'Super Admin', page: 'Abuse Moderation' },
    '/admin/tag-lookup': { group: 'Super Admin', page: 'Support Tag Lookup' },
    '/admin/orders': { group: 'Super Admin', page: 'Orders & Payments' },
    '/finder-studio': { group: 'Tools', page: 'Mobile Finder Studio' },
  };
  return map[pathname] || { group: 'Owner Dashboard', page: 'Family Tags' };
}

function PublicScanRoute({
  uid,
  finderFingerprint,
  localSimEvents,
  persistedComms,
  simDrawerOpen,
  setSimDrawerOpen,
  onEmitSimEvent,
  onRequireSignIn,
  onChangeFingerprint,
  onRefreshWorkspace,
  copiedOtp,
  onCopyOtp,
}: {
  uid: string | null;
  finderFingerprint: string;
  localSimEvents: LocalSimEvent[];
  persistedComms: SimulatedComm[];
  simDrawerOpen: boolean;
  setSimDrawerOpen: (v: boolean) => void;
  onEmitSimEvent: (ev: LocalSimEvent) => void;
  onRequireSignIn: () => void;
  onChangeFingerprint: (fp: string) => void;
  onRefreshWorkspace: () => Promise<void>;
  copiedOtp: string;
  onCopyOtp: (otp: string) => void;
}) {
  const { publicToken } = useParams<{ publicToken: string }>();
  const navigate = useNavigate();
  const [tag, setTag] = useState<PublicTag | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!publicToken) {
      setTag(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetchPublicTagByToken(publicToken)
      .then((found) => {
        if (active) setTag(found);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [publicToken]);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col items-center justify-between py-6 px-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={() => navigate(uid ? '/owner/family-tags' : '/')}
            className="text-slate-600 hover:text-slate-900 font-medium"
          >
            ← {uid ? 'Open Dashboard' : 'QR Scan Home'}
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
          tag={tag}
          loading={loading}
          uid={uid}
          finderFingerprint={finderFingerprint}
          onEmitSimEvent={onEmitSimEvent}
          onOpenSimDrawer={() => setSimDrawerOpen(true)}
          onRequireSignIn={onRequireSignIn}
          onVerifiedFingerprintChange={onChangeFingerprint}
          onTagActivated={async (tok) => {
            const updated = await fetchPublicTagByToken(tok);
            setTag(updated);
            await onRefreshWorkspace();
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
        onChangeFingerprint={onChangeFingerprint}
        onCopyOtp={onCopyOtp}
      />
    </div>
  );
}

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();

  // Auth & profile state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState('');

  // Workspace UI state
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
  const [orders, setOrders] = useState<TagOrder[]>([]);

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
  const [toast, setToast] = useState<string>('');
  const fulfillingPendingRef = useRef(false);

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Redirect legacy /?scan=<token> URLs cleanly to /t/<token>
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const legacyScan = params.get('scan');
    if (legacyScan && /^[a-zA-Z0-9_\-]{6,40}$/.test(legacyScan)) {
      navigate(`/t/${encodeURIComponent(legacyScan)}`, { replace: true });
    }
  }, [location.search, navigate]);

  const isAdmin = useMemo(() => isSuperAdminEmail(user?.email), [user?.email]);

  // Auth subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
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
        orderList,
      ] = await Promise.all([
        fetchOwnerTags(user.uid),
        fetchOwnerGuardians(user.uid),
        fetchAlertSessions(user.uid, adminMode),
        fetchSimulatedComms(user.uid, adminMode),
        fetchOrganisations(user.uid, adminMode),
        fetchAbuseReports(user.uid, adminMode),
        fetchBlockRules(user.uid, adminMode),
        fetchOrders(user.uid, adminMode),
      ]);

      setOwnerPublicTags(ownerTagRes.publicTags);
      setOwnerPrivateMap(ownerTagRes.privateMap);
      setGuardians(gList);
      setAlerts(alertList);
      setPersistedComms(commList);
      setOrganisations(orgList);
      setAbuseReports(repList);
      setBlockRules(blockList);
      setOrders(orderList);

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

  // Complete any pending public purchase immediately after Google Sign-In
  useEffect(() => {
    if (!authReady || !user || fulfillingPendingRef.current) return;
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(PENDING_PURCHASE_STORAGE_KEY);
    } catch {
      raw = null;
    }
    if (!raw) return;

    fulfillingPendingRef.current = true;
    (async () => {
      try {
        const pending = JSON.parse(raw) as PendingPublicPurchase;
        await ensureUserProfile(user);
        const res = await purchasePaidTagPack({
          uid: user.uid,
          buyerName: pending.buyerName,
          buyerPhoneRaw: pending.buyerPhone,
          deliveryCity: pending.deliveryCity,
          packType: pending.packType,
          paymentMethod: pending.paymentMethod,
          paymentRef: pending.paymentRef,
        });
        sessionStorage.removeItem(PENDING_PURCHASE_STORAGE_KEY);
        await refreshWorkspace();
        const first = res.issuedTags[0];
        notify(
          `Order ${res.orderId} confirmed! Complete activation for ${first?.tagCode || 'your QR tag'}.`,
        );
        if (first) {
          navigate(
            `/owner/activate?token=${encodeURIComponent(first.publicToken)}&pin=${encodeURIComponent(first.activationPin)}`,
            { replace: true },
          );
        } else {
          navigate('/owner/activate', { replace: true });
        }
      } catch {
        notify('Signed in, but could not finalize your pending order automatically. Please retry checkout.');
        sessionStorage.removeItem(PENDING_PURCHASE_STORAGE_KEY);
      } finally {
        fulfillingPendingRef.current = false;
      }
    })();
  }, [authReady, user, refreshWorkspace, navigate, notify]);

  // Live Firestore listener for alertSessions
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

  const handleSignInWithPendingPurchase = async (pending: PendingPublicPurchase) => {
    try {
      sessionStorage.setItem(PENDING_PURCHASE_STORAGE_KEY, JSON.stringify(pending));
    } catch {
      // ignore storage quota errors
    }
    await handleSignIn();
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setOwnerPublicTags([]);
    setAllPublicTags([]);
    setAlerts([]);
    setOrders([]);
    navigate('/', { replace: true });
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
    setMobileNavOpen(false);
    navigate('/finder-studio');
  };

  const activeFinderTag = useMemo(() => {
    if (!finderSelectedToken) return allPublicTags[0] || ownerPublicTags[0] || null;
    return (
      allPublicTags.find((t) => t.publicToken === finderSelectedToken) ||
      ownerPublicTags.find((t) => t.publicToken === finderSelectedToken) ||
      null
    );
  }, [finderSelectedToken, allPublicTags, ownerPublicTags]);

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
    navigate(`/t/${encodeURIComponent(found.publicToken)}`);
  };

  // ===========================================================================
  // PUBLIC ZERO-LOGIN SCAN ROUTE (/t/:publicToken) — ALWAYS ACCESSIBLE
  // ===========================================================================
  if (location.pathname.startsWith('/t/')) {
    return (
      <Routes>
        <Route
          path="/t/:publicToken"
          element={
            <PublicScanRoute
              uid={user?.uid ?? null}
              finderFingerprint={finderFingerprint}
              localSimEvents={localSimEvents}
              persistedComms={persistedComms}
              simDrawerOpen={simDrawerOpen}
              setSimDrawerOpen={setSimDrawerOpen}
              onEmitSimEvent={handleEmitSimEvent}
              onRequireSignIn={handleSignIn}
              onChangeFingerprint={handleChangeFingerprint}
              onRefreshWorkspace={refreshWorkspace}
              copiedOtp={copiedOtp}
              onCopyOtp={(otp) => {
                setCopiedOtp(otp);
                notify(`Filled OTP ${otp}`);
              }}
            />
          }
        />
      </Routes>
    );
  }

  // ===========================================================================
  // PUBLIC STOREFRONT ROUTE (/buy) — ACCESSIBLE SIGNED OUT OR SIGNED IN
  // ===========================================================================
  if (location.pathname === '/buy') {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
            <Link
              to={user ? '/owner/family-tags' : '/'}
              className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-5 h-5 text-teal-700" />
              QR Scan
            </Link>
            <div className="flex items-center gap-4">
              <Link
                to={user ? '/owner/family-tags' : '/'}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {user ? 'Back to Dashboard' : 'Back to Home'}
              </Link>
              {!user && (
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={signingIn}
                  className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  {signingIn ? 'Signing In…' : 'Sign In'}
                </button>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 space-y-6">
          {authError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
              {authError}
            </div>
          )}
          <BuyTagCheckout
            uid={user?.uid ?? null}
            defaultName={profile?.displayName || user?.displayName || ''}
            defaultPhone={profile?.phone || '+91 98450 22190'}
            mode="public"
            onRequireSignInWithPending={handleSignInWithPendingPurchase}
            onOrderCompleted={async (issued, orderId) => {
              await refreshWorkspace();
              notify(`Order ${orderId} paid — ${issued.length} QR tag ready to activate.`);
            }}
            onActivateIssuedTag={(tok, pin) => {
              navigate(
                `/owner/activate?token=${encodeURIComponent(tok)}&pin=${encodeURIComponent(pin)}`,
              );
            }}
          />
        </main>

        <footer className="border-t border-slate-200 bg-white py-5">
          <div className="max-w-6xl mx-auto px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>QR Scan · Physical Safety Tag Platform</span>
            <span>Instant digital QR + physical waterproof sticker included</span>
          </div>
        </footer>
      </div>
    );
  }

  // ===========================================================================
  // AUTH LOADING & SIGNED-OUT PUBLIC HOMEPAGE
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
            <Link
              to="/"
              className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-5 h-5 text-teal-700" />
              QR Scan
            </Link>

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
              <Link to="/buy" className="text-teal-800 hover:text-teal-950 font-semibold transition-colors whitespace-nowrap shrink-0">
                Buy QR Tag
              </Link>
            </nav>

            <div className="flex items-center gap-2.5 shrink-0">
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
                  <Link
                    to="/buy"
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Buy Your QR Safety Tag (From ₹299)
                  </Link>
                  <button
                    type="button"
                    onClick={handleSignIn}
                    disabled={signingIn}
                    className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <LogIn className="w-4 h-4" />
                    {signingIn ? 'Opening Google Sign-In…' : 'Owner & Admin Sign In'}
                  </button>
                </div>
                {authError && <p className="text-xs text-red-700">{authError}</p>}
                <p className="text-xs text-slate-500">
                  Pay online to receive your QR tag & 6-digit activation PIN immediately, or sign in to manage existing family tags, B2B societies, and admin batches.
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

          {/* Public Tag Packs Strip -> Routes to /buy */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Order a QR Safety Tag Online
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Complete checkout in 60 seconds and activate your QR sticker immediately.
                </p>
              </div>
              <Link
                to="/buy"
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-800 hover:text-teal-950"
              >
                Go to Checkout
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(Object.values(TAG_PACK_CATALOG)).map((pack) => (
                <div
                  key={pack.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-sm font-bold text-slate-900">{pack.name}</h3>
                      <span className="font-display text-lg font-bold text-slate-900 tabular-nums">
                        ₹{pack.priceInr}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">{pack.summary}</p>
                    <ul className="space-y-1 text-xs text-slate-600 pt-1">
                      {pack.highlights.map((h) => (
                        <li key={h}>· {h}</li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    to="/buy"
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors"
                  >
                    Order {pack.name}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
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
  // AUTHENTICATED DESKTOP SHELL WITH HIERARCHICAL URL SIDEBAR
  // ===========================================================================
  const openAlertsCount = alerts.filter(
    (a) => a.status === 'whatsapp_sent' || a.status === 'sms_fallback_sent' || a.status === 'sos_dispatched',
  ).length;
  const unactivatedOwnedCount = ownerPublicTags.filter((t) => t.status === 'unactivated').length;
  const openAbuseCount = abuseReports.filter(
    (r) => r.status === 'open' || r.status === 'investigating',
  ).length;

  const navGroups: {
    heading: string;
    items: {
      to: string;
      label: string;
      icon: typeof Tags;
      count?: number;
      alertCount?: boolean;
    }[];
  }[] = [
    {
      heading: 'Owner Dashboard',
      items: [
        { to: '/owner/family-tags', label: 'Family Tags', icon: Tags },
        {
          to: '/owner/alert-history',
          label: 'Alert History',
          icon: Bell,
          count: openAlertsCount || undefined,
          alertCount: true,
        },
        { to: '/owner/guardians', label: 'Guardians', icon: Users },
        { to: '/owner/blocked-devices', label: 'Blocked Devices', icon: Ban },
        { to: '/owner/buy-tag', label: 'Buy New Tag', icon: ShoppingBag },
        {
          to: '/owner/activate',
          label: 'Activate Tag',
          icon: QrCode,
          count: unactivatedOwnedCount || undefined,
        },
      ],
    },
    {
      heading: 'B2B Societies & Schools',
      items: [
        { to: '/b2b/overview', label: 'Partner Overview', icon: LayoutGrid },
        { to: '/b2b/roster', label: 'Rollout Roster', icon: ClipboardList },
        { to: '/b2b/batches', label: 'Assigned Batches', icon: Layers },
      ],
    },
    {
      heading: 'Super Admin',
      items: [
        { to: '/admin/batches', label: 'QR Batch Generator', icon: QrCode },
        { to: '/admin/organisations', label: 'B2B Partners', icon: Building2 },
        {
          to: '/admin/abuse-queue',
          label: 'Abuse Moderation',
          icon: ShieldAlert,
          count: isAdmin && openAbuseCount > 0 ? openAbuseCount : undefined,
          alertCount: true,
        },
        { to: '/admin/tag-lookup', label: 'Support Tag Lookup', icon: Search },
        { to: '/admin/orders', label: 'Orders & Payments', icon: Receipt },
      ],
    },
    {
      heading: 'Tools',
      items: [{ to: '/finder-studio', label: 'Mobile Finder Studio', icon: Smartphone }],
    },
  ];

  const breadcrumb = getBreadcrumbMeta(location.pathname);

  const renderSidebarLinks = (onItemClick?: () => void) => (
    <div className="space-y-5">
      {navGroups.map((group) => (
        <div key={group.heading} className="space-y-1">
          <div className="px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {group.heading}
          </div>
          <div className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onItemClick}
                  className={({ isActive }) =>
                    `w-full px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-xs transition-colors ${
                      isActive
                        ? 'bg-teal-50 text-teal-950 font-semibold'
                        : 'text-slate-700 hover:bg-slate-100 font-medium'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-700' : 'text-slate-400'}`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.count !== undefined && (
                        <span
                          className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                            item.alertCount ? 'text-red-700' : 'text-teal-700'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  const finderStudioView = (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">Mobile Finder Studio</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Test live English & हिन्दी zero-login QR scans, OTP contact verification, Child SOS, and unactivated tag PIN onboarding.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Tag Selector & Zero-PII Payload Inspector */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Select Tag to Simulate Mobile Camera Scan
              </h3>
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

          {activeFinderTag && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                  <KeyRound className="w-4 h-4 text-teal-700" />
                  Public Scan Payload Verification (Zero PII)
                </div>
                <Link
                  to={`/t/${activeFinderTag.publicToken}`}
                  className="font-mono text-[11px] text-teal-700 hover:underline"
                >
                  Open /t/{activeFinderTag.publicToken} →
                </Link>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Exact Firestore document returned to an unauthenticated phone camera scanning{' '}
                <span className="font-mono text-slate-900">/t/{activeFinderTag.publicToken}</span>.
                Owner phone numbers, full registration plates, and child names/photos are absent at the database layer.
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
                notify('Tag activated! Now live in your Family Tags.');
              }}
              prefillOtp={copiedOtp}
            />
          </div>
        </div>
      </div>
    </div>
  );

  const ownerProps = {
    uid: user.uid,
    userName: profile?.displayName || user.displayName || '',
    userPhone: profile?.phone || '+91 98450 22190',
    publicTags: ownerPublicTags,
    privateMap: ownerPrivateMap,
    guardians,
    alerts,
    blockRules: blockRules.filter((b) => b.ownerId === user.uid),
    orders: orders.filter((o) => o.buyerUid === user.uid),
    onRefresh: refreshWorkspace,
    onPreviewTagInFinder: handlePreviewTagInFinder,
    onNotify: notify,
  };

  const b2bProps = {
    organisations,
    roster: orgRoster,
    batches,
    onRefresh: refreshWorkspace,
    onPreviewTagInFinder: handlePreviewTagInFinder,
    onNotify: notify,
  };

  const adminProps = {
    adminUid: user.uid,
    isAdmin,
    organisations,
    batches,
    allPublicTags,
    allPrivateMap,
    abuseReports,
    blockRules,
    orders,
    onRefresh: refreshWorkspace,
    onPreviewTagInFinder: handlePreviewTagInFinder,
    onNotify: notify,
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Left Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" />
          <Link
            to="/owner/family-tags"
            className="font-display text-base font-bold text-slate-900 whitespace-nowrap"
          >
            QR Scan
          </Link>
        </div>

        <nav className="flex-1 p-3 overflow-y-auto">{renderSidebarLinks()}</nav>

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
            <nav className="flex-1 p-3 overflow-y-auto">
              {renderSidebarLinks(() => setMobileNavOpen(false))}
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
        {/* Contextual 2-Level Breadcrumb Header */}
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
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {breadcrumb.group}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-900 truncate">
                {breadcrumb.page}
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
            <Routes>
              {/* Owner Dashboard Routes */}
              <Route path="/owner/family-tags" element={<OwnerDashboard section="family-tags" {...ownerProps} />} />
              <Route path="/owner/alert-history" element={<OwnerDashboard section="alert-history" {...ownerProps} />} />
              <Route path="/owner/guardians" element={<OwnerDashboard section="guardians" {...ownerProps} />} />
              <Route path="/owner/blocked-devices" element={<OwnerDashboard section="blocked-devices" {...ownerProps} />} />
              <Route path="/owner/buy-tag" element={<OwnerDashboard section="buy-tag" {...ownerProps} />} />
              <Route path="/owner/activate" element={<OwnerDashboard section="activate" {...ownerProps} />} />

              {/* B2B Societies & Schools Routes */}
              <Route path="/b2b/overview" element={<B2bConsole section="overview" {...b2bProps} />} />
              <Route path="/b2b/roster" element={<B2bConsole section="roster" {...b2bProps} />} />
              <Route path="/b2b/batches" element={<B2bConsole section="batches" {...b2bProps} />} />

              {/* Super Admin Routes */}
              <Route path="/admin/batches" element={<AdminConsole section="batches" {...adminProps} />} />
              <Route path="/admin/organisations" element={<AdminConsole section="organisations" {...adminProps} />} />
              <Route path="/admin/abuse-queue" element={<AdminConsole section="abuse-queue" {...adminProps} />} />
              <Route path="/admin/tag-lookup" element={<AdminConsole section="tag-lookup" {...adminProps} />} />
              <Route path="/admin/orders" element={<AdminConsole section="orders" {...adminProps} />} />

              {/* Mobile Finder QA Studio */}
              <Route path="/finder-studio" element={finderStudioView} />

              {/* Default / Fallback Redirects */}
              <Route path="/owner" element={<Navigate to="/owner/family-tags" replace />} />
              <Route path="/b2b" element={<Navigate to="/b2b/overview" replace />} />
              <Route path="/admin" element={<Navigate to="/admin/batches" replace />} />
              <Route path="*" element={<Navigate to="/owner/family-tags" replace />} />
            </Routes>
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
