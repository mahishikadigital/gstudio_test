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
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  ShieldCheck,
  Building2,
  Smartphone,
  Radio,
  LogOut,
  Menu,
  X,
  CheckCircle2,
  KeyRound,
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
  Globe,
  UserCog,
} from 'lucide-react';
import { auth, db, googleAuthProvider } from './lib/firebase';
import {
  backfillTagCodeIndexes,
  DEFAULT_B2B_SCHOOL_EMAIL,
  ensureDefaultRoleBindings,
  ensureUserProfile,
  fetchAbuseReports,
  fetchAllAdminTags,
  fetchAllGuardiansForAdmin,
  fetchAllUsers,
  fetchBlockRules,
  fetchOrders,
  fetchOrganisations,
  fetchOrgPublicTags,
  fetchOrgRoster,
  fetchOwnerGuardians,
  fetchOwnerTags,
  fetchPublicTagByToken,
  fetchRoleAssignments,
  fetchTagBatches,
  fetchUserRoleAssignmentByEmail,
  getOrCreateFinderFingerprint,
  isSuperAdminEmail,
  purchasePaidTagPack,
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
  PendingPublicPurchase,
  PrivateTag,
  PublicTag,
  RoleAssignment,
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
import { PublicLandingPage } from './components/PublicLandingPage';
import { StickyScannerBar } from './components/StickyScannerBar';
import { TagStatusText } from './components/StatusText';
import { UxMeasurementsPage } from './components/UxMeasurementsPage';
import { LocalSearchOverlay } from './components/LocalSearchOverlay';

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
    '/admin/users': { group: 'Super Admin', page: 'User & Role Access' },
    '/admin/batches': { group: 'Super Admin', page: 'QR Batch Generator' },
    '/admin/organisations': { group: 'Super Admin', page: 'B2B Partners' },
    '/admin/abuse-queue': { group: 'Super Admin', page: 'Abuse Moderation' },
    '/admin/tag-lookup': { group: 'Super Admin', page: 'Support Tag Lookup' },
    '/admin/orders': { group: 'Super Admin', page: 'Orders & Payments' },
    '/admin/ux-measurements': { group: 'Super Admin', page: 'UX Measurements' },
    '/finder-studio': { group: 'Tools', page: 'Mobile Finder Studio' },
  };
  return map[pathname] || { group: 'QR Scan', page: 'Dashboard' };
}

function PublicScanRoute({
  uid,
  dashboardPath,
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
  dashboardPath: string;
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
        <div className="flex items-center justify-between text-xs gap-2">
          <button
            type="button"
            onClick={() => navigate(uid ? dashboardPath : '/')}
            className="min-h-[40px] px-2 text-slate-700 hover:text-slate-950 font-semibold"
          >
            ← {uid ? 'Open Dashboard' : 'QR Scan Home'}
          </button>
          <button
            type="button"
            onClick={() => setSimDrawerOpen(true)}
            className="min-h-[40px] px-2 inline-flex items-center gap-1.5 font-semibold text-teal-800 hover:text-teal-950"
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
  const [allGuardians, setAllGuardians] = useState<Guardian[]>([]);
  const [alerts, setAlerts] = useState<AlertSession[]>([]);
  const [persistedComms, setPersistedComms] = useState<SimulatedComm[]>([]);
  const [organisations, setOrganisations] = useState<Organisation[]>([]);
  const [batches, setBatches] = useState<TagBatch[]>([]);
  const [orgRoster, setOrgRoster] = useState<OrgRosterEntry[]>([]);
  const [abuseReports, setAbuseReports] = useState<AbuseReport[]>([]);
  const [blockRules, setBlockRules] = useState<BlockRule[]>([]);
  const [orders, setOrders] = useState<TagOrder[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [roleAssignments, setRoleAssignments] = useState<RoleAssignment[]>([]);
  const [selfRoleAssignment, setSelfRoleAssignment] = useState<RoleAssignment | null>(null);
  const [selectedB2bOrgId, setSelectedB2bOrgId] = useState<string>('');

  // Mobile Finder Studio & Interactive Simulator state
  const [finderSelectedToken, setFinderSelectedToken] = useState<string>('');
  const [simDrawerOpen, setSimDrawerOpen] = useState(false);
  const [localSearchOpen, setLocalSearchOpen] = useState(false);
  const [localSimEvents, setLocalSimEvents] = useState<LocalSimEvent[]>([]);
  const [finderFingerprint, setFinderFingerprint] = useState<string>(() =>
    getOrCreateFinderFingerprint(),
  );
  const [copiedOtp, setCopiedOtp] = useState('');
  const [toast, setToast] = useState<string>('');
  const fulfillingPendingRef = useRef(false);
  const postAuthIntentRef = useRef<'login' | 'signup' | null>(null);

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

  // Strict RBAC flags:
  // - Super Admin: ONLY mahishika.digital@gmail.com
  // - B2B Admin: pintu.collegedunia@gmail.com (default school) or any user assigned org_admin by Super Admin
  // - Owner Only: designerpin2@gmail.com and all other public signups
  const isAdmin = useMemo(() => isSuperAdminEmail(user?.email), [user?.email]);
  const isB2bAdmin = useMemo(() => {
    if (!user || isAdmin) return false;
    if (organisations.length > 0) return true;
    if (profile?.accountRole === 'org_admin') return true;
    const normalizedEmail = (user.email || '').trim().toLowerCase();
    return normalizedEmail === DEFAULT_B2B_SCHOOL_EMAIL && profile?.accountRole !== 'owner';
  }, [user, isAdmin, organisations.length, profile?.accountRole]);

  const personalPersonaLabel = useMemo(() => {
    const override = selfRoleAssignment?.personaOverride;
    if (override === 'family_owner') return 'Family Owner';
    if (override === 'single_owner') return 'Single Owner';
    const hasChild = ownerPublicTags.some((t) => t.category === 'child');
    return ownerPublicTags.length >= 2 || hasChild || guardians.length > 0
      ? 'Family Owner'
      : 'Single Owner';
  }, [selfRoleAssignment?.personaOverride, ownerPublicTags, guardians.length]);

  const userPersonaTags = useMemo(() => {
    if (isAdmin) return ['Super Admin'];
    const tags = [personalPersonaLabel];
    if (organisations.some((o) => o.orgType === 'rwa')) tags.push('Society');
    if (organisations.some((o) => o.orgType === 'school')) tags.push('School');
    return tags;
  }, [isAdmin, personalPersonaLabel, organisations]);

  // Global Cmd/Ctrl+K shortcut strictly scoped to Super Admin
  useEffect(() => {
    if (!isAdmin) {
      setLocalSearchOpen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setLocalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAdmin]);

  const defaultDashboardPath = isAdmin
    ? '/admin/users'
    : isB2bAdmin
      ? '/b2b/overview'
      : '/owner/family-tags';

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

  // Load workspace datasets strictly scoped to the authenticated user's authoritative role
  const refreshWorkspace = useCallback(async () => {
    if (!user) return;
    setDataLoading(true);
    try {
      const adminMode = isSuperAdminEmail(user.email);
      let b2bMode = false;

      if (adminMode) {
        // Run profile, one-time seed check, and default bindings check in parallel
        // (seed & bindings short-circuit in memory/localStorage after first run)
        const [userProf] = await Promise.all([
          ensureUserProfile(user),
          seedStarterWorkspaceIfEmpty(user),
          ensureDefaultRoleBindings(user.uid),
        ]);
        setProfile(userProf);

        // Alerts & comms are streamed by the live onSnapshot listeners below
        // (no duplicate getDocs here).
        const [
          allGList,
          orgList,
          repList,
          blockList,
          orderList,
          allTagRes,
          batchList,
          rosterList,
          usersList,
          assignmentsList,
        ] = await Promise.all([
          fetchAllGuardiansForAdmin(),
          fetchOrganisations(user.uid, true, user.email, userProf.orgId),
          fetchAbuseReports(user.uid, true),
          fetchBlockRules(user.uid, true),
          fetchOrders(user.uid, true),
          fetchAllAdminTags(),
          fetchTagBatches('', true),
          fetchOrgRoster('', true),
          fetchAllUsers(),
          fetchRoleAssignments(),
        ]);

        // Derive Super Admin's personal owner tags & guardians in memory when admin results are complete
        let ownerPub = allTagRes.publicTags.filter((t) => t.ownerId === user.uid);
        let ownerPriv: Record<string, PrivateTag> = {};
        if (allTagRes.publicTags.length < 100) {
          for (const t of ownerPub) {
            const p = allTagRes.privateMap[t.publicToken];
            if (p) ownerPriv[t.publicToken] = p;
          }
        } else {
          const fallbackOwner = await fetchOwnerTags(user.uid);
          ownerPub = fallbackOwner.publicTags;
          ownerPriv = fallbackOwner.privateMap;
        }

        const ownerG =
          allGList.length < 500
            ? allGList
                .filter((g) => g.ownerId === user.uid)
                .sort((a, b) => a.priority - b.priority)
            : await fetchOwnerGuardians(user.uid);

        setOwnerPublicTags(ownerPub);
        setOwnerPrivateMap(ownerPriv);
        setGuardians(ownerG);
        setAllGuardians(allGList);
        setOrganisations(orgList);
        setAbuseReports(repList);
        setBlockRules(blockList);
        setOrders(orderList);
        setAllPublicTags(allTagRes.publicTags);
        setAllPrivateMap(allTagRes.privateMap);
        setBatches(batchList);
        setOrgRoster(rosterList);
        setAllUsers(usersList);
        setRoleAssignments(assignmentsList);
        setSelfRoleAssignment(
          assignmentsList.find((r) => r.email.toLowerCase() === (user.email || '').toLowerCase()) ||
            null,
        );
        if (orgList[0]) {
          setSelectedB2bOrgId((prev) =>
            prev && orgList.some((o) => o.orgId === prev) ? prev : orgList[0].orgId,
          );
        }
        void backfillTagCodeIndexes(allTagRes.publicTags);
        if (allTagRes.publicTags[0]) {
          const firstToken = allTagRes.publicTags[0].publicToken;
          setFinderSelectedToken((prev) => prev || firstToken);
        }
      } else {
        const userProf = await ensureUserProfile(user);
        setProfile(userProf);

        // Personal Owner / Family workspace is ALWAYS locked ON and loaded for every signed-in user.
        // Alerts & comms are streamed by the live onSnapshot listeners below.
        const [
          ownerTagRes,
          gList,
          repList,
          blockList,
          orderList,
          myAssignment,
        ] = await Promise.all([
          fetchOwnerTags(user.uid),
          fetchOwnerGuardians(user.uid),
          fetchAbuseReports(user.uid, false),
          fetchBlockRules(user.uid, false),
          fetchOrders(user.uid, false),
          fetchUserRoleAssignmentByEmail(user.email || ''),
        ]);

        setOwnerPublicTags(ownerTagRes.publicTags);
        setOwnerPrivateMap(ownerTagRes.privateMap);
        setGuardians(gList);
        setAllGuardians([]);
        setAbuseReports(repList);
        setBlockRules(blockList);
        setOrders(orderList);
        setAllUsers([]);
        setRoleAssignments([]);
        setSelfRoleAssignment(myAssignment);

        const assignedOrgIds = Array.isArray(myAssignment?.managedOrgIds)
          ? myAssignment.managedOrgIds
          : [];
        const hasOrgRole =
          userProf.accountRole === 'org_admin' ||
          assignedOrgIds.length > 0 ||
          ((user.email || '').trim().toLowerCase() === DEFAULT_B2B_SCHOOL_EMAIL &&
            myAssignment?.accountRole !== 'owner');

        const orgList = await fetchOrganisations(
          user.uid,
          false,
          user.email,
          hasOrgRole ? userProf.orgId || myAssignment?.orgId || '' : '',
          hasOrgRole ? assignedOrgIds : [],
        );
        b2bMode = orgList.length > 0;
        setOrganisations(orgList);

        if (orgList.length > 0) {
          setSelectedB2bOrgId((prev) =>
            prev && orgList.some((o) => o.orgId === prev) ? prev : orgList[0].orgId,
          );
          const perOrg = await Promise.all(
            orgList.map((o) =>
              Promise.all([
                fetchTagBatches(o.orgId, false),
                fetchOrgRoster(o.orgId, false),
                fetchOrgPublicTags(o.orgId),
              ]),
            ),
          );
          const mergedBatches = perOrg.flatMap(([b]) => b);
          const mergedRoster = perOrg.flatMap(([, r]) => r);
          const mergedOrgTags = perOrg.flatMap(([, , t]) => t);
          setBatches(mergedBatches);
          setOrgRoster(mergedRoster);

          // Combine personal tags and org tags cleanly without duplicates
          const mergedTagMap = new Map<string, PublicTag>();
          for (const t of [...ownerTagRes.publicTags, ...mergedOrgTags]) {
            mergedTagMap.set(t.publicToken, t);
          }
          const combinedTags = Array.from(mergedTagMap.values());
          setAllPublicTags(combinedTags);
          setAllPrivateMap(ownerTagRes.privateMap);
          void backfillTagCodeIndexes(ownerTagRes.publicTags);
          if (combinedTags[0]) {
            const firstToken = combinedTags[0].publicToken;
            setFinderSelectedToken((prev) => prev || firstToken);
          }
        } else {
          setBatches([]);
          setOrgRoster([]);
          setAllPublicTags(ownerTagRes.publicTags);
          setAllPrivateMap(ownerTagRes.privateMap);
          void backfillTagCodeIndexes(ownerTagRes.publicTags);
          if (ownerTagRes.publicTags[0]) {
            const firstToken = ownerTagRes.publicTags[0].publicToken;
            setFinderSelectedToken((prev) => prev || firstToken);
          }
        }
      }

      // Post-authentication routing for explicit "Login" vs "Create Free Account" actions
      const intent = postAuthIntentRef.current;
      let hasPendingOrder = false;
      try {
        hasPendingOrder = Boolean(sessionStorage.getItem(PENDING_PURCHASE_STORAGE_KEY));
      } catch {
        hasPendingOrder = false;
      }

      if (intent && !hasPendingOrder) {
        postAuthIntentRef.current = null;
        if (intent === 'signup') {
          if (adminMode) {
            navigate('/admin/users', { replace: true });
          } else if (b2bMode) {
            navigate('/b2b/overview', { replace: true });
          } else {
            navigate('/owner/buy-tag', { replace: true });
            notify('Free account ready! Choose a QR tag pack below to activate your first tag.');
          }
        } else {
          const targetPath = adminMode
            ? '/admin/users'
            : b2bMode
              ? '/b2b/overview'
              : '/owner/family-tags';
          navigate(targetPath, { replace: true });
        }
      }
    } finally {
      setDataLoading(false);
    }
  }, [user, navigate, notify]);

  const userUid = user?.uid || '';
  const profileReady = Boolean(profile);

  useEffect(() => {
    if (authReady && userUid) {
      refreshWorkspace();
    }
  }, [authReady, userUid, refreshWorkspace]);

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
          amountOverrideInr: pending.amountInr,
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

  // Live Firestore listener for alertSessions (Owners & Super Admin only)
  // Uses primitive deps so refreshing profile never tears down and re-reads listeners.
  useEffect(() => {
    if (!authReady || !userUid || !profileReady || isB2bAdmin) return;
    const q = isAdmin
      ? query(collection(db, 'alertSessions'), orderBy('createdAt', 'desc'), limit(50))
      : query(collection(db, 'alertSessions'), where('ownerId', '==', userUid), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as AlertSession)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setAlerts(items);
      },
      (error) => {
        console.error('Live alertSessions listener error:', error.message);
        notify('Live alert updates were interrupted. Refresh to sync the latest alerts.');
      },
    );
    return unsub;
  }, [authReady, userUid, profileReady, isAdmin, isB2bAdmin, notify]);

  // Live listener for persisted simulatedComms (Owners & Super Admin only)
  useEffect(() => {
    if (!authReady || !userUid || !profileReady || isB2bAdmin) return;
    const q = isAdmin
      ? query(collection(db, 'simulatedComms'), orderBy('createdAt', 'desc'), limit(40))
      : query(collection(db, 'simulatedComms'), where('ownerId', '==', userUid), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as SimulatedComm)
          .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
        setPersistedComms(items);
      },
      (error) => {
        console.error('Live simulatedComms listener error:', error.message);
        notify('Live simulator comms sync was interrupted. Refresh to resync.');
      },
    );
    return unsub;
  }, [authReady, userUid, profileReady, isAdmin, isB2bAdmin, notify]);

  const runGoogleAuth = async (intent: 'login' | 'signup' | null) => {
    setAuthError('');
    setSigningIn(true);
    postAuthIntentRef.current = intent;
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      postAuthIntentRef.current = null;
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

  const handleLogin = () => runGoogleAuth('login');
  const handleCreateAccount = () => runGoogleAuth('signup');

  const handleSignInWithPendingPurchase = async (pending: PendingPublicPurchase) => {
    try {
      sessionStorage.setItem(PENDING_PURCHASE_STORAGE_KEY, JSON.stringify(pending));
    } catch {
      // ignore storage quota errors
    }
    await runGoogleAuth(null);
  };

  const handleSignOut = async () => {
    postAuthIntentRef.current = null;
    await signOut(auth);
    setProfile(null);
    setOwnerPublicTags([]);
    setOwnerPrivateMap({});
    setAllPublicTags([]);
    setAllPrivateMap({});
    setGuardians([]);
    setAlerts([]);
    setPersistedComms([]);
    setOrganisations([]);
    setBatches([]);
    setOrgRoster([]);
    setAbuseReports([]);
    setBlockRules([]);
    setOrders([]);
    setAllUsers([]);
    setRoleAssignments([]);
    setFinderSelectedToken('');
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
              dashboardPath={defaultDashboardPath}
              finderFingerprint={finderFingerprint}
              localSimEvents={localSimEvents}
              persistedComms={persistedComms}
              simDrawerOpen={simDrawerOpen}
              setSimDrawerOpen={setSimDrawerOpen}
              onEmitSimEvent={handleEmitSimEvent}
              onRequireSignIn={handleLogin}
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
        <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <Link
              to={user ? defaultDashboardPath : '/'}
              className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-5 h-5 text-teal-700" />
              QR Scan
            </Link>
            <div className="flex items-center gap-2 sm:gap-3">
              <Link
                to={user ? defaultDashboardPath : '/'}
                className="min-h-[40px] px-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{user ? 'Back to Dashboard' : 'Back to Home'}</span>
                <span className="sm:hidden">Back</span>
              </Link>
              {!user && (
                <>
                  <button
                    type="button"
                    onClick={handleLogin}
                    disabled={signingIn}
                    className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-900 bg-white hover:bg-slate-100 border border-slate-300 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Login
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateAccount}
                    disabled={signingIn}
                    className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {signingIn ? 'Signing In…' : 'Create Free Account'}
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        <StickyScannerBar variant="compact" />

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
          {authError && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-800">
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
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <span>QR Scan · Physical Safety Tag Platform</span>
            <div className="flex flex-wrap items-center gap-4">
              <span>Instant digital QR + physical waterproof sticker included</span>
              {isAdmin && (
                <Link
                  to="/admin/ux-measurements"
                  className="font-semibold text-teal-800 hover:text-teal-950"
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

  // ===========================================================================
  // PUBLIC HOMEPAGE PREVIEW ROUTE (/public) — ACCESSIBLE EVEN WHEN SIGNED IN
  // ===========================================================================
  if (location.pathname === '/public') {
    return (
      <PublicLandingPage
        isSignedIn={Boolean(user)}
        dashboardPath={defaultDashboardPath}
        showUxMeasurementsLink={isAdmin}
        signingIn={signingIn}
        authError={authError}
        onLogin={handleLogin}
        onCreateAccount={handleCreateAccount}
      />
    );
  }

  // ===========================================================================
  // AUTH LOADING & SIGNED-OUT PUBLIC HOMEPAGE
  // ===========================================================================
  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">Loading QR Scan…</div>
      </div>
    );
  }

  if (!user) {
    return (
      <PublicLandingPage
        isSignedIn={false}
        dashboardPath="/"
        signingIn={signingIn}
        authError={authError}
        onLogin={handleLogin}
        onCreateAccount={handleCreateAccount}
      />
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

  type NavGroup = {
    heading: string;
    items: {
      to: string;
      label: string;
      icon: typeof Tags;
      count?: number;
      alertCount?: boolean;
    }[];
  };

  const ownerNavGroup: NavGroup = {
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
  };

  const b2bNavGroup: NavGroup = {
    heading: 'B2B Societies & Schools',
    items: [
      { to: '/b2b/overview', label: 'Partner Overview', icon: LayoutGrid },
      { to: '/b2b/roster', label: 'Rollout Roster', icon: ClipboardList },
      { to: '/b2b/batches', label: 'Assigned Batches', icon: Layers },
    ],
  };

  const superAdminNavGroup: NavGroup = {
    heading: 'Super Admin',
    items: [
      { to: '/admin/users', label: 'User & Role Access', icon: UserCog },
      { to: '/admin/batches', label: 'QR Batch Generator', icon: QrCode },
      { to: '/admin/organisations', label: 'B2B Partners', icon: Building2 },
      {
        to: '/admin/abuse-queue',
        label: 'Abuse Moderation',
        icon: ShieldAlert,
        count: openAbuseCount > 0 ? openAbuseCount : undefined,
        alertCount: true,
      },
      { to: '/admin/tag-lookup', label: 'Support Tag Lookup', icon: Search },
      { to: '/admin/orders', label: 'Orders & Payments', icon: Receipt },
    ],
  };

  const toolsNavGroup: NavGroup = {
    heading: 'Tools',
    items: [
      { to: '/finder-studio', label: 'Mobile Finder Studio', icon: Smartphone },
      { to: '/public', label: 'Public Homepage', icon: Globe },
    ],
  };

  // Personal Owner / Family access is locked ON for every user;
  // B2B admins additionally see their Society / School workspace + switcher.
  const isInB2bSurface = location.pathname.startsWith('/b2b');
  const navGroups: NavGroup[] = isAdmin
    ? [superAdminNavGroup, b2bNavGroup, ownerNavGroup, toolsNavGroup]
    : isB2bAdmin
      ? [b2bNavGroup, ownerNavGroup, toolsNavGroup]
      : [ownerNavGroup, toolsNavGroup];

  const roleLabel = userPersonaTags.join(' · ');

  const breadcrumb = getBreadcrumbMeta(location.pathname);

  const renderWorkspaceSwitcher = (onItemClick?: () => void) => {
    if (isAdmin || !isB2bAdmin || organisations.length === 0) return null;
    return (
      <div className="mb-4 p-2.5 rounded-xl bg-[#F7F5F0] border border-[#E5E1D8] space-y-1.5">
        <div className="px-1 text-[10px] font-bold uppercase tracking-wider text-[#57534E]">
          Switch Workspace
        </div>
        <button
          type="button"
          onClick={() => {
            navigate('/owner/family-tags');
            onItemClick?.();
          }}
          className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-left text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
            !isInB2bSurface
              ? 'bg-white text-[#0F766E] border border-[#B2DFDA] shadow-2xs'
              : 'text-[#44403C] hover:bg-white/70 border border-transparent'
          }`}
        >
          <span className="truncate">{personalPersonaLabel}</span>
          <span className="font-mono text-[10px] text-[#78716C] shrink-0">Personal</span>
        </button>
        {organisations.map((org) => {
          const active = isInB2bSurface && (selectedB2bOrgId === org.orgId || (!selectedB2bOrgId && organisations[0]?.orgId === org.orgId));
          return (
            <button
              key={org.orgId}
              type="button"
              onClick={() => {
                setSelectedB2bOrgId(org.orgId);
                navigate('/b2b/overview');
                onItemClick?.();
              }}
              className={`w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-left text-xs font-semibold flex items-center justify-between gap-2 transition-colors ${
                active
                  ? 'bg-white text-[#0F766E] border border-[#B2DFDA] shadow-2xs'
                  : 'text-[#44403C] hover:bg-white/70 border border-transparent'
              }`}
            >
              <span className="truncate">{org.name}</span>
              <span className="font-mono text-[10px] text-[#78716C] shrink-0">
                {org.orgType === 'rwa' ? 'Society' : org.orgType === 'school' ? 'School' : 'Dealer'}
              </span>
            </button>
          );
        })}
      </div>
    );
  };

  const renderSidebarLinks = (onItemClick?: () => void) => (
    <div className="space-y-5">
      {renderWorkspaceSwitcher(onItemClick)}
      {navGroups.map((group) => (
        <div key={group.heading} className="space-y-1">
          <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-600">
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
                    `w-full min-h-[42px] px-3 py-2 rounded-lg flex items-center justify-between gap-2 text-[13px] transition-colors ${
                      isActive
                        ? 'bg-teal-50 text-teal-950 font-semibold border border-teal-200/80'
                        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 font-medium border border-transparent'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${isActive ? 'text-teal-800' : 'text-slate-500'}`}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.count !== undefined && (
                        <span
                          className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                            item.alertCount ? 'text-red-700' : 'text-teal-800'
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
              onRequireSignIn={handleLogin}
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
    controlledOrgId: selectedB2bOrgId,
    onSelectOrgId: setSelectedB2bOrgId,
    onRefresh: refreshWorkspace,
    onPreviewTagInFinder: handlePreviewTagInFinder,
    onNotify: notify,
  };

  const adminProps = {
    adminUid: user.uid,
    isAdmin,
    users: allUsers,
    roleAssignments,
    organisations,
    batches,
    allPublicTags,
    allPrivateMap,
    allGuardians,
    abuseReports,
    blockRules,
    orders,
    alerts,
    onRefresh: refreshWorkspace,
    onPreviewTagInFinder: handlePreviewTagInFinder,
    onNavigateSection: (sec: string) => navigate(`/admin/${sec}`),
    onNotify: notify,
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Left Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-5 border-b border-slate-200 flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" />
          <Link
            to={defaultDashboardPath}
            className="font-display text-base font-bold text-slate-900 whitespace-nowrap"
          >
            QR Scan
          </Link>
        </div>

        <nav className="flex-1 p-3 overflow-y-auto">{renderSidebarLinks()}</nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 truncate">
              {profile?.displayName || user.displayName || 'Account'}
            </div>
            <div className="text-[11px] text-slate-600 truncate">{user.email}</div>
            <div className="text-[11px] font-mono font-semibold text-teal-800 mt-1">
              {roleLabel}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex bg-slate-900/50 backdrop-blur-[1px]">
          <div className="w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-slate-200 shadow-2xl">
            <div className="h-16 px-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-teal-700" />
                <span className="font-display text-base font-bold text-slate-900">QR Scan</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 overflow-y-auto">
              {renderSidebarLinks(() => setMobileNavOpen(false))}
            </nav>
            <div className="p-4 border-t border-slate-200 space-y-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {profile?.displayName || user.displayName || 'Account'}
                </div>
                <div className="text-[11px] text-slate-600 truncate">{user.email}</div>
                <div className="text-[11px] font-mono font-semibold text-teal-800 mt-0.5">
                  {roleLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <LogOut className="w-3.5 h-3.5" />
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
        <header className="h-16 bg-white border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-slate-300 text-slate-800 hover:bg-slate-50 shrink-0"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-600 font-medium hidden sm:inline whitespace-nowrap">
                {breadcrumb.group}
              </span>
              <span className="text-slate-400 hidden sm:inline">/</span>
              <h1 className="font-display font-bold text-slate-900 truncate">
                {breadcrumb.page}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => setLocalSearchOpen(true)}
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center md:justify-between gap-3 px-2.5 md:px-3 py-2 text-xs text-slate-500 bg-slate-50 hover:bg-white hover:border-teal-300 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 md:w-64 lg:w-72"
                aria-label="Open local search (Command K)"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <Search className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                  <span className="hidden md:inline truncate">
                    Search tag, token, vehicle #, email…
                  </span>
                </span>
                <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-500 bg-white border border-slate-200 rounded shrink-0">
                  ⌘K
                </kbd>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSimDrawerOpen(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Radio className="w-3.5 h-3.5 text-teal-700" />
              <span className="hidden sm:inline">Comms Simulator</span>
              <span className="sm:hidden">Comms</span>
              <span className="font-mono text-[11px] text-slate-600 tabular-nums">
                ({localSimEvents.length + persistedComms.length})
              </span>
            </button>
          </div>
        </header>

        {/* Main Workspace Body */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {!profile || (dataLoading && ownerPublicTags.length === 0 && allPublicTags.length === 0 && organisations.length === 0) ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-24 bg-white border border-slate-200 rounded-xl" />
              <div className="h-72 bg-white border border-slate-200 rounded-xl" />
            </div>
          ) : (
            <Routes>
              {/* Owner Dashboard Routes — Permanently locked ON for every signed-in user */}
              <Route
                path="/owner/family-tags"
                element={<OwnerDashboard section="family-tags" {...ownerProps} />}
              />
              <Route
                path="/owner/alert-history"
                element={<OwnerDashboard section="alert-history" {...ownerProps} />}
              />
              <Route
                path="/owner/guardians"
                element={<OwnerDashboard section="guardians" {...ownerProps} />}
              />
              <Route
                path="/owner/blocked-devices"
                element={<OwnerDashboard section="blocked-devices" {...ownerProps} />}
              />
              <Route
                path="/owner/buy-tag"
                element={<OwnerDashboard section="buy-tag" {...ownerProps} />}
              />
              <Route
                path="/owner/activate"
                element={<OwnerDashboard section="activate" {...ownerProps} />}
              />

              {/* B2B Societies & Schools Routes — Assigned B2B Admins & Super Admin ONLY */}
              <Route
                path="/b2b/overview"
                element={
                  isB2bAdmin || isAdmin ? (
                    <B2bConsole section="overview" {...b2bProps} />
                  ) : (
                    <Navigate to={defaultDashboardPath} replace />
                  )
                }
              />
              <Route
                path="/b2b/roster"
                element={
                  isB2bAdmin || isAdmin ? (
                    <B2bConsole section="roster" {...b2bProps} />
                  ) : (
                    <Navigate to={defaultDashboardPath} replace />
                  )
                }
              />
              <Route
                path="/b2b/batches"
                element={
                  isB2bAdmin || isAdmin ? (
                    <B2bConsole section="batches" {...b2bProps} />
                  ) : (
                    <Navigate to={defaultDashboardPath} replace />
                  )
                }
              />

              {/* Super Admin Routes — mahishika.digital@gmail.com ONLY */}
              <Route
                path="/admin/users"
                element={
                  isAdmin ? (
                    <AdminConsole section="users" {...adminProps} />
                  ) : (
                    <Navigate to={defaultDashboardPath} replace />
                  )
                }
              />
              <Route
                path="/admin/batches"
                element={
                  isAdmin ? (
                    <AdminConsole section="batches" {...adminProps} />
                  ) : (
                    <Navigate to={defaultDashboardPath} replace />
                  )
                }
              />
              <Route
                path="/admin/organisations"
                element={
                  isAdmin ? (
                    <AdminConsole section="organisations" {...adminProps} />
                  ) : (
                    <Navigate to={defaultDashboardPath} replace />
                  )
                }
              />
              <Route
                path="/admin/abuse-queue"
                element={
                  isAdmin ? (
                    <AdminConsole section="abuse-queue" {...adminProps} />
                  ) : (
                    <Navigate to={defaultDashboardPath} replace />
                  )
                }
              />
              <Route
                path="/admin/tag-lookup"
                element={
                  isAdmin ? (
                    <AdminConsole section="tag-lookup" {...adminProps} />
                  ) : (
                    <Navigate to={defaultDashboardPath} replace />
                  )
                }
              />
              <Route
                path="/admin/orders"
                element={
                  isAdmin ? (
                    <AdminConsole section="orders" {...adminProps} />
                  ) : (
                    <Navigate to={defaultDashboardPath} replace />
                  )
                }
              />
              <Route
                path="/admin/ux-measurements"
                element={
                  isAdmin ? (
                    <UxMeasurementsPage onNotify={notify} />
                  ) : (
                    <Navigate to={defaultDashboardPath} replace />
                  )
                }
              />
              <Route
                path="/ux-measurements"
                element={
                  <Navigate
                    to={isAdmin ? '/admin/ux-measurements' : defaultDashboardPath}
                    replace
                  />
                }
              />

              {/* Mobile Finder QA Studio */}
              <Route path="/finder-studio" element={finderStudioView} />

              {/* Default / Fallback Redirects strictly to role's home */}
              <Route
                path="/owner"
                element={<Navigate to="/owner/family-tags" replace />}
              />
              <Route
                path="/b2b"
                element={<Navigate to={isB2bAdmin || isAdmin ? '/b2b/overview' : defaultDashboardPath} replace />}
              />
              <Route
                path="/admin"
                element={<Navigate to={isAdmin ? '/admin/users' : defaultDashboardPath} replace />}
              />
              <Route path="*" element={<Navigate to={defaultDashboardPath} replace />} />
            </Routes>
          )}
        </main>

        {/* Quiet Authenticated Workspace Footer */}
        <footer className="border-t border-slate-200 bg-white mt-auto">
          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <span>QR Scan · Privacy-First Physical Safety Tag Platform</span>
            <div className="flex flex-wrap items-center gap-4">
              <Link to="/public" className="hover:text-slate-900 font-medium">
                Public Homepage
              </Link>
              <Link to="/buy" className="hover:text-slate-900 font-medium">
                Buy QR Tag
              </Link>
              {isAdmin && (
                <Link
                  to="/admin/ux-measurements"
                  className="font-semibold text-teal-800 hover:text-teal-950"
                >
                  UX Measurements
                </Link>
              )}
            </div>
          </div>
        </footer>
      </div>

      {/* Super Admin Local Instant Search 75% Overlay */}
      {isAdmin && localSearchOpen && (
        <LocalSearchOverlay
          open={localSearchOpen}
          onClose={() => setLocalSearchOpen(false)}
          allPublicTags={allPublicTags}
          allPrivateMap={allPrivateMap}
          allUsers={allUsers}
          roleAssignments={roleAssignments}
          organisations={organisations}
          orders={orders}
          allGuardians={allGuardians}
          alerts={alerts}
          abuseReports={abuseReports}
          batches={batches}
          onNavigate={(path) => navigate(path)}
          onSelectB2bOrgId={(orgId) => setSelectedB2bOrgId(orgId)}
          onPreviewTagInFinder={handlePreviewTagInFinder}
          onNotify={notify}
        />
      )}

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
