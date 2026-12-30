import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Building2,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  Eye,
  EyeOff,
  GraduationCap,
  GripVertical,
  Lock,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tag,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  Guardian,
  Organisation,
  PersonaOverride,
  PersonaTagKey,
  PersonalPersona,
  PrivateTag,
  PublicTag,
  RoleAssignment,
  TagBatch,
  TagStatus,
  UserProfile,
} from '../types/qrscan';
import {
  ADMIN_EMAIL,
  adminExtendGrace30Days,
  adminRenewTagOneYear,
  adminUpdateTagStatus,
  deleteRoleAssignmentByAdmin,
  getExpiryDaysDelta,
  isSuperAdminEmail,
  resolveOrgAdminEmails,
  resolveUserManagedOrgIds,
  updateUserPersonaAndB2bAccess,
} from '../lib/qrscanService';
import { formatShortDateTime, TagStatusText } from './StatusText';

export type PersonaTab = 'all' | 'single_owner' | 'family_owner' | 'society' | 'school';
type SecondaryFilter = 'all' | 'dual_role' | 'pending' | 'manual_override' | 'with_tags';
type OverlayTab = 'access' | 'tags' | 'guardians';

type ColumnId =
  | 'user'
  | 'personaTags'
  | 'baseAccess'
  | 'tagsCount'
  | 'childTags'
  | 'guardiansCount'
  | 'societies'
  | 'schools'
  | 'totalOrgs'
  | 'state'
  | 'phone'
  | 'preferredLang'
  | 'note'
  | 'updatedAt'
  | 'actions';

interface ColumnDef {
  id: ColumnId;
  label: string;
  defaultVisible: boolean;
  locked?: boolean;
  stickyLeft?: boolean;
  minWidth: string;
  sortKey?: 'name' | 'tagsCount' | 'childTags' | 'guardiansCount' | 'totalOrgs' | 'updatedAt';
}

const COLUMN_DEFS: ColumnDef[] = [
  { id: 'user', label: 'User / Email', defaultVisible: true, locked: true, stickyLeft: true, minWidth: 'min-w-[230px]', sortKey: 'name' },
  { id: 'personaTags', label: 'Persona Tags', defaultVisible: true, minWidth: 'min-w-[190px]' },
  { id: 'baseAccess', label: 'Base Access', defaultVisible: true, minWidth: 'min-w-[140px]' },
  { id: 'tagsCount', label: 'Tags', defaultVisible: true, minWidth: 'min-w-[90px]', sortKey: 'tagsCount' },
  { id: 'childTags', label: 'Child Tags', defaultVisible: true, minWidth: 'min-w-[100px]', sortKey: 'childTags' },
  { id: 'guardiansCount', label: 'Guardians', defaultVisible: true, minWidth: 'min-w-[105px]', sortKey: 'guardiansCount' },
  { id: 'societies', label: 'Societies (RWA)', defaultVisible: true, minWidth: 'min-w-[190px]' },
  { id: 'schools', label: 'Schools', defaultVisible: true, minWidth: 'min-w-[190px]' },
  { id: 'totalOrgs', label: 'Total Orgs', defaultVisible: true, minWidth: 'min-w-[105px]', sortKey: 'totalOrgs' },
  { id: 'state', label: 'State', defaultVisible: true, minWidth: 'min-w-[125px]' },
  { id: 'phone', label: 'Phone', defaultVisible: false, minWidth: 'min-w-[140px]' },
  { id: 'preferredLang', label: 'Language', defaultVisible: false, minWidth: 'min-w-[95px]' },
  { id: 'note', label: 'Admin Note', defaultVisible: false, minWidth: 'min-w-[200px]' },
  { id: 'updatedAt', label: 'Updated', defaultVisible: true, minWidth: 'min-w-[135px]', sortKey: 'updatedAt' },
  { id: 'actions', label: 'Actions', defaultVisible: true, locked: true, minWidth: 'min-w-[165px]' },
];

const DEFAULT_COLUMN_ORDER: ColumnId[] = COLUMN_DEFS.map((c) => c.id);
const DEFAULT_HIDDEN_COLUMNS: ColumnId[] = COLUMN_DEFS.filter((c) => !c.defaultVisible).map((c) => c.id);
const PREFS_STORAGE_KEY = 'qrscan_admin_users_table_prefs_v1';

interface TablePrefs {
  order: ColumnId[];
  hidden: ColumnId[];
}

function loadTablePrefs(): TablePrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { order: DEFAULT_COLUMN_ORDER, hidden: DEFAULT_HIDDEN_COLUMNS };
    const parsed = JSON.parse(raw) as Partial<TablePrefs>;
    const validIds = new Set<ColumnId>(DEFAULT_COLUMN_ORDER);
    const ordered = Array.isArray(parsed.order)
      ? parsed.order.filter((id): id is ColumnId => validIds.has(id as ColumnId))
      : [];
    const mergedOrder = [...ordered, ...DEFAULT_COLUMN_ORDER.filter((id) => !ordered.includes(id))];
    const lockedIds = new Set<ColumnId>(COLUMN_DEFS.filter((c) => c.locked).map((c) => c.id));
    const hidden = Array.isArray(parsed.hidden)
      ? parsed.hidden.filter((id): id is ColumnId => validIds.has(id as ColumnId) && !lockedIds.has(id as ColumnId))
      : DEFAULT_HIDDEN_COLUMNS;
    return { order: mergedOrder, hidden };
  } catch {
    return { order: DEFAULT_COLUMN_ORDER, hidden: DEFAULT_HIDDEN_COLUMNS };
  }
}

interface DirectoryEntry {
  email: string;
  displayName: string;
  profile?: UserProfile;
  assignment?: RoleAssignment;
  isLockedSuperAdmin: boolean;
  isPendingSignIn: boolean;
  userTags: PublicTag[];
  userGuardians: Guardian[];
  tagCount: number;
  childTagCount: number;
  guardianCount: number;
  autoPersona: PersonalPersona;
  autoReason: string;
  personaOverride: PersonaOverride;
  effectivePersonalPersona: PersonalPersona;
  isManualOverride: boolean;
  managedOrgIds: string[];
  managedOrgs: Organisation[];
  societyOrgs: Organisation[];
  schoolOrgs: Organisation[];
  dealerOrgs: Organisation[];
  isSocietyAdmin: boolean;
  isSchoolAdmin: boolean;
  isDualRole: boolean;
  personaTags: PersonaTagKey[];
  updatedAtMs: number;
}

interface Props {
  adminUid: string;
  users: UserProfile[];
  roleAssignments: RoleAssignment[];
  organisations: Organisation[];
  batches: TagBatch[];
  allPublicTags: PublicTag[];
  allPrivateMap: Record<string, PrivateTag>;
  allGuardians: Guardian[];
  onRefresh: () => Promise<void>;
  onPreviewTagInFinder: (tag: PublicTag) => void;
  onNavigateToTagLookup?: () => void;
  onNavigateToOrganisations?: () => void;
  onNotify: (msg: string) => void;
}

const PERSONA_TAG_META: Record<PersonaTagKey, { label: string; className: string }> = {
  single_owner: {
    label: 'Single Owner',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
  },
  family_owner: {
    label: 'Family Owner',
    className: 'bg-teal-50 text-teal-800 border-teal-200',
  },
  society: {
    label: 'Society',
    className: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  },
  school: {
    label: 'School',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
};

function PersonaTagBadge({ tagKey, count }: { tagKey: PersonaTagKey; count?: number }) {
  const meta = PERSONA_TAG_META[tagKey];
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium border rounded-md whitespace-nowrap ${meta.className}`}
    >
      <span>{meta.label}</span>
      {count !== undefined && count > 1 && (
        <span className="font-mono text-[10px] opacity-80 tabular-nums">×{count}</span>
      )}
    </span>
  );
}

function safeCopyText(text: string, onDone: (ok: boolean) => void) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard
      .writeText(text)
      .then(() => onDone(true))
      .catch(() => onDone(false));
    return;
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    onDone(ok);
  } catch {
    onDone(false);
  }
}

function formatExpiryLabel(expiryIso: string): { text: string; className: string } {
  const delta = getExpiryDaysDelta(expiryIso);
  if (delta === null) return { text: 'Not set', className: 'text-slate-400' };
  if (delta < 0) return { text: `${Math.abs(delta)}d overdue`, className: 'text-red-700 font-medium' };
  if (delta === 0) return { text: 'Due today', className: 'text-amber-700 font-medium' };
  if (delta <= 30) return { text: `in ${delta}d`, className: 'text-amber-700' };
  return { text: expiryIso.slice(0, 10), className: 'text-slate-600' };
}

export function UserRoleAccess({
  adminUid,
  users,
  roleAssignments,
  organisations,
  batches,
  allPublicTags,
  allPrivateMap,
  allGuardians,
  onRefresh,
  onPreviewTagInFinder,
  onNavigateToTagLookup,
  onNavigateToOrganisations,
  onNotify,
}: Props) {
  const [activeTab, setActiveTab] = useState<PersonaTab>('all');
  const [search, setSearch] = useState('');
  const [secondaryFilter, setSecondaryFilter] = useState<SecondaryFilter>('all');
  const [sortKey, setSortKey] = useState<NonNullable<ColumnDef['sortKey']>>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);

  // Column customization (show/hide + drag/button reorder) persisted in localStorage
  const [tablePrefs, setTablePrefs] = useState<TablePrefs>(loadTablePrefs);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [dragColId, setDragColId] = useState<ColumnId | null>(null);
  const [dragOverColId, setDragOverColId] = useState<ColumnId | null>(null);

  // Inspector overlay state (75% viewport)
  const [inspectedEmail, setInspectedEmail] = useState<string | null>(null);
  const [overlayTab, setOverlayTab] = useState<OverlayTab>('access');
  const [draftOverride, setDraftOverride] = useState<PersonaOverride>('auto');
  const [draftOrgIds, setDraftOrgIds] = useState<string[]>([]);
  const [draftNote, setDraftNote] = useState('');
  const [savingInspector, setSavingInspector] = useState(false);
  const [inspectorError, setInspectorError] = useState('');
  const [confirmRemovePreAuth, setConfirmRemovePreAuth] = useState(false);

  // Tag detail interactions inside User Inspector overlay
  const [tagSearch, setTagSearch] = useState('');
  const [tagStatusFilter, setTagStatusFilter] = useState<'all' | TagStatus>('all');
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});
  const [busyTagToken, setBusyTagToken] = useState<string | null>(null);
  const [confirmRevokeToken, setConfirmRevokeToken] = useState<string | null>(null);

  // Pre-authorize overlay state (75% viewport)
  const [preAuthOpen, setPreAuthOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newOverride, setNewOverride] = useState<PersonaOverride>('auto');
  const [newOrgIds, setNewOrgIds] = useState<string[]>([]);
  const [newNote, setNewNote] = useState('');
  const [savingPreAuth, setSavingPreAuth] = useState(false);
  const [preAuthError, setPreAuthError] = useState('');

  // Row overflow menu & inline unassign confirm modal (75% viewport standard)
  const [openMenuEmail, setOpenMenuEmail] = useState<string | null>(null);
  const [unassignConfirm, setUnassignConfirm] = useState<{
    entry: DirectoryEntry;
    org: Organisation;
  } | null>(null);
  const [unassignBusy, setUnassignBusy] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(tablePrefs));
    } catch {
      // Ignore storage quota/privacy restrictions
    }
  }, [tablePrefs]);

  const colDefMap = useMemo(() => new Map(COLUMN_DEFS.map((c) => [c.id, c])), []);
  const hiddenSet = useMemo(() => new Set(tablePrefs.hidden), [tablePrefs.hidden]);
  const visibleColumns = useMemo(
    () =>
      tablePrefs.order
        .filter((id) => !hiddenSet.has(id))
        .map((id) => colDefMap.get(id))
        .filter((c): c is ColumnDef => Boolean(c)),
    [tablePrefs.order, hiddenSet, colDefMap],
  );

  const orgMap = useMemo(() => new Map(organisations.map((o) => [o.orgId, o])), [organisations]);
  const batchMap = useMemo(() => new Map(batches.map((b) => [b.batchId, b])), [batches]);

  // Build unified directory entries including full tag & guardian arrays
  const directoryEntries = useMemo<DirectoryEntry[]>(() => {
    const assignmentByEmail = new Map(roleAssignments.map((r) => [r.email.toLowerCase(), r]));
    const userByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));

    const tagsByUid = new Map<string, PublicTag[]>();
    for (const t of allPublicTags) {
      if (!t.ownerId) continue;
      const list = tagsByUid.get(t.ownerId) || [];
      list.push(t);
      tagsByUid.set(t.ownerId, list);
    }

    const guardiansByUid = new Map<string, Guardian[]>();
    for (const g of allGuardians) {
      if (!g.ownerId) continue;
      const list = guardiansByUid.get(g.ownerId) || [];
      list.push(g);
      guardiansByUid.set(g.ownerId, list);
    }

    const emailSet = new Set<string>([
      ADMIN_EMAIL,
      ...users.map((u) => u.email.trim().toLowerCase()).filter(Boolean),
      ...roleAssignments.map((r) => r.email.trim().toLowerCase()).filter(Boolean),
    ]);
    for (const org of organisations) {
      for (const em of resolveOrgAdminEmails(org)) {
        if (em && em.includes('@')) emailSet.add(em);
      }
    }

    return Array.from(emailSet).map((em) => {
      const prof = userByEmail.get(em);
      const assignment = assignmentByEmail.get(em);
      const isLockedSuperAdmin = isSuperAdminEmail(em);
      const userTags = prof?.uid ? tagsByUid.get(prof.uid) || [] : [];
      const userGuardians = (prof?.uid ? guardiansByUid.get(prof.uid) || [] : [])
        .slice()
        .sort((a, b) => a.priority - b.priority);
      const childTagCount = userTags.filter((t) => t.category === 'child').length;

      const reasons: string[] = [];
      if (userTags.length >= 2) reasons.push(`${userTags.length} tags`);
      if (childTagCount > 0) reasons.push(`${childTagCount} child tag${childTagCount === 1 ? '' : 's'}`);
      if (userGuardians.length > 0) {
        reasons.push(`${userGuardians.length} guardian${userGuardians.length === 1 ? '' : 's'}`);
      }

      const autoPersona: PersonalPersona = reasons.length > 0 ? 'family_owner' : 'single_owner';
      const autoReason =
        reasons.length > 0
          ? `Auto: ${reasons.join(', ')}`
          : userTags.length === 1
            ? 'Auto: 1 personal tag, 0 guardians'
            : 'Auto: no family tags or guardians yet';

      const personaOverride: PersonaOverride = assignment?.personaOverride || 'auto';
      const effectivePersonalPersona: PersonalPersona =
        personaOverride === 'auto' ? autoPersona : personaOverride;
      const isManualOverride = personaOverride !== 'auto';

      const managedOrgIds = resolveUserManagedOrgIds(em, prof, assignment, organisations);
      const managedOrgs = managedOrgIds
        .map((id) => orgMap.get(id))
        .filter((o): o is Organisation => Boolean(o));
      const societyOrgs = managedOrgs.filter((o) => o.orgType === 'rwa');
      const schoolOrgs = managedOrgs.filter((o) => o.orgType === 'school');
      const dealerOrgs = managedOrgs.filter((o) => o.orgType === 'dealer');
      const isSocietyAdmin = societyOrgs.length > 0;
      const isSchoolAdmin = schoolOrgs.length > 0;

      const personaTags: PersonaTagKey[] = [effectivePersonalPersona];
      if (isSocietyAdmin) personaTags.push('society');
      if (isSchoolAdmin) personaTags.push('school');

      const updatedAtMs = Math.max(
        assignment?.updatedAt?.toMillis() ?? 0,
        prof?.updatedAt?.toMillis() ?? 0,
        prof?.createdAt?.toMillis() ?? 0,
      );

      return {
        email: em,
        displayName: prof?.displayName || em.split('@')[0],
        profile: prof,
        assignment,
        isLockedSuperAdmin,
        isPendingSignIn: !prof && !isLockedSuperAdmin,
        userTags: userTags.slice().sort((a, b) => a.tagCode.localeCompare(b.tagCode)),
        userGuardians,
        tagCount: userTags.length,
        childTagCount,
        guardianCount: userGuardians.length,
        autoPersona,
        autoReason,
        personaOverride,
        effectivePersonalPersona,
        isManualOverride,
        managedOrgIds,
        managedOrgs,
        societyOrgs,
        schoolOrgs,
        dealerOrgs,
        isSocietyAdmin,
        isSchoolAdmin,
        isDualRole: managedOrgs.length > 0,
        personaTags,
        updatedAtMs,
      };
    });
  }, [users, roleAssignments, organisations, orgMap, allPublicTags, allGuardians]);

  const tabCounts = useMemo(() => {
    let singleOwner = 0;
    let familyOwner = 0;
    let society = 0;
    let school = 0;
    for (const e of directoryEntries) {
      if (e.effectivePersonalPersona === 'single_owner') singleOwner += 1;
      if (e.effectivePersonalPersona === 'family_owner') familyOwner += 1;
      if (e.isSocietyAdmin) society += 1;
      if (e.isSchoolAdmin) school += 1;
    }
    return {
      all: directoryEntries.length,
      single_owner: singleOwner,
      family_owner: familyOwner,
      society,
      school,
    };
  }, [directoryEntries]);

  const societies = useMemo(
    () => organisations.filter((o) => o.orgType === 'rwa').sort((a, b) => a.name.localeCompare(b.name)),
    [organisations],
  );
  const schools = useMemo(
    () => organisations.filter((o) => o.orgType === 'school').sort((a, b) => a.name.localeCompare(b.name)),
    [organisations],
  );
  const dealers = useMemo(
    () => organisations.filter((o) => o.orgType === 'dealer').sort((a, b) => a.name.localeCompare(b.name)),
    [organisations],
  );

  const orgAdminCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of directoryEntries) {
      for (const id of e.managedOrgIds) {
        map.set(id, (map.get(id) || 0) + 1);
      }
    }
    return map;
  }, [directoryEntries]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = directoryEntries.filter((e) => {
      if (activeTab === 'single_owner' && e.effectivePersonalPersona !== 'single_owner') return false;
      if (activeTab === 'family_owner' && e.effectivePersonalPersona !== 'family_owner') return false;
      if (activeTab === 'society' && !e.isSocietyAdmin) return false;
      if (activeTab === 'school' && !e.isSchoolAdmin) return false;

      if (secondaryFilter === 'dual_role' && !e.isDualRole) return false;
      if (secondaryFilter === 'pending' && !e.isPendingSignIn) return false;
      if (secondaryFilter === 'manual_override' && !e.isManualOverride) return false;
      if (secondaryFilter === 'with_tags' && e.tagCount === 0) return false;

      if (!q) return true;
      const orgMatch = e.managedOrgs.some(
        (o) =>
          o.name.toLowerCase().includes(q) ||
          o.city.toLowerCase().includes(q) ||
          o.orgId.toLowerCase().includes(q),
      );
      const personaMatch = e.personaTags.some((k) => PERSONA_TAG_META[k].label.toLowerCase().includes(q));
      const tagMatch = e.userTags.some(
        (t) =>
          t.tagCode.toLowerCase().includes(q) ||
          t.publicToken.toLowerCase().includes(q) ||
          t.displayTitle.toLowerCase().includes(q),
      );
      return (
        e.displayName.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        (e.profile?.phone || '').toLowerCase().includes(q) ||
        (e.assignment?.note || '').toLowerCase().includes(q) ||
        orgMatch ||
        personaMatch ||
        tagMatch
      );
    });

    list.sort((a, b) => {
      if (a.isLockedSuperAdmin !== b.isLockedSuperAdmin) return a.isLockedSuperAdmin ? -1 : 1;
      const dir = sortDir === 'asc' ? 1 : -1;
      if (sortKey === 'tagsCount') return (a.tagCount - b.tagCount) * dir || a.displayName.localeCompare(b.displayName);
      if (sortKey === 'childTags') return (a.childTagCount - b.childTagCount) * dir || a.displayName.localeCompare(b.displayName);
      if (sortKey === 'guardiansCount') return (a.guardianCount - b.guardianCount) * dir || a.displayName.localeCompare(b.displayName);
      if (sortKey === 'totalOrgs') return (a.managedOrgs.length - b.managedOrgs.length) * dir || a.displayName.localeCompare(b.displayName);
      if (sortKey === 'updatedAt') return (a.updatedAtMs - b.updatedAtMs) * dir || a.displayName.localeCompare(b.displayName);
      return a.displayName.localeCompare(b.displayName) * dir;
    });

    return list;
  }, [directoryEntries, activeTab, secondaryFilter, search, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredEntries.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedEntries = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredEntries.slice(start, start + pageSize);
  }, [filteredEntries, safePage, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [activeTab, secondaryFilter, search, sortKey, sortDir, pageSize]);

  useEffect(() => {
    if (!openMenuEmail) return;
    const close = () => setOpenMenuEmail(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenuEmail]);

  const inspectedEntry = useMemo(
    () => (inspectedEmail ? directoryEntries.find((e) => e.email === inspectedEmail) || null : null),
    [inspectedEmail, directoryEntries],
  );

  const openInspector = (entry: DirectoryEntry, initialTab: OverlayTab = 'access') => {
    setInspectedEmail(entry.email);
    setOverlayTab(initialTab);
    setDraftOverride(entry.personaOverride);
    setDraftOrgIds([...entry.managedOrgIds]);
    setDraftNote(entry.assignment?.note || '');
    setInspectorError('');
    setConfirmRemovePreAuth(false);
    setTagSearch('');
    setTagStatusFilter('all');
    setRevealedPins({});
    setConfirmRevokeToken(null);
    setOpenMenuEmail(null);
  };

  const closeInspector = () => {
    setInspectedEmail(null);
    setInspectorError('');
    setConfirmRemovePreAuth(false);
    setConfirmRevokeToken(null);
  };

  // Column actions
  const toggleColumnVisibility = (id: ColumnId) => {
    const def = colDefMap.get(id);
    if (def?.locked) return;
    setTablePrefs((prev) => ({
      ...prev,
      hidden: prev.hidden.includes(id)
        ? prev.hidden.filter((item) => item !== id)
        : [...prev.hidden, id],
    }));
  };

  const moveColumnOrder = (id: ColumnId, direction: -1 | 1) => {
    setTablePrefs((prev) => {
      const idx = prev.order.indexOf(id);
      if (idx === -1) return prev;
      const target = idx + direction;
      if (target < 0 || target >= prev.order.length) return prev;
      const next = [...prev.order];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, order: next };
    });
  };

  const reorderColumnsByDrop = (fromId: ColumnId, toId: ColumnId) => {
    if (fromId === toId) return;
    setTablePrefs((prev) => {
      const fromIdx = prev.order.indexOf(fromId);
      const toIdx = prev.order.indexOf(toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev.order];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return { ...prev, order: next };
    });
  };

  const handleSortHeader = (key: NonNullable<ColumnDef['sortKey']>) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const hasUnsavedChanges = useMemo(() => {
    if (!inspectedEntry || inspectedEntry.isLockedSuperAdmin) return false;
    if (draftOverride !== inspectedEntry.personaOverride) return true;
    if (draftNote.trim() !== (inspectedEntry.assignment?.note || '').trim()) return true;
    const origSet = new Set(inspectedEntry.managedOrgIds);
    if (draftOrgIds.length !== origSet.size) return true;
    return draftOrgIds.some((id) => !origSet.has(id));
  }, [inspectedEntry, draftOverride, draftOrgIds, draftNote]);

  const removingLastB2bOrg = useMemo(() => {
    if (!inspectedEntry) return false;
    return inspectedEntry.managedOrgIds.length > 0 && draftOrgIds.length === 0;
  }, [inspectedEntry, draftOrgIds]);

  const toggleOrgCheckbox = (
    orgId: string,
    currentList: string[],
    setter: (next: string[]) => void,
  ) => {
    if (currentList.includes(orgId)) {
      setter(currentList.filter((id) => id !== orgId));
    } else {
      setter([...currentList, orgId]);
    }
  };

  const handleSaveInspector = async () => {
    if (!inspectedEntry || inspectedEntry.isLockedSuperAdmin) return;
    setSavingInspector(true);
    setInspectorError('');
    try {
      await updateUserPersonaAndB2bAccess({
        adminUid,
        targetEmail: inspectedEntry.email,
        targetUid: inspectedEntry.profile?.uid,
        managedOrgIds: draftOrgIds,
        personaOverride: draftOverride,
        note: draftNote.trim() || undefined,
        allOrganisations: organisations,
        previousOrgIds: inspectedEntry.managedOrgIds,
      });
      await onRefresh();
      onNotify(
        `Saved access for ${inspectedEntry.email} (${
          draftOrgIds.length > 0 ? `${draftOrgIds.length} B2B org${draftOrgIds.length === 1 ? '' : 's'} checked` : 'personal access only'
        }).`,
      );
    } catch (err) {
      setInspectorError(err instanceof Error ? err.message : 'Unable to save access changes.');
    } finally {
      setSavingInspector(false);
    }
  };

  const handleQuickPersonaSet = async (entry: DirectoryEntry, nextOverride: PersonaOverride) => {
    setOpenMenuEmail(null);
    if (entry.isLockedSuperAdmin) return;
    try {
      await updateUserPersonaAndB2bAccess({
        adminUid,
        targetEmail: entry.email,
        targetUid: entry.profile?.uid,
        managedOrgIds: entry.managedOrgIds,
        personaOverride: nextOverride,
        note: entry.assignment?.note || undefined,
        allOrganisations: organisations,
        previousOrgIds: entry.managedOrgIds,
      });
      await onRefresh();
      const label =
        nextOverride === 'auto'
          ? 'Auto-detect'
          : nextOverride === 'family_owner'
            ? 'Family Owner'
            : 'Single Owner';
      onNotify(`Set persona tag for ${entry.displayName} to ${label}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update persona tag.');
    }
  };

  const handleConfirmUnassignOrg = async () => {
    if (!unassignConfirm) return;
    setUnassignBusy(true);
    try {
      const { entry, org } = unassignConfirm;
      const remainingIds = entry.managedOrgIds.filter((id) => id !== org.orgId);
      await updateUserPersonaAndB2bAccess({
        adminUid,
        targetEmail: entry.email,
        targetUid: entry.profile?.uid,
        managedOrgIds: remainingIds,
        personaOverride: entry.personaOverride,
        note: entry.assignment?.note || undefined,
        allOrganisations: organisations,
        previousOrgIds: entry.managedOrgIds,
      });
      await onRefresh();
      setUnassignConfirm(null);
      onNotify(
        `Unassigned ${entry.displayName} from ${org.name}. Personal Owner/Family access remains locked and active.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to unassign organisation.');
    } finally {
      setUnassignBusy(false);
    }
  };

  const handleRemovePreAuth = async () => {
    if (!inspectedEntry?.assignment || !inspectedEntry.isPendingSignIn) return;
    setSavingInspector(true);
    setInspectorError('');
    try {
      await deleteRoleAssignmentByAdmin(
        inspectedEntry.assignment.emailKey,
        inspectedEntry.email,
        organisations,
        adminUid,
      );
      await onRefresh();
      closeInspector();
      onNotify(`Removed pre-authorized access rule for ${inspectedEntry.email}.`);
    } catch (err) {
      setInspectorError(err instanceof Error ? err.message : 'Unable to remove pre-authorization.');
    } finally {
      setSavingInspector(false);
    }
  };

  const handleCreatePreAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setPreAuthError('');
    const cleanEmail = newEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setPreAuthError('Enter a valid Google email address.');
      return;
    }
    if (isSuperAdminEmail(cleanEmail)) {
      setPreAuthError('Super Admin role is permanently locked to mahishika.digital@gmail.com.');
      return;
    }
    setSavingPreAuth(true);
    try {
      const existing = directoryEntries.find((item) => item.email === cleanEmail);
      await updateUserPersonaAndB2bAccess({
        adminUid,
        targetEmail: cleanEmail,
        targetUid: existing?.profile?.uid,
        managedOrgIds: newOrgIds,
        personaOverride: newOverride,
        note: newNote.trim() || undefined,
        allOrganisations: organisations,
        previousOrgIds: existing?.managedOrgIds || [],
      });
      await onRefresh();
      setPreAuthOpen(false);
      setNewEmail('');
      setNewOverride('auto');
      setNewOrgIds([]);
      setNewNote('');
      onNotify(
        `Saved access for ${cleanEmail}${
          newOrgIds.length > 0 ? ` with ${newOrgIds.length} B2B org checkbox${newOrgIds.length === 1 ? '' : 'es'}` : ''
        }.`,
      );
    } catch (err) {
      setPreAuthError(err instanceof Error ? err.message : 'Unable to pre-authorize email.');
    } finally {
      setSavingPreAuth(false);
    }
  };

  // Tag actions inside User Inspector overlay
  const handleTagAction = async (
    tag: PublicTag,
    action: 'renew' | 'grace30' | 'pause' | 'resume' | 'lost_mode' | 'revoke',
  ) => {
    setBusyTagToken(tag.publicToken);
    try {
      if (action === 'renew') {
        await adminRenewTagOneYear(tag);
        onNotify(`Renewed ${tag.tagCode} for 1 year.`);
      } else if (action === 'grace30') {
        await adminExtendGrace30Days(tag);
        onNotify(`Extended grace period by 30 days on ${tag.tagCode}.`);
      } else if (action === 'pause') {
        await adminUpdateTagStatus(tag, 'paused');
        onNotify(`Paused ${tag.tagCode}.`);
      } else if (action === 'resume') {
        await adminUpdateTagStatus(tag, 'active');
        onNotify(`Reactivated ${tag.tagCode}.`);
      } else if (action === 'lost_mode') {
        await adminUpdateTagStatus(tag, 'lost_mode');
        onNotify(`Enabled Lost Mode on ${tag.tagCode}.`);
      } else if (action === 'revoke') {
        await adminUpdateTagStatus(tag, 'revoked');
        setConfirmRevokeToken(null);
        onNotify(`Revoked ${tag.tagCode}.`);
      }
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Tag action failed.');
    } finally {
      setBusyTagToken(null);
    }
  };

  const filteredOverlayTags = useMemo(() => {
    if (!inspectedEntry) return [];
    const q = tagSearch.trim().toLowerCase();
    return inspectedEntry.userTags.filter((t) => {
      if (tagStatusFilter !== 'all' && t.status !== tagStatusFilter) return false;
      if (!q) return true;
      const priv = allPrivateMap[t.publicToken];
      return (
        t.tagCode.toLowerCase().includes(q) ||
        t.publicToken.toLowerCase().includes(q) ||
        t.displayTitle.toLowerCase().includes(q) ||
        (priv?.privateLabel || '').toLowerCase().includes(q) ||
        (priv?.unitAlias || '').toLowerCase().includes(q)
      );
    });
  }, [inspectedEntry, tagSearch, tagStatusFilter, allPrivateMap]);

  const dualRoleCount = useMemo(
    () => directoryEntries.filter((e) => e.isDualRole).length,
    [directoryEntries],
  );
  const hasActiveFilters = secondaryFilter !== 'all' || search.trim().length > 0;

  const tabs: { id: PersonaTab; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: tabCounts.all },
    { id: 'single_owner', label: 'Single Owner', count: tabCounts.single_owner },
    { id: 'family_owner', label: 'Family Owner', count: tabCounts.family_owner },
    { id: 'society', label: 'Society', count: tabCounts.society },
    { id: 'school', label: 'School', count: tabCounts.school },
  ];

  const renderOrgChecklist = (
    list: Organisation[],
    title: string,
    icon: typeof Building2,
    selectedIds: string[],
    onToggle: (orgId: string) => void,
    badgeKey?: 'society' | 'school',
  ) => {
    const Icon = icon;
    if (list.length === 0) {
      return (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Icon className="w-3.5 h-3.5 text-slate-500" />
              {title}
            </span>
            <span className="font-mono text-[11px] text-slate-500">0 available</span>
          </div>
          <div className="px-3.5 py-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-600">
            No {title.toLowerCase()} onboarded yet.{' '}
            {onNavigateToOrganisations && (
              <button
                type="button"
                onClick={() => {
                  closeInspector();
                  setPreAuthOpen(false);
                  onNavigateToOrganisations();
                }}
                className="font-semibold text-teal-700 hover:underline"
              >
                Add under B2B Partners
              </button>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
            <Icon className="w-3.5 h-3.5 text-slate-500" />
            {title}
          </span>
          {badgeKey && <PersonaTagBadge tagKey={badgeKey} />}
        </div>
        <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 bg-white overflow-hidden">
          {list.map((org) => {
            const checked = selectedIds.includes(org.orgId);
            const adminCount = orgAdminCounts.get(org.orgId) || 0;
            return (
              <label
                key={org.orgId}
                className={`flex items-start gap-3 px-3.5 py-2.5 min-h-[48px] cursor-pointer transition-colors ${
                  checked ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onToggle(org.orgId)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700 accent-teal-700 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 truncate">{org.name}</span>
                    {checked && (
                      <span className="text-[11px] font-semibold text-teal-700 shrink-0">Admin</span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span>{org.city}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{org.orgId}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {adminCount} admin{adminCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              </label>
            );
          })}
        </div>
      </div>
    );
  };

  const renderCell = (entry: DirectoryEntry, colId: ColumnId) => {
    switch (colId) {
      case 'user':
        return (
          <button
            type="button"
            onClick={() => openInspector(entry, 'access')}
            className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded max-w-[260px]"
          >
            <div className="text-[13px] font-semibold text-slate-900 hover:text-teal-700 truncate transition-colors">
              {entry.displayName}
            </div>
            <div className="font-mono text-[11px] text-slate-500 truncate mt-0.5">
              {entry.email}
            </div>
          </button>
        );
      case 'personaTags':
        return (
          <div className="flex flex-wrap items-center gap-1">
            {entry.isLockedSuperAdmin ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border bg-teal-700 text-white border-teal-700 whitespace-nowrap">
                <ShieldCheck className="w-3 h-3" />
                Super Admin
              </span>
            ) : (
              <>
                <PersonaTagBadge tagKey={entry.effectivePersonalPersona} />
                {entry.isSocietyAdmin && (
                  <PersonaTagBadge tagKey="society" count={entry.societyOrgs.length} />
                )}
                {entry.isSchoolAdmin && (
                  <PersonaTagBadge tagKey="school" count={entry.schoolOrgs.length} />
                )}
              </>
            )}
          </div>
        );
      case 'baseAccess':
        return (
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-700 whitespace-nowrap">
            <Lock className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            {entry.isLockedSuperAdmin ? 'Platform Locked' : 'Owner Locked'}
          </span>
        );
      case 'tagsCount':
        return (
          <button
            type="button"
            onClick={() => openInspector(entry, 'tags')}
            className={`font-mono text-xs tabular-nums whitespace-nowrap hover:underline ${
              entry.tagCount > 0 ? 'font-semibold text-teal-700' : 'text-slate-400'
            }`}
          >
            {entry.tagCount} {entry.tagCount === 1 ? 'tag' : 'tags'}
          </button>
        );
      case 'childTags':
        return (
          <span className={`font-mono text-xs tabular-nums ${entry.childTagCount > 0 ? 'text-slate-900 font-medium' : 'text-slate-400'}`}>
            {entry.childTagCount}
          </span>
        );
      case 'guardiansCount':
        return (
          <button
            type="button"
            onClick={() => openInspector(entry, 'guardians')}
            className={`font-mono text-xs tabular-nums whitespace-nowrap hover:underline ${
              entry.guardianCount > 0 ? 'font-medium text-slate-800' : 'text-slate-400'
            }`}
          >
            {entry.guardianCount}
          </button>
        );
      case 'societies':
        if (entry.isLockedSuperAdmin) return <span className="text-xs text-slate-500">All</span>;
        if (entry.societyOrgs.length === 0) return <span className="text-xs text-slate-400">—</span>;
        return (
          <div className="space-y-0.5 max-w-[210px]">
            {entry.societyOrgs.slice(0, 2).map((o) => (
              <div key={o.orgId} className="text-xs text-slate-800 truncate" title={`${o.name} · ${o.city}`}>
                {o.name}
              </div>
            ))}
            {entry.societyOrgs.length > 2 && (
              <div className="font-mono text-[11px] text-teal-700">+{entry.societyOrgs.length - 2} more</div>
            )}
          </div>
        );
      case 'schools':
        if (entry.isLockedSuperAdmin) return <span className="text-xs text-slate-500">All</span>;
        if (entry.schoolOrgs.length === 0) return <span className="text-xs text-slate-400">—</span>;
        return (
          <div className="space-y-0.5 max-w-[210px]">
            {entry.schoolOrgs.slice(0, 2).map((o) => (
              <div key={o.orgId} className="text-xs text-slate-800 truncate" title={`${o.name} · ${o.city}`}>
                {o.name}
              </div>
            ))}
            {entry.schoolOrgs.length > 2 && (
              <div className="font-mono text-[11px] text-teal-700">+{entry.schoolOrgs.length - 2} more</div>
            )}
          </div>
        );
      case 'totalOrgs':
        return (
          <span className={`font-mono text-xs tabular-nums ${entry.managedOrgs.length > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'}`}>
            {entry.isLockedSuperAdmin ? 'All' : entry.managedOrgs.length}
          </span>
        );
      case 'state':
        return (
          <div className="text-xs whitespace-nowrap">
            {entry.isLockedSuperAdmin ? (
              <span className="font-medium text-teal-700">Active</span>
            ) : entry.isPendingSignIn ? (
              <span className="font-medium text-amber-700">Pre-authorized</span>
            ) : (
              <span className="text-slate-800">Signed in</span>
            )}
            {!entry.isLockedSuperAdmin && entry.isManualOverride && (
              <span className="text-amber-700 text-[11px] block">Manual tag</span>
            )}
            {!entry.isLockedSuperAdmin && !entry.isManualOverride && entry.isDualRole && (
              <span className="text-teal-700 text-[11px] block">Dual-role</span>
            )}
          </div>
        );
      case 'phone':
        return (
          <span className="font-mono text-xs text-slate-700 whitespace-nowrap">
            {entry.profile?.phone || '—'}
          </span>
        );
      case 'preferredLang':
        return (
          <span className="font-mono text-xs uppercase text-slate-700">
            {entry.profile?.preferredLang || '—'}
          </span>
        );
      case 'note':
        return (
          <span className="text-xs text-slate-600 block max-w-[220px] truncate" title={entry.assignment?.note || ''}>
            {entry.assignment?.note || '—'}
          </span>
        );
      case 'updatedAt':
        return (
          <span className="font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
            {entry.updatedAtMs > 0
              ? formatShortDateTime(entry.assignment?.updatedAt || entry.profile?.updatedAt || null)
              : '—'}
          </span>
        );
      case 'actions': {
        const primaryTabOrg =
          activeTab === 'society'
            ? entry.societyOrgs[0]
            : activeTab === 'school'
              ? entry.schoolOrgs[0]
              : entry.managedOrgs[0];
        return (
          <div className="inline-flex items-center justify-end gap-1 relative w-full">
            <button
              type="button"
              onClick={() => openInspector(entry, 'tags')}
              className="min-h-[32px] px-2.5 rounded-md text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 whitespace-nowrap"
            >
              Tags ({entry.tagCount})
            </button>
            <button
              type="button"
              onClick={() => openInspector(entry, 'access')}
              className="min-h-[32px] px-2.5 rounded-md text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 whitespace-nowrap"
            >
              {entry.isLockedSuperAdmin ? 'View' : 'Manage'}
            </button>
            {!entry.isLockedSuperAdmin && (
              <div className="relative">
                <button
                  type="button"
                  aria-label={`More actions for ${entry.email}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenMenuEmail((prev) => (prev === entry.email ? null : entry.email));
                  }}
                  className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {openMenuEmail === entry.email && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="absolute right-0 top-full mt-1 w-56 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40 text-left"
                  >
                    <button
                      type="button"
                      onClick={() => openInspector(entry, 'access')}
                      className="w-full px-3.5 py-2 text-xs text-slate-800 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Users className="w-3.5 h-3.5 text-teal-700" />
                      Manage B2B checkboxes
                    </button>
                    <button
                      type="button"
                      onClick={() => openInspector(entry, 'tags')}
                      className="w-full px-3.5 py-2 text-xs text-slate-800 hover:bg-slate-50 flex items-center gap-2"
                    >
                      <Tag className="w-3.5 h-3.5 text-slate-500" />
                      Inspect {entry.tagCount} tag{entry.tagCount === 1 ? '' : 's'}
                    </button>
                    <div className="my-1 border-t border-slate-100" />
                    <div className="px-3.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Persona Tag
                    </div>
                    {(
                      [
                        { id: 'auto', label: 'Auto-detect' },
                        { id: 'single_owner', label: 'Set Single Owner' },
                        { id: 'family_owner', label: 'Set Family Owner' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleQuickPersonaSet(entry, opt.id)}
                        className="w-full px-3.5 py-1.5 text-xs text-slate-700 hover:bg-slate-50 flex items-center justify-between"
                      >
                        <span>{opt.label}</span>
                        {entry.personaOverride === opt.id && (
                          <Check className="w-3.5 h-3.5 text-teal-700" />
                        )}
                      </button>
                    ))}
                    {(activeTab === 'society' || activeTab === 'school') && primaryTabOrg && (
                      <>
                        <div className="my-1 border-t border-slate-100" />
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuEmail(null);
                            setUnassignConfirm({ entry, org: primaryTabOrg });
                          }}
                          className="w-full px-3.5 py-2 text-xs text-red-700 hover:bg-red-50 flex items-center gap-2"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span className="truncate">Unassign from {primaryTabOrg.name}</span>
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      }
    }
  };

  return (
    <div className="space-y-5">
      {/* App-Shell Header */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            User &amp; Role Access
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Personal Owner / Family access is permanently locked ON. Check one or more{' '}
            <span className="font-semibold text-indigo-800">Society</span> or{' '}
            <span className="font-semibold text-amber-800">School</span> boxes to grant additive B2B admin access.
          </p>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 mt-2">
            <span className="inline-flex items-center gap-1 font-medium text-teal-800">
              <Lock className="w-3.5 h-3.5" />
              Super Admin: <span className="font-mono text-[11px]">{ADMIN_EMAIL}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px] tabular-nums">{directoryEntries.length} accounts</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[11px] tabular-nums">{dualRoleCount} dual-role</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setNewEmail('');
            setNewOverride(
              activeTab === 'single_owner'
                ? 'single_owner'
                : activeTab === 'family_owner'
                  ? 'family_owner'
                  : 'auto',
            );
            setNewOrgIds([]);
            setNewNote('');
            setPreAuthError('');
            setPreAuthOpen(true);
          }}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 text-xs sm:text-[13px] font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <UserPlus className="w-4 h-4 shrink-0" />
          Pre-authorize Email
        </button>
      </div>

      {/* Unified Data Table Card (Matching App Shell) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Persona Tabs Row */}
        <div
          role="tablist"
          aria-label="Filter users by persona"
          className="px-4 pt-3 border-b border-slate-200 flex items-center gap-1 overflow-x-auto bg-slate-50/70"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] px-3.5 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? 'border-teal-700 text-teal-800 bg-white rounded-t-lg'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? 'text-teal-700' : 'text-slate-400'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Toolbar: Search, Filter, Sort, Columns (Show/Hide + Shuffle) */}
        <div className="p-3 sm:p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center gap-2.5 bg-white">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, tag code, phone, society, school, or persona…"
              className="w-full h-10 pl-9 pr-8 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Filter account state"
              value={secondaryFilter}
              onChange={(e) => setSecondaryFilter(e.target.value as SecondaryFilter)}
              className="h-10 px-3 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
            >
              <option value="all">All states</option>
              <option value="dual_role">Dual-role (Owner + B2B)</option>
              <option value="pending">Pending first sign-in</option>
              <option value="manual_override">Manual persona tag</option>
              <option value="with_tags">Has tags</option>
            </select>

            <button
              type="button"
              onClick={() => setColumnsOpen((v) => !v)}
              className={`h-10 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                columnsOpen
                  ? 'bg-teal-50 border-teal-300 text-teal-800'
                  : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Columns3 className="w-4 h-4" />
              Columns ({visibleColumns.length}/{COLUMN_DEFS.length})
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSecondaryFilter('all');
                }}
                className="h-10 px-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Real Scrollable Data Table on BOTH Desktop and Mobile */}
        {filteredEntries.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <h3 className="font-display text-sm font-semibold text-slate-900">
              No accounts match this view
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Clear your search or switch persona tabs to inspect all users and pre-authorized emails.
            </p>
            {activeTab !== 'all' && (
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className="mt-2 min-h-[38px] px-4 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
              >
                View All ({tabCounts.all})
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {visibleColumns.map((col) => {
                    const isSorted = col.sortKey && sortKey === col.sortKey;
                    const isDragTarget = dragOverColId === col.id && dragColId !== col.id;
                    return (
                      <th
                        key={col.id}
                        draggable={!col.stickyLeft}
                        onDragStart={() => {
                          if (!col.stickyLeft) setDragColId(col.id);
                        }}
                        onDragOver={(e) => {
                          if (dragColId && !col.stickyLeft) {
                            e.preventDefault();
                            setDragOverColId(col.id);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverColId === col.id) setDragOverColId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragColId && !col.stickyLeft) {
                            reorderColumnsByDrop(dragColId, col.id);
                          }
                          setDragColId(null);
                          setDragOverColId(null);
                        }}
                        onDragEnd={() => {
                          setDragColId(null);
                          setDragOverColId(null);
                        }}
                        className={`py-2.5 px-3.5 whitespace-nowrap select-none ${col.minWidth} ${
                          col.stickyLeft
                            ? 'sticky left-0 z-20 bg-slate-50 border-r border-slate-200 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.06)]'
                            : 'cursor-grab active:cursor-grabbing'
                        } ${col.id === 'actions' ? 'text-right' : ''} ${
                          isDragTarget ? 'border-l-2 border-l-teal-600 bg-teal-50/70' : ''
                        }`}
                      >
                        <div className={`inline-flex items-center gap-1 ${col.id === 'actions' ? 'justify-end w-full' : ''}`}>
                          {!col.stickyLeft && col.id !== 'actions' && (
                            <GripVertical className="w-3 h-3 text-slate-300 shrink-0" />
                          )}
                          {col.sortKey ? (
                            <button
                              type="button"
                              onClick={() => handleSortHeader(col.sortKey!)}
                              className="inline-flex items-center gap-1 hover:text-slate-900 uppercase"
                            >
                              <span>{col.label}</span>
                              {isSorted ? (
                                sortDir === 'asc' ? (
                                  <ArrowUp className="w-3 h-3 text-teal-700" />
                                ) : (
                                  <ArrowDown className="w-3 h-3 text-teal-700" />
                                )
                              ) : (
                                <ArrowUpDown className="w-3 h-3 text-slate-300" />
                              )}
                            </button>
                          ) : (
                            <span>{col.label}</span>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {paginatedEntries.map((entry) => (
                  <tr
                    key={entry.email}
                    className="group hover:bg-slate-50/80 transition-colors"
                  >
                    {visibleColumns.map((col) => (
                      <td
                        key={col.id}
                        className={`py-2.5 px-3.5 align-middle ${col.minWidth} ${
                          col.stickyLeft
                            ? 'sticky left-0 z-10 bg-white group-hover:bg-slate-50 border-r border-slate-100 shadow-[2px_0_4px_-2px_rgba(15,23,42,0.05)]'
                            : ''
                        } ${col.id === 'actions' ? 'text-right' : ''}`}
                      >
                        {renderCell(entry, col.id)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {filteredEntries.length > 0 && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono text-[11px] tabular-nums">
                Showing {(safePage - 1) * pageSize + 1}–
                {Math.min(safePage * pageSize, filteredEntries.length)} of {filteredEntries.length}
              </span>
              <span className="text-[11px] text-slate-400 hidden sm:inline">
                Drag column headers to reorder · Swipe horizontally for all columns
              </span>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-8 px-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[34px] px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 disabled:opacity-40 inline-flex items-center gap-1 hover:bg-slate-50"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <span className="font-mono text-[11px] tabular-nums px-1">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-[34px] px-2.5 rounded-md border border-slate-300 bg-white text-xs font-semibold text-slate-800 disabled:opacity-40 inline-flex items-center gap-1 hover:bg-slate-50"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* =====================================================================
          COLUMNS MANAGER OVERLAY (75% Viewport)
         ===================================================================== */}
      {columnsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setColumnsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Show, hide, and reorder columns"
            onClick={(e) => e.stopPropagation()}
            className="w-full h-[75vh] md:h-full md:w-[75vw] bg-white rounded-t-2xl md:rounded-none md:border-l border-slate-200 shadow-2xl flex flex-col"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Manage &amp; Reorder Columns
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Check columns to show or hide them, and use the arrows (or drag table headers) to shuffle column order. Preferences save automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setColumnsOpen(false)}
                aria-label="Close columns manager"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden max-w-3xl">
                {tablePrefs.order.map((colId, idx) => {
                  const def = colDefMap.get(colId);
                  if (!def) return null;
                  const visible = !hiddenSet.has(colId);
                  return (
                    <div
                      key={colId}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 bg-white hover:bg-slate-50"
                    >
                      <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer min-h-[36px]">
                        <input
                          type="checkbox"
                          checked={visible}
                          disabled={def.locked}
                          onChange={() => toggleColumnVisibility(colId)}
                          className="h-4 w-4 rounded border-slate-300 text-teal-700 accent-teal-700 disabled:opacity-50"
                        />
                        <span className="text-sm font-medium text-slate-900 truncate">
                          {def.label}
                        </span>
                        {def.locked && (
                          <span className="text-[11px] font-mono text-slate-400">Locked</span>
                        )}
                      </label>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveColumnOrder(colId, -1)}
                          aria-label={`Move ${def.label} earlier`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === tablePrefs.order.length - 1}
                          onClick={() => moveColumnOrder(colId, 1)}
                          aria-label={`Move ${def.label} later`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTablePrefs((prev) => ({ ...prev, hidden: [] }))}
                  className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Show all columns
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTablePrefs({ order: DEFAULT_COLUMN_ORDER, hidden: DEFAULT_HIDDEN_COLUMNS })
                  }
                  className="min-h-[40px] px-3.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset defaults
                </button>
              </div>
              <button
                type="button"
                onClick={() => setColumnsOpen(false)}
                className="min-h-[40px] px-5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          USER ACCESS, TAGS & GUARDIANS INSPECTOR OVERLAY (75% Viewport)
         ===================================================================== */}
      {inspectedEntry && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={closeInspector}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`User access and tag details for ${inspectedEntry.email}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full h-[75vh] md:h-full md:w-[75vw] bg-slate-50 rounded-t-2xl md:rounded-none md:border-l border-slate-200 shadow-2xl flex flex-col"
          >
            {/* Header */}
            <div className="bg-white border-b border-slate-200 px-5 py-4 flex items-start justify-between gap-3 shrink-0 rounded-t-2xl md:rounded-none">
              <div className="min-w-0 space-y-1">
                <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                  {inspectedEntry.displayName}
                </h3>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-mono text-xs text-slate-600 break-all">
                    {inspectedEntry.email}
                  </span>
                  <button
                    type="button"
                    aria-label="Copy email"
                    onClick={() =>
                      safeCopyText(inspectedEntry.email, (ok) =>
                        onNotify(ok ? 'Email copied.' : 'Unable to copy email.'),
                      )
                    }
                    className="p-1 text-slate-400 hover:text-teal-700 rounded shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {inspectedEntry.profile?.phone && (
                    <>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-mono text-xs text-slate-500">
                        {inspectedEntry.profile.phone}
                      </span>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  {inspectedEntry.isLockedSuperAdmin ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-md border bg-teal-700 text-white border-teal-700">
                      <ShieldCheck className="w-3 h-3" />
                      Super Admin · Locked
                    </span>
                  ) : (
                    <>
                      <PersonaTagBadge tagKey={inspectedEntry.effectivePersonalPersona} />
                      {inspectedEntry.isSocietyAdmin && (
                        <PersonaTagBadge tagKey="society" count={inspectedEntry.societyOrgs.length} />
                      )}
                      {inspectedEntry.isSchoolAdmin && (
                        <PersonaTagBadge tagKey="school" count={inspectedEntry.schoolOrgs.length} />
                      )}
                    </>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={closeInspector}
                aria-label="Close user overlay"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Overlay Sub-Navigation Tabs */}
            <div className="bg-white border-b border-slate-200 px-5 flex items-center gap-1 overflow-x-auto shrink-0">
              {(
                [
                  { id: 'access', label: 'Access & Roles' },
                  { id: 'tags', label: 'Tags', count: inspectedEntry.tagCount },
                  { id: 'guardians', label: 'Guardians', count: inspectedEntry.guardianCount },
                ] as const
              ).map((tab) => {
                const active = overlayTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOverlayTab(tab.id)}
                    className={`min-h-[42px] px-3.5 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap border-b-2 transition-colors ${
                      active
                        ? 'border-teal-700 text-teal-800'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {'count' in tab && (
                      <span className={`font-mono text-[11px] tabular-nums ${active ? 'text-teal-700' : 'text-slate-400'}`}>
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Overlay Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {/* TAB 1: ACCESS & ROLES */}
              {overlayTab === 'access' && (
                <div className="max-w-4xl space-y-4">
                  <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                        <Lock className="w-4 h-4 text-teal-700" />
                        Personal Base Access (Permanently Locked)
                      </div>
                      <span className="font-mono text-[11px] font-semibold text-teal-700">
                        LOCKED · ON
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {inspectedEntry.isLockedSuperAdmin
                        ? 'Platform Super Admin permissions and personal Owner access are permanently locked to this email.'
                        : 'No admin can revoke or downgrade a user’s personal Owner / Family account. Checking Societies or Schools adds B2B workspaces to their switcher.'}
                    </p>
                  </div>

                  {!inspectedEntry.isLockedSuperAdmin && (
                    <>
                      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                        <div>
                          <div className="text-xs font-semibold text-slate-900">
                            Owner Persona Tag
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">{inspectedEntry.autoReason}</p>
                        </div>
                        <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg max-w-md">
                          {(
                            [
                              { id: 'auto', label: 'Auto-detect' },
                              { id: 'single_owner', label: 'Single Owner' },
                              { id: 'family_owner', label: 'Family Owner' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setDraftOverride(opt.id)}
                              className={`min-h-[36px] px-2 rounded-md text-xs font-semibold transition-colors ${
                                draftOverride === opt.id
                                  ? 'bg-white text-teal-800 shadow-xs border border-slate-200'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              B2B Partner Admin Checkboxes
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Select every Society or School this user should manage alongside their personal account.
                            </p>
                          </div>
                          <span className="font-mono text-[11px] font-semibold text-teal-700 shrink-0 tabular-nums">
                            {draftOrgIds.length} checked
                          </span>
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          {renderOrgChecklist(
                            societies,
                            'Societies (RWA)',
                            Building2,
                            draftOrgIds,
                            (orgId) => toggleOrgCheckbox(orgId, draftOrgIds, setDraftOrgIds),
                            'society',
                          )}
                          {renderOrgChecklist(
                            schools,
                            'Schools',
                            GraduationCap,
                            draftOrgIds,
                            (orgId) => toggleOrgCheckbox(orgId, draftOrgIds, setDraftOrgIds),
                            'school',
                          )}
                        </div>

                        {dealers.length > 0 &&
                          renderOrgChecklist(
                            dealers,
                            'Vehicle Dealers',
                            UserCheck,
                            draftOrgIds,
                            (orgId) => toggleOrgCheckbox(orgId, draftOrgIds, setDraftOrgIds),
                          )}

                        {removingLastB2bOrg && (
                          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                            Unchecking all organisations removes B2B Partner Admin access only.{' '}
                            <span className="font-semibold">
                              Personal Owner / Family access will stay active.
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
                        <label htmlFor="overlay-admin-note" className="block text-xs font-semibold text-slate-900">
                          Admin Note (optional)
                        </label>
                        <input
                          id="overlay-admin-note"
                          type="text"
                          maxLength={160}
                          value={draftNote}
                          onChange={(e) => setDraftNote(e.target.value)}
                          placeholder="e.g., Flat A-402 resident & RWA committee secretary"
                          className="w-full h-10 px-3 text-xs text-slate-900 placeholder:text-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                        />
                      </div>

                      {inspectedEntry.isPendingSignIn && inspectedEntry.assignment && (
                        <div className="bg-white border border-slate-200 rounded-xl p-4">
                          {!confirmRemovePreAuth ? (
                            <button
                              type="button"
                              onClick={() => setConfirmRemovePreAuth(true)}
                              className="text-xs font-semibold text-red-700 hover:underline inline-flex items-center gap-1.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Remove pending pre-authorization
                            </button>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <p className="text-xs text-slate-700">
                                Remove pre-authorized rule for{' '}
                                <span className="font-mono font-semibold">{inspectedEntry.email}</span>?
                              </p>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={savingInspector}
                                  onClick={handleRemovePreAuth}
                                  className="min-h-[36px] px-3 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-50"
                                >
                                  Yes, remove
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRemovePreAuth(false)}
                                  className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {inspectorError && (
                        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                          {inspectorError}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* TAB 2: FULL ACTIONABLE TAGS TABLE */}
              {overlayTab === 'tags' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="relative flex-1 max-w-md">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={tagSearch}
                        onChange={(e) => setTagSearch(e.target.value)}
                        placeholder="Filter tags by code, token, or label…"
                        className="w-full h-10 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Filter user tags by status"
                        value={tagStatusFilter}
                        onChange={(e) => setTagStatusFilter(e.target.value as 'all' | TagStatus)}
                        className="h-10 px-3 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                      >
                        <option value="all">All statuses</option>
                        <option value="active">Active</option>
                        <option value="unactivated">Unactivated</option>
                        <option value="paused">Paused</option>
                        <option value="lost_mode">Lost Mode</option>
                        <option value="grace">Grace Period</option>
                        <option value="expired">Expired</option>
                        <option value="revoked">Revoked</option>
                      </select>
                      {onNavigateToTagLookup && (
                        <button
                          type="button"
                          onClick={() => {
                            closeInspector();
                            onNavigateToTagLookup();
                          }}
                          className="h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          Full Tag Lookup
                        </button>
                      )}
                    </div>
                  </div>

                  {inspectedEntry.userTags.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-1.5">
                      <Tag className="w-7 h-7 text-slate-300 mx-auto" />
                      <div className="text-sm font-semibold text-slate-900">
                        No tags registered yet
                      </div>
                      <p className="text-xs text-slate-500">
                        This user has not purchased or activated any QR safety tags yet.
                      </p>
                    </div>
                  ) : filteredOverlayTags.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
                      No tags match your filter.
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                              <th className="py-2.5 px-3.5 sticky left-0 bg-slate-50 border-r border-slate-200 min-w-[155px]">
                                Tag Code / Token
                              </th>
                              <th className="py-2.5 px-3.5 min-w-[175px]">Label</th>
                              <th className="py-2.5 px-3.5 min-w-[95px]">Category</th>
                              <th className="py-2.5 px-3.5 min-w-[115px]">Status</th>
                              <th className="py-2.5 px-3.5 min-w-[115px]">Expiry</th>
                              <th className="py-2.5 px-3.5 min-w-[130px]">Scratch PIN</th>
                              <th className="py-2.5 px-3.5 min-w-[160px]">Source / Batch</th>
                              <th className="py-2.5 px-3.5 text-right min-w-[260px]">Quick Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-xs">
                            {filteredOverlayTags.map((tag) => {
                              const priv = allPrivateMap[tag.publicToken];
                              const pin = priv?.activationPin || '';
                              const pinShown = Boolean(revealedPins[tag.publicToken]);
                              const org = tag.orgId ? orgMap.get(tag.orgId) : undefined;
                              const batch = tag.batchId ? batchMap.get(tag.batchId) : undefined;
                              const expiry = formatExpiryLabel(tag.renewalExpiresAt);
                              const busy = busyTagToken === tag.publicToken;
                              const confirmingRevoke = confirmRevokeToken === tag.publicToken;

                              return (
                                <tr key={tag.publicToken} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 px-3.5 sticky left-0 bg-white border-r border-slate-100">
                                    <div className="font-mono font-semibold text-teal-800">
                                      {tag.tagCode}
                                    </div>
                                    <div className="flex items-center gap-1 font-mono text-[10px] text-slate-500">
                                      <span className="truncate max-w-[100px]">{tag.publicToken}</span>
                                      <button
                                        type="button"
                                        aria-label={`Copy token ${tag.publicToken}`}
                                        onClick={() =>
                                          safeCopyText(tag.publicToken, (ok) =>
                                            onNotify(ok ? `Copied token ${tag.publicToken}.` : 'Unable to copy.'),
                                          )
                                        }
                                        className="p-0.5 text-slate-400 hover:text-teal-700"
                                      >
                                        <Copy className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3.5">
                                    <div className="font-medium text-slate-900 truncate max-w-[190px]">
                                      {priv?.privateLabel || tag.displayTitle}
                                    </div>
                                    {tag.vehiclePlateLast4 && (
                                      <div className="font-mono text-[10px] text-slate-500 mt-0.5">
                                        Plate ···{tag.vehiclePlateLast4}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3.5 capitalize text-slate-700">
                                    {tag.category}
                                  </td>
                                  <td className="py-2.5 px-3.5 whitespace-nowrap">
                                    <TagStatusText status={tag.status} />
                                  </td>
                                  <td className="py-2.5 px-3.5 whitespace-nowrap font-mono text-[11px] tabular-nums">
                                    <span className={expiry.className}>{expiry.text}</span>
                                  </td>
                                  <td className="py-2.5 px-3.5 whitespace-nowrap">
                                    {pin ? (
                                      <div className="inline-flex items-center gap-1 font-mono">
                                        <span className="text-slate-900 font-semibold">
                                          {pinShown ? pin : '••••••'}
                                        </span>
                                        <button
                                          type="button"
                                          aria-label={pinShown ? 'Hide PIN' : 'Reveal PIN'}
                                          onClick={() =>
                                            setRevealedPins((prev) => ({
                                              ...prev,
                                              [tag.publicToken]: !prev[tag.publicToken],
                                            }))
                                          }
                                          className="p-1 text-slate-400 hover:text-teal-700"
                                        >
                                          {pinShown ? (
                                            <EyeOff className="w-3.5 h-3.5" />
                                          ) : (
                                            <Eye className="w-3.5 h-3.5" />
                                          )}
                                        </button>
                                        <button
                                          type="button"
                                          aria-label="Copy scratch PIN"
                                          onClick={() =>
                                            safeCopyText(pin, (ok) =>
                                              onNotify(ok ? 'Scratch PIN copied.' : 'Unable to copy PIN.'),
                                            )
                                          }
                                          className="p-1 text-slate-400 hover:text-teal-700"
                                        >
                                          <Copy className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3.5">
                                    <div className="text-xs text-slate-800 truncate max-w-[160px]">
                                      {org ? org.name : 'Direct Retail'}
                                    </div>
                                    {batch && (
                                      <div className="font-mono text-[10px] text-slate-500">
                                        {batch.batchCode}
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                                    {confirmingRevoke ? (
                                      <div className="inline-flex items-center gap-1.5">
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => void handleTagAction(tag, 'revoke')}
                                          className="min-h-[30px] px-2.5 rounded-md bg-red-700 text-white text-[11px] font-semibold hover:bg-red-800 disabled:opacity-50"
                                        >
                                          Confirm Revoke
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmRevokeToken(null)}
                                          className="min-h-[30px] px-2 rounded-md border border-slate-300 text-[11px] text-slate-700 bg-white"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="inline-flex items-center justify-end gap-1">
                                        <button
                                          type="button"
                                          title="Open live scan preview"
                                          onClick={() => {
                                            closeInspector();
                                            onPreviewTagInFinder(tag);
                                          }}
                                          className="min-h-[30px] px-2 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1 text-[11px] font-medium"
                                        >
                                          <Smartphone className="w-3 h-3 text-teal-700" />
                                          Scan
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          title="Renew +1 Year"
                                          onClick={() => void handleTagAction(tag, 'renew')}
                                          className="min-h-[30px] px-2 rounded-md border border-teal-200 bg-teal-50 text-teal-800 hover:bg-teal-100 disabled:opacity-50 inline-flex items-center gap-1 text-[11px] font-semibold"
                                        >
                                          <RefreshCw className="w-3 h-3" />
                                          +1 Yr
                                        </button>
                                        {(tag.status === 'grace' || tag.status === 'expired') && (
                                          <button
                                            type="button"
                                            disabled={busy}
                                            title="Extend grace by 30 days"
                                            onClick={() => void handleTagAction(tag, 'grace30')}
                                            className="min-h-[30px] px-2 rounded-md border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 disabled:opacity-50 inline-flex items-center gap-1 text-[11px] font-medium"
                                          >
                                            <CalendarPlus className="w-3 h-3" />
                                            +30d
                                          </button>
                                        )}
                                        {tag.status === 'paused' ? (
                                          <button
                                            type="button"
                                            disabled={busy}
                                            title="Resume tag"
                                            onClick={() => void handleTagAction(tag, 'resume')}
                                            className="min-h-[30px] px-2 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                          >
                                            <PlayCircle className="w-3.5 h-3.5 text-teal-700" />
                                          </button>
                                        ) : (
                                          tag.status !== 'revoked' && (
                                            <button
                                              type="button"
                                              disabled={busy}
                                              title="Pause tag"
                                              onClick={() => void handleTagAction(tag, 'pause')}
                                              className="min-h-[30px] px-2 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                            >
                                              <PauseCircle className="w-3.5 h-3.5 text-slate-600" />
                                            </button>
                                          )
                                        )}
                                        {tag.status !== 'lost_mode' && tag.status !== 'revoked' && (
                                          <button
                                            type="button"
                                            disabled={busy}
                                            title="Set Lost Mode"
                                            onClick={() => void handleTagAction(tag, 'lost_mode')}
                                            className="min-h-[30px] px-2 rounded-md border border-amber-200 bg-white text-amber-700 hover:bg-amber-50 disabled:opacity-50"
                                          >
                                            <ShieldAlert className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        {tag.status !== 'revoked' && (
                                          <button
                                            type="button"
                                            disabled={busy}
                                            title="Revoke lost sticker"
                                            onClick={() => setConfirmRevokeToken(tag.publicToken)}
                                            className="min-h-[30px] px-2 rounded-md border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:opacity-50 text-[11px] font-medium"
                                          >
                                            Revoke
                                          </button>
                                        )}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: GUARDIANS TABLE */}
              {overlayTab === 'guardians' && (
                <div>
                  {inspectedEntry.userGuardians.length === 0 ? (
                    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-1.5">
                      <Users className="w-7 h-7 text-slate-300 mx-auto" />
                      <div className="text-sm font-semibold text-slate-900">
                        No guardians linked
                      </div>
                      <p className="text-xs text-slate-500">
                        Emergency guardians added by this owner will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                              <th className="py-2.5 px-4">Priority</th>
                              <th className="py-2.5 px-4">Guardian Name</th>
                              <th className="py-2.5 px-4">Relationship</th>
                              <th className="py-2.5 px-4">Masked Phone</th>
                              <th className="py-2.5 px-4">Consent Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 text-xs">
                            {inspectedEntry.userGuardians.map((g) => (
                              <tr key={g.guardianId} className="hover:bg-slate-50/70">
                                <td className="py-2.5 px-4 font-mono text-slate-600 tabular-nums">
                                  #{g.priority}
                                </td>
                                <td className="py-2.5 px-4 font-semibold text-slate-900">
                                  {g.name}
                                </td>
                                <td className="py-2.5 px-4 text-slate-700">{g.relationship}</td>
                                <td className="py-2.5 px-4 font-mono text-slate-700">
                                  {g.maskedPhone}
                                </td>
                                <td className="py-2.5 px-4 capitalize">
                                  <span
                                    className={
                                      g.consentStatus === 'accepted'
                                        ? 'text-teal-700 font-semibold'
                                        : g.consentStatus === 'pending'
                                          ? 'text-amber-700 font-medium'
                                          : 'text-red-700 font-medium'
                                    }
                                  >
                                    {g.consentStatus}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="bg-white border-t border-slate-200 px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
              <div className="text-xs text-slate-500">
                {overlayTab === 'access' && !inspectedEntry.isLockedSuperAdmin ? (
                  hasUnsavedChanges ? (
                    <span className="text-amber-700 font-semibold">Unsaved access changes</span>
                  ) : (
                    <span>All access changes saved</span>
                  )
                ) : (
                  <span className="font-mono text-[11px] tabular-nums">
                    {inspectedEntry.tagCount} tags · {inspectedEntry.guardianCount} guardians
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeInspector}
                  className="min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Close
                </button>
                {overlayTab === 'access' && !inspectedEntry.isLockedSuperAdmin && (
                  <button
                    type="button"
                    disabled={savingInspector || !hasUnsavedChanges}
                    onClick={handleSaveInspector}
                    className="min-h-[42px] px-5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-40 whitespace-nowrap"
                  >
                    {savingInspector ? 'Saving…' : 'Save Access Changes'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          PRE-AUTHORIZE EMAIL OVERLAY (75% Viewport)
         ===================================================================== */}
      {preAuthOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setPreAuthOpen(false)}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-label="Pre-authorize email access"
            onSubmit={handleCreatePreAuth}
            onClick={(e) => e.stopPropagation()}
            className="w-full h-[75vh] md:h-full md:w-[75vw] bg-slate-50 rounded-t-2xl md:rounded-none md:border-l border-slate-200 shadow-2xl flex flex-col"
          >
            <div className="bg-white border-b border-slate-200 px-5 py-4 flex items-start justify-between gap-3 shrink-0 rounded-t-2xl md:rounded-none">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Pre-authorize Email Access
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Personal Owner access is enabled automatically. Check any Societies or Schools to assign B2B admin access before first sign-in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreAuthOpen(false)}
                aria-label="Close pre-authorize overlay"
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              <div className="max-w-4xl space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="preauth-email" className="block text-xs font-semibold text-slate-800 mb-1">
                      Google Email Address
                    </label>
                    <input
                      id="preauth-email"
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="e.g., committee@sunriseheights.in"
                      className="w-full h-10 px-3 text-sm text-slate-900 placeholder:text-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div>
                    <label htmlFor="preauth-note" className="block text-xs font-semibold text-slate-800 mb-1">
                      Admin Note (optional)
                    </label>
                    <input
                      id="preauth-note"
                      type="text"
                      maxLength={160}
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      placeholder="e.g., School transport coordinator"
                      className="w-full h-10 px-3 text-xs text-slate-900 placeholder:text-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <div className="text-xs font-semibold text-slate-800 mb-1.5">
                      Initial Owner Persona Tag
                    </div>
                    <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg max-w-md">
                      {(
                        [
                          { id: 'auto', label: 'Auto-detect' },
                          { id: 'single_owner', label: 'Single Owner' },
                          { id: 'family_owner', label: 'Family Owner' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setNewOverride(opt.id)}
                          className={`min-h-[36px] px-2 rounded-md text-xs font-semibold transition-colors ${
                            newOverride === opt.id
                              ? 'bg-white text-teal-800 shadow-xs border border-slate-200'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-slate-900">
                      B2B Admin Checkboxes (optional)
                    </div>
                    <span className="font-mono text-[11px] font-semibold text-teal-700 tabular-nums">
                      {newOrgIds.length} checked
                    </span>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {renderOrgChecklist(
                      societies,
                      'Societies (RWA)',
                      Building2,
                      newOrgIds,
                      (orgId) => toggleOrgCheckbox(orgId, newOrgIds, setNewOrgIds),
                      'society',
                    )}
                    {renderOrgChecklist(
                      schools,
                      'Schools',
                      GraduationCap,
                      newOrgIds,
                      (orgId) => toggleOrgCheckbox(orgId, newOrgIds, setNewOrgIds),
                      'school',
                    )}
                  </div>
                  {dealers.length > 0 &&
                    renderOrgChecklist(
                      dealers,
                      'Vehicle Dealers',
                      UserCheck,
                      newOrgIds,
                      (orgId) => toggleOrgCheckbox(orgId, newOrgIds, setNewOrgIds),
                    )}
                </div>

                {preAuthError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                    {preAuthError}
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white border-t border-slate-200 px-5 py-3.5 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setPreAuthOpen(false)}
                className="min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingPreAuth}
                className="min-h-[42px] px-5 rounded-lg bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-50"
              >
                {savingPreAuth ? 'Saving…' : 'Save Access Rule'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =====================================================================
          UNASSIGN CONFIRMATION MODAL (75% Viewport Standard)
         ===================================================================== */}
      {unassignConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => !unassignBusy && setUnassignConfirm(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Unassign from ${unassignConfirm.org.name}`}
            onClick={(e) => e.stopPropagation()}
            className="w-[92vw] md:w-[75vw] max-h-[75vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl p-6 shadow-2xl space-y-5"
          >
            <div className="space-y-1.5">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Unassign from {unassignConfirm.org.name}?
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed max-w-2xl">
                This removes{' '}
                <span className="font-mono text-slate-900">{unassignConfirm.entry.email}</span> as an
                admin for <span className="font-semibold text-slate-900">{unassignConfirm.org.name}</span>.
                Their personal Owner / Family access stays permanently locked and active.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={unassignBusy}
                onClick={() => setUnassignConfirm(null)}
                className="min-h-[42px] px-4 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={unassignBusy}
                onClick={handleConfirmUnassignOrg}
                className="min-h-[42px] px-5 rounded-lg bg-red-700 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-50"
              >
                {unassignBusy ? 'Unassigning…' : 'Unassign B2B Admin'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
