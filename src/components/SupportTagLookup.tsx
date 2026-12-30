import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpen,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Columns3,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  MessageSquareText,
  MoreHorizontal,
  PauseCircle,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  X,
} from 'lucide-react';
import type {
  AbuseReport,
  AlertSession,
  Organisation,
  PrivateTag,
  PublicTag,
  TagBatch,
  TagCategory,
  TagOrder,
  TagStatus,
  UserProfile,
} from '../types/qrscan';
import {
  adminBulkUpdateTags,
  adminExtendGrace30Days,
  adminRenewTagOneYear,
  adminUpdateTagStatus,
  downloadCsvFile,
  fetchAllMatchingTagsForExport,
  fetchPaginatedPublicTags,
  fetchSinglePrivateTag,
  fetchTagLookupCounts,
  getExpiryDaysDelta,
  maskPhoneNumber,
  TAG_PACK_CATALOG,
  type TagBulkAction,
  type TagLookupCounts,
  type TagLookupExpiryFilter,
  type TagLookupFilters,
  type TagLookupSortDir,
  type TagLookupSortField,
  type TagLookupSourceFilter,
} from '../lib/qrscanService';
import {
  AbuseStatusText,
  AlertStatusText,
  formatShortDateTime,
  TagStatusText,
} from './StatusText';

type ColumnId =
  | 'tagCode'
  | 'owner'
  | 'description'
  | 'category'
  | 'status'
  | 'expiry'
  | 'source'
  | 'batch'
  | 'scratchPin'
  | 'safeLabel'
  | 'activity'
  | 'updatedAt'
  | 'actions';

interface ColumnDef {
  id: ColumnId;
  label: string;
  defaultVisible: boolean;
  locked?: boolean;
  align?: 'left' | 'right';
  sortField?: TagLookupSortField;
  csvHeader: string;
}

const COLUMN_DEFS: ColumnDef[] = [
  {
    id: 'tagCode',
    label: 'Tag Code & Token',
    defaultVisible: true,
    locked: true,
    sortField: 'tagCode',
    csvHeader: 'Tag Code / Token',
  },
  {
    id: 'owner',
    label: 'Owner',
    defaultVisible: true,
    csvHeader: 'Owner',
  },
  {
    id: 'description',
    label: 'Short Description',
    defaultVisible: true,
    csvHeader: 'Short Description',
  },
  {
    id: 'category',
    label: 'Category',
    defaultVisible: true,
    sortField: 'category',
    csvHeader: 'Category',
  },
  {
    id: 'status',
    label: 'Status',
    defaultVisible: true,
    sortField: 'status',
    csvHeader: 'Status',
  },
  {
    id: 'expiry',
    label: 'Expiry / Grace',
    defaultVisible: true,
    align: 'right',
    sortField: 'renewalExpiresAt',
    csvHeader: 'Expiry Date',
  },
  {
    id: 'source',
    label: 'Source / Organisation',
    defaultVisible: false,
    sortField: 'orgId',
    csvHeader: 'Source / Organisation',
  },
  {
    id: 'batch',
    label: 'Batch Code',
    defaultVisible: false,
    csvHeader: 'Batch Code',
  },
  {
    id: 'scratchPin',
    label: 'Scratch PIN',
    defaultVisible: false,
    csvHeader: 'Scratch PIN',
  },
  {
    id: 'safeLabel',
    label: 'Plate Last-4 / Safe Label',
    defaultVisible: false,
    csvHeader: 'Plate Last-4 / Safe Label',
  },
  {
    id: 'activity',
    label: 'Alerts & Abuse',
    defaultVisible: false,
    align: 'right',
    csvHeader: 'Alerts & Abuse',
  },
  {
    id: 'updatedAt',
    label: 'Updated At',
    defaultVisible: false,
    align: 'right',
    sortField: 'updatedAt',
    csvHeader: 'Updated At',
  },
  {
    id: 'actions',
    label: 'Actions',
    defaultVisible: true,
    locked: true,
    align: 'right',
    csvHeader: 'Actions',
  },
];

const COLUMN_MAP: Record<ColumnId, ColumnDef> = COLUMN_DEFS.reduce(
  (acc, col) => {
    acc[col.id] = col;
    return acc;
  },
  {} as Record<ColumnId, ColumnDef>,
);

const DEFAULT_ORDER: ColumnId[] = COLUMN_DEFS.map((c) => c.id);
const DEFAULT_VISIBLE: ColumnId[] = COLUMN_DEFS.filter((c) => c.defaultVisible).map((c) => c.id);
const VALID_COL_IDS = new Set<string>(DEFAULT_ORDER);
const PREFS_STORAGE_KEY = 'qrscan_admin_tag_lookup_prefs_v1';
const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;

interface StoredPrefs {
  order: ColumnId[];
  visible: ColumnId[];
  pageSize: number;
}

function loadStoredPrefs(): StoredPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { order: DEFAULT_ORDER, visible: DEFAULT_VISIBLE, pageSize: 25 };
    const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
    const rawOrder = Array.isArray(parsed.order)
      ? parsed.order.filter((id): id is ColumnId => VALID_COL_IDS.has(id))
      : [];
    const orderSet = new Set(rawOrder);
    const mergedOrder: ColumnId[] = [...rawOrder];
    for (const defId of DEFAULT_ORDER) {
      if (!orderSet.has(defId)) mergedOrder.push(defId);
    }

    const rawVisible = Array.isArray(parsed.visible)
      ? parsed.visible.filter((id): id is ColumnId => VALID_COL_IDS.has(id))
      : DEFAULT_VISIBLE;
    const visSet = new Set<ColumnId>(rawVisible);
    visSet.add('tagCode');
    visSet.add('actions');

    const pageSize =
      typeof parsed.pageSize === 'number' &&
      (PAGE_SIZE_OPTIONS as readonly number[]).includes(parsed.pageSize)
        ? parsed.pageSize
        : 25;

    return {
      order: mergedOrder,
      visible: Array.from(visSet),
      pageSize,
    };
  } catch {
    return { order: DEFAULT_ORDER, visible: DEFAULT_VISIBLE, pageSize: 25 };
  }
}

function saveStoredPrefs(prefs: StoredPrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage restrictions
  }
}

const STATUS_PLAYBOOK: {
  status: TagStatus;
  label: string;
  meaning: string;
  preAction: string;
  action: string;
  postAction: string;
}[] = [
  {
    status: 'active',
    label: 'Active',
    meaning: 'Linked to an owner; live scans reach WhatsApp, masked call, or SOS.',
    preAction: 'Verify caller identity on lost-sticker reports.',
    action: 'Test Scan View, Pause temporarily, or Revoke if lost.',
    postAction: 'Scans continue normally unless paused or revoked.',
  },
  {
    status: 'lost_mode',
    label: 'Lost Mode',
    meaning: 'Owner flagged the vehicle or item missing with a safe finder note.',
    preAction: 'Review recent alerts and abuse flags inside the inspector.',
    action: 'Monitor open alerts, Test Scan View, or Revoke if compromised.',
    postAction: 'High-priority finder warning remains visible.',
  },
  {
    status: 'unactivated',
    label: 'Unactivated',
    meaning: 'Paid or printed sticker not yet claimed by an owner.',
    preAction: 'Confirm Scratch PIN matches a physical sticker photo before sharing.',
    action: 'Share verified PIN/activation link, or Revoke damaged stock.',
    postAction: 'Owner activates tag using Public Token + 6-digit PIN.',
  },
  {
    status: 'paused',
    label: 'Paused',
    meaning: 'Owner temporarily silenced incoming scan alerts.',
    preAction: 'Check whether the owner paused notifications intentionally.',
    action: 'Leave paused, Restore to Active, or confirm with owner.',
    postAction: 'Finders see a quiet/paused notice until restored.',
  },
  {
    status: 'grace',
    label: 'Grace Period',
    meaning: 'Past 1-year expiry; 30-day safety window keeps scans active.',
    preAction: 'Check owner contact and linked order date.',
    action: 'Copy Renewal Reminder first; Extend +30d or Renew +1 yr.',
    postAction: 'Scans keep working during grace; moves to Active on renewal.',
  },
  {
    status: 'expired',
    label: 'Expired',
    meaning: 'Past the grace window; renewal is required to restore alerts.',
    preAction: 'Confirm renewal payment or goodwill extension approval.',
    action: 'Renew +1 yr (paid), Extend Grace +30d (goodwill), or Copy Reminder.',
    postAction: 'Reactivates live scans immediately after renewal or extension.',
  },
  {
    status: 'revoked',
    label: 'Revoked',
    meaning: 'Permanently disabled due to loss, theft, damage, or fraud.',
    preAction: 'Verify a replacement sticker has been issued if owner-requested.',
    action: 'Restore only if revoked in error.',
    postAction: 'Finders see a deactivated screen; owners cannot re-enable.',
  },
];

const BULK_ACTION_LABELS: Record<TagBulkAction, { label: string; confirm: string }> = {
  renew_1y: {
    label: 'Renew +1 Yr',
    confirm: 'renew for +1 year and set status to Active',
  },
  extend_grace_30d: {
    label: 'Extend Grace +30d',
    confirm: 'extend expiry by 30 days (Expired tags move to Grace Period)',
  },
  pause: {
    label: 'Pause',
    confirm: 'pause scan alerts for',
  },
  revoke: {
    label: 'Revoke',
    confirm: 'permanently revoke',
  },
  restore: {
    label: 'Restore',
    confirm: 'restore (Active if claimed, Unactivated if unclaimed)',
  },
};

const SORT_OPTIONS: { value: `${TagLookupSortField}:${TagLookupSortDir}`; label: string }[] = [
  { value: 'updatedAt:desc', label: 'Recently Updated' },
  { value: 'renewalExpiresAt:asc', label: 'Expiring Soonest' },
  { value: 'renewalExpiresAt:desc', label: 'Expiring Latest' },
  { value: 'tagCode:asc', label: 'Tag Code (A → Z)' },
  { value: 'tagCode:desc', label: 'Tag Code (Z → A)' },
  { value: 'status:asc', label: 'Status (A → Z)' },
  { value: 'category:asc', label: 'Category (A → Z)' },
  { value: 'orgId:asc', label: 'Organisation (A → Z)' },
];

type TriageKey = 'all' | 'needs_action' | TagStatus;

function formatStatusLabel(status: TagStatus): string {
  const found = STATUS_PLAYBOOK.find((p) => p.status === status);
  return found ? found.label : status;
}

function getRelativeExpiryLabel(tag: PublicTag): { text: string; tone: string } | null {
  const delta = getExpiryDaysDelta(tag.renewalExpiresAt);
  if (delta === null) return null;
  if (delta < 0) return { text: `${Math.abs(delta)}d overdue`, tone: 'text-[#B91C1C] font-medium' };
  if (delta === 0) return { text: 'Due today', tone: 'text-[#B45309] font-medium' };
  if (delta <= 30) return { text: `in ${delta}d`, tone: 'text-[#B45309]' };
  return { text: `in ${delta}d`, tone: 'text-[#78716C]' };
}

function buildShortDescription(
  tag: PublicTag,
  priv: PrivateTag | undefined,
  ownerName: string,
): string {
  const detail =
    tag.category === 'child'
      ? 'Zero-PII child safety tag'
      : tag.vehiclePlateLast4
        ? `${tag.displayTitle} (*${tag.vehiclePlateLast4})`
        : priv?.privateLabel && priv.privateLabel !== 'Unclaimed Sticker'
          ? priv.privateLabel
          : tag.displayTitle || 'Vehicle sticker';
  const ownerPart = ownerName ? ` · ${ownerName}` : ' · Unclaimed';
  const delta = getExpiryDaysDelta(tag.renewalExpiresAt);
  let expiryPart = '';
  if (tag.status === 'grace' || tag.status === 'expired') {
    expiryPart = delta !== null && delta < 0 ? ` · ${Math.abs(delta)}d past expiry` : '';
  } else if (delta !== null && delta >= 0 && delta <= 30) {
    expiryPart = ` · Renews in ${delta}d`;
  }
  return `${detail}${ownerPart}${expiryPart}`;
}

interface Props {
  users: UserProfile[];
  organisations: Organisation[];
  batches: TagBatch[];
  orders: TagOrder[];
  alerts: AlertSession[];
  abuseReports: AbuseReport[];
  cachedPrivateMap: Record<string, PrivateTag>;
  onRefresh: () => Promise<void>;
  onPreviewTagInFinder: (tag: PublicTag) => void;
  onNotify: (msg: string) => void;
}

export function SupportTagLookup({
  users,
  organisations,
  batches,
  orders,
  alerts,
  abuseReports,
  cachedPrivateMap,
  onRefresh,
  onPreviewTagInFinder,
  onNotify,
}: Props) {
  // Preferences (persisted in localStorage)
  const initialPrefs = useMemo(() => loadStoredPrefs(), []);
  const [columnOrder, setColumnOrder] = useState<ColumnId[]>(initialPrefs.order);
  const [visibleColumns, setVisibleColumns] = useState<ColumnId[]>(initialPrefs.visible);
  const [pageSize, setPageSize] = useState<number>(initialPrefs.pageSize);

  // Filters & sorting
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TagStatus | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<TagCategory | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState<TagLookupSourceFilter>('all');
  const [orgFilter, setOrgFilter] = useState<string>('all');
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [expiryFilter, setExpiryFilter] = useState<TagLookupExpiryFilter>('all');
  const [sortField, setSortField] = useState<TagLookupSortField>('updatedAt');
  const [sortDir, setSortDir] = useState<TagLookupSortDir>('desc');

  // Paginated server state
  const [counts, setCounts] = useState<TagLookupCounts | null>(null);
  const [countsError, setCountsError] = useState('');
  const [rows, setRows] = useState<PublicTag[]>([]);
  const [privateMap, setPrivateMap] = useState<Record<string, PrivateTag>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [usedFallback, setUsedFallback] = useState(false);
  const [exactMatch, setExactMatch] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [cursorStack, setCursorStack] = useState<(QueryDocumentSnapshot<DocumentData> | null)[]>([
    null,
  ]);
  const [nextCursor, setNextCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  // UI toggles & sheets
  const [guideOpen, setGuideOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [rowMenuToken, setRowMenuToken] = useState<string>('');
  const [drawerMoreOpen, setDrawerMoreOpen] = useState(false);
  const [bulkMoreOpen, setBulkMoreOpen] = useState(false);

  // Column drag state
  const [dragColId, setDragColId] = useState<ColumnId | null>(null);
  const [dragOverColId, setDragOverColId] = useState<ColumnId | null>(null);

  const columnsRef = useRef<HTMLDivElement | null>(null);
  const filtersPopoverRef = useRef<HTMLDivElement | null>(null);
  const bulkMoreRef = useRef<HTMLDivElement | null>(null);

  // Scratch PIN & phone reveal state
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});
  const [drawerPinVisible, setDrawerPinVisible] = useState(false);
  const [drawerPhoneVisible, setDrawerPhoneVisible] = useState(false);

  // Selection & bulk actions
  const [selectedTokens, setSelectedTokens] = useState<Record<string, PublicTag>>({});
  const [pendingBulkAction, setPendingBulkAction] = useState<TagBulkAction | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  // Inspector drawer / full-screen sheet state
  const [selectedTag, setSelectedTag] = useState<PublicTag | null>(null);
  const [drawerPrivate, setDrawerPrivate] = useState<PrivateTag | null>(null);
  const [drawerPrivateLoading, setDrawerPrivateLoading] = useState(false);
  const [drawerBusyAction, setDrawerBusyAction] = useState<string>('');
  const [drawerConfirmRevoke, setDrawerConfirmRevoke] = useState(false);
  const [rowBusyToken, setRowBusyToken] = useState<string>('');
  const [rowConfirmRevokeToken, setRowConfirmRevokeToken] = useState<string>('');
  const [manualReminderText, setManualReminderText] = useState<string>('');

  // Full-batch CSV export state
  const [exporting, setExporting] = useState(false);
  const [exportCount, setExportCount] = useState(0);
  const exportCancelRef = useRef(false);

  // Lookup maps
  const userByUid = useMemo(() => new Map(users.map((u) => [u.uid, u])), [users]);
  const orgById = useMemo(() => new Map(organisations.map((o) => [o.orgId, o])), [organisations]);
  const batchById = useMemo(() => new Map(batches.map((b) => [b.batchId, b])), [batches]);
  const orderById = useMemo(() => new Map(orders.map((o) => [o.orderId, o])), [orders]);

  const orderByToken = useMemo(() => {
    const map = new Map<string, TagOrder>();
    orders.forEach((o) => {
      o.issuedTokens?.forEach((tok) => {
        if (!map.has(tok)) map.set(tok, o);
      });
    });
    return map;
  }, [orders]);

  const alertsByToken = useMemo(() => {
    const map = new Map<string, AlertSession[]>();
    alerts.forEach((a) => {
      const list = map.get(a.publicToken);
      if (list) list.push(a);
      else map.set(a.publicToken, [a]);
    });
    return map;
  }, [alerts]);

  const abuseByToken = useMemo(() => {
    const map = new Map<string, AbuseReport[]>();
    abuseReports.forEach((r) => {
      const list = map.get(r.publicToken);
      if (list) list.push(r);
      else map.set(r.publicToken, [r]);
    });
    return map;
  }, [abuseReports]);

  const searchContext = useMemo(() => {
    const ownerSearchByUid: Record<string, string> = {};
    users.forEach((u) => {
      ownerSearchByUid[u.uid] = `${u.displayName} ${u.email} ${u.phone}`.trim();
    });
    const orgNameById: Record<string, string> = {};
    organisations.forEach((o) => {
      orgNameById[o.orgId] = `${o.name} ${o.orgType} ${o.city}`.trim();
    });
    const batchCodeById: Record<string, string> = {};
    batches.forEach((b) => {
      batchCodeById[b.batchId] = `${b.batchCode} ${b.orgName}`.trim();
    });
    return { ownerSearchByUid, orgNameById, batchCodeById };
  }, [users, organisations, batches]);

  // Persist prefs
  useEffect(() => {
    saveStoredPrefs({ order: columnOrder, visible: visibleColumns, pageSize });
  }, [columnOrder, visibleColumns, pageSize]);

  // Close popovers on outside click
  useEffect(() => {
    if (!columnsOpen && !filtersOpen && !rowMenuToken && !bulkMoreOpen) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (columnsOpen && columnsRef.current && !columnsRef.current.contains(target)) {
        setColumnsOpen(false);
      }
      if (
        filtersOpen &&
        window.innerWidth >= 768 &&
        filtersPopoverRef.current &&
        !filtersPopoverRef.current.contains(target)
      ) {
        setFiltersOpen(false);
      }
      if (rowMenuToken) {
        const el = e.target as HTMLElement | null;
        if (!el?.closest?.('[data-row-menu-root]')) {
          setRowMenuToken('');
          setRowConfirmRevokeToken('');
        }
      }
      if (bulkMoreOpen && bulkMoreRef.current && !bulkMoreRef.current.contains(target)) {
        setBulkMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [columnsOpen, filtersOpen, rowMenuToken, bulkMoreOpen]);

  // Close overlays on Escape
  useEffect(() => {
    if (!selectedTag && !filtersOpen && !guideOpen && !rowMenuToken && !columnsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (drawerMoreOpen) {
        setDrawerMoreOpen(false);
        return;
      }
      if (rowMenuToken) {
        setRowMenuToken('');
        setRowConfirmRevokeToken('');
        return;
      }
      if (columnsOpen) {
        setColumnsOpen(false);
        return;
      }
      if (filtersOpen) {
        setFiltersOpen(false);
        return;
      }
      if (selectedTag) {
        setSelectedTag(null);
        return;
      }
      if (guideOpen) {
        setGuideOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selectedTag, filtersOpen, guideOpen, rowMenuToken, columnsOpen, drawerMoreOpen]);

  // Debounce search input
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  // Reset pagination whenever filters, sort, or pageSize change
  useEffect(() => {
    setPageIndex(0);
    setCursorStack([null]);
    setNextCursor(null);
  }, [
    debouncedSearch,
    statusFilter,
    categoryFilter,
    sourceFilter,
    orgFilter,
    batchFilter,
    expiryFilter,
    sortField,
    sortDir,
    pageSize,
  ]);

  const activeFilters: TagLookupFilters = useMemo(
    () => ({
      searchQuery: debouncedSearch,
      status: statusFilter,
      category: categoryFilter,
      source: sourceFilter,
      orgId: orgFilter,
      batchId: batchFilter,
      expiry: expiryFilter,
      sortField,
      sortDir,
    }),
    [
      debouncedSearch,
      statusFilter,
      categoryFilter,
      sourceFilter,
      orgFilter,
      batchFilter,
      expiryFilter,
      sortField,
      sortDir,
    ],
  );

  // Load server-backed KPI counts
  const loadCounts = useCallback(async () => {
    setCountsError('');
    try {
      const res = await fetchTagLookupCounts();
      setCounts(res);
    } catch (err) {
      setCountsError(err instanceof Error ? err.message : 'Unable to load tag totals.');
    }
  }, []);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts, refreshNonce]);

  // Load active page from Firestore
  useEffect(() => {
    let active = true;
    const currentCursor = cursorStack[pageIndex] ?? null;
    setLoading(true);
    setLoadError('');

    fetchPaginatedPublicTags({
      pageSize,
      filters: activeFilters,
      cursorDoc: currentCursor,
      searchContext,
    })
      .then((res) => {
        if (!active) return;
        setRows(res.tags);
        setPrivateMap((prev) => ({ ...prev, ...res.privateMap }));
        setNextCursor(res.lastDoc);
        setHasMore(res.hasMore);
        setUsedFallback(res.usedFallback);
        setExactMatch(res.exactMatch);
        setSelectedTag((curr) => {
          if (!curr) return null;
          return res.tags.find((t) => t.publicToken === curr.publicToken) || curr;
        });
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Failed to load tags from database.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeFilters, cursorStack, pageIndex, pageSize, refreshNonce, searchContext]);

  // Load inspector private tag details when opened
  useEffect(() => {
    if (!selectedTag) {
      setDrawerPrivate(null);
      setDrawerPinVisible(false);
      setDrawerPhoneVisible(false);
      setDrawerConfirmRevoke(false);
      setDrawerMoreOpen(false);
      setManualReminderText('');
      return;
    }
    const cached = privateMap[selectedTag.publicToken] || cachedPrivateMap[selectedTag.publicToken];
    if (cached) {
      setDrawerPrivate(cached);
      setDrawerPrivateLoading(false);
      return;
    }
    let active = true;
    setDrawerPrivateLoading(true);
    fetchSinglePrivateTag(selectedTag.publicToken)
      .then((priv) => {
        if (!active) return;
        setDrawerPrivate(priv);
        if (priv) {
          setPrivateMap((prev) => ({ ...prev, [selectedTag.publicToken]: priv }));
        }
      })
      .catch((err) => {
        if (!active) return;
        onNotify(
          err instanceof Error
            ? `Could not load private tag details: ${err.message}`
            : 'Could not load private tag details.',
        );
      })
      .finally(() => {
        if (active) setDrawerPrivateLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedTag, privateMap, cachedPrivateMap, onNotify]);

  const copyTextSafe = useCallback(
    async (text: string, successMessage: string, fallbackSetter?: (t: string) => void) => {
      try {
        if (!navigator.clipboard?.writeText) {
          throw new Error('Clipboard unavailable');
        }
        await navigator.clipboard.writeText(text);
        onNotify(successMessage);
      } catch {
        if (fallbackSetter) fallbackSetter(text);
        onNotify('Could not copy automatically — please copy manually.');
      }
    },
    [onNotify],
  );

  const visibleOrderedColumns = useMemo(() => {
    const visSet = new Set(visibleColumns);
    return columnOrder.filter((id) => visSet.has(id)).map((id) => COLUMN_MAP[id]);
  }, [columnOrder, visibleColumns]);

  // Active triage tab key
  const activeTriageTab: TriageKey =
    expiryFilter === 'grace_or_expired' && statusFilter === 'all'
      ? 'needs_action'
      : statusFilter;

  const handleSelectTriageTab = (key: TriageKey) => {
    if (key === 'all') {
      setStatusFilter('all');
      if (expiryFilter === 'grace_or_expired') setExpiryFilter('all');
    } else if (key === 'needs_action') {
      setStatusFilter('all');
      setExpiryFilter('grace_or_expired');
    } else {
      setStatusFilter(key);
      if (expiryFilter === 'grace_or_expired') setExpiryFilter('all');
    }
  };

  // Secondary filter count badge (excludes search & triage tabs)
  const secondaryFilterChips = useMemo(() => {
    const chips: { id: string; label: string; onRemove: () => void }[] = [];
    if (categoryFilter !== 'all') {
      chips.push({
        id: 'cat',
        label: categoryFilter === 'child' ? 'Child' : 'Vehicle',
        onRemove: () => setCategoryFilter('all'),
      });
    }
    if (sourceFilter !== 'all') {
      chips.push({
        id: 'src',
        label: sourceFilter === 'b2b' ? 'B2B Partner' : 'Retail D2C',
        onRemove: () => setSourceFilter('all'),
      });
    }
    if (orgFilter !== 'all') {
      const org = orgById.get(orgFilter);
      chips.push({
        id: 'org',
        label: org ? org.name : orgFilter,
        onRemove: () => setOrgFilter('all'),
      });
    }
    if (batchFilter !== 'all') {
      const batch = batchById.get(batchFilter);
      chips.push({
        id: 'batch',
        label: `Batch ${batch?.batchCode || batchFilter}`,
        onRemove: () => setBatchFilter('all'),
      });
    }
    if (expiryFilter !== 'all' && !(expiryFilter === 'grace_or_expired' && statusFilter === 'all')) {
      const labelMap: Record<TagLookupExpiryFilter, string> = {
        all: '',
        expiring_30d: 'Expiring in 30d',
        overdue: 'Overdue',
        grace_or_expired: 'Grace or Expired',
      };
      chips.push({
        id: 'expiry',
        label: labelMap[expiryFilter],
        onRemove: () => setExpiryFilter('all'),
      });
    }
    return chips;
  }, [categoryFilter, sourceFilter, orgFilter, batchFilter, expiryFilter, statusFilter, orgById, batchById]);

  const hasAnyFilter = Boolean(
    debouncedSearch ||
      statusFilter !== 'all' ||
      categoryFilter !== 'all' ||
      sourceFilter !== 'all' ||
      orgFilter !== 'all' ||
      batchFilter !== 'all' ||
      expiryFilter !== 'all',
  );

  const clearAllFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('all');
    setCategoryFilter('all');
    setSourceFilter('all');
    setOrgFilter('all');
    setBatchFilter('all');
    setExpiryFilter('all');
  };

  const handleSort = (field: TagLookupSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'tagCode' || field === 'renewalExpiresAt' ? 'asc' : 'desc');
    }
  };

  const triggerReload = async () => {
    setRefreshNonce((n) => n + 1);
    await onRefresh();
  };

  const toggleColumnVisibility = (id: ColumnId) => {
    if (COLUMN_MAP[id].locked) return;
    setVisibleColumns((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const moveColumn = (id: ColumnId, direction: -1 | 1) => {
    setColumnOrder((prev) => {
      const idx = prev.indexOf(id);
      const nextIdx = idx + direction;
      if (idx === -1 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const handleColumnDrop = (targetId: ColumnId) => {
    if (!dragColId || dragColId === targetId) {
      setDragColId(null);
      setDragOverColId(null);
      return;
    }
    setColumnOrder((prev) => {
      const fromIdx = prev.indexOf(dragColId);
      const toIdx = prev.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
    setDragColId(null);
    setDragOverColId(null);
  };

  const resetColumnsToDefault = () => {
    setColumnOrder(DEFAULT_ORDER);
    setVisibleColumns(DEFAULT_VISIBLE);
    onNotify('Reset table columns to default layout.');
  };

  // Selection helpers
  const selectedList = useMemo(() => Object.values(selectedTokens), [selectedTokens]);
  const allCurrentPageSelected =
    rows.length > 0 && rows.every((t) => Boolean(selectedTokens[t.publicToken]));
  const someCurrentPageSelected =
    rows.some((t) => Boolean(selectedTokens[t.publicToken])) && !allCurrentPageSelected;

  const toggleSelectAllPage = () => {
    setSelectedTokens((prev) => {
      const next = { ...prev };
      if (allCurrentPageSelected) {
        rows.forEach((t) => {
          delete next[t.publicToken];
        });
      } else {
        rows.forEach((t) => {
          next[t.publicToken] = t;
        });
      }
      return next;
    });
  };

  const toggleSelectRow = (tag: PublicTag) => {
    setSelectedTokens((prev) => {
      const next = { ...prev };
      if (next[tag.publicToken]) delete next[tag.publicToken];
      else next[tag.publicToken] = tag;
      return next;
    });
  };

  const handleConfirmBulkAction = async () => {
    if (!pendingBulkAction || selectedList.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await adminBulkUpdateTags({
        tags: selectedList,
        action: pendingBulkAction,
      });
      setPendingBulkAction(null);
      setBulkMoreOpen(false);
      setSelectedTokens({});
      await triggerReload();
      if (res.failed > 0) {
        onNotify(
          `Updated ${res.updated} tags, ${res.failed} failed. ${res.errors[0] || ''}`.trim(),
        );
      } else {
        onNotify(
          `Updated ${res.updated} tag${res.updated === 1 ? '' : 's'} (${BULK_ACTION_LABELS[pendingBulkAction].label}).`,
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk update failed.');
    } finally {
      setBulkBusy(false);
    }
  };

  // Single tag actions
  const runSingleTagAction = async (
    tag: PublicTag,
    action: 'renew_1y' | 'extend_grace_30d' | 'pause' | 'revoke' | 'restore',
    source: 'row' | 'drawer',
  ) => {
    if (source === 'drawer') setDrawerBusyAction(action);
    else setRowBusyToken(tag.publicToken);
    try {
      if (action === 'renew_1y') {
        const nextDate = await adminRenewTagOneYear(tag);
        onNotify(`Renewed ${tag.tagCode} to Active until ${nextDate}.`);
      } else if (action === 'extend_grace_30d') {
        const nextDate = await adminExtendGrace30Days(tag);
        onNotify(`Extended ${tag.tagCode} by 30 days (expiry ${nextDate}).`);
      } else if (action === 'pause') {
        await adminUpdateTagStatus(tag, 'paused');
        onNotify(`Paused tag ${tag.tagCode}.`);
      } else if (action === 'revoke') {
        await adminUpdateTagStatus(tag, 'revoked');
        setDrawerConfirmRevoke(false);
        setDrawerMoreOpen(false);
        setRowConfirmRevokeToken('');
        setRowMenuToken('');
        onNotify(`Revoked tag ${tag.tagCode}.`);
      } else if (action === 'restore') {
        const targetStatus = tag.ownerId ? 'active' : 'unactivated';
        await adminUpdateTagStatus(tag, targetStatus);
        onNotify(`Restored tag ${tag.tagCode} to ${formatStatusLabel(targetStatus)}.`);
      }
      if (source === 'row') setRowMenuToken('');
      if (source === 'drawer') setDrawerMoreOpen(false);
      await triggerReload();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : `Failed to update ${tag.tagCode}.`);
    } finally {
      if (source === 'drawer') setDrawerBusyAction('');
      else setRowBusyToken('');
    }
  };

  const buildRenewalReminderMessage = (tag: PublicTag): string => {
    const owner = tag.ownerId ? userByUid.get(tag.ownerId) : undefined;
    const greeting = owner?.displayName ? `Hi ${owner.displayName},` : 'Hello,';
    const label =
      tag.category === 'child'
        ? `Child Safety Tag (${tag.tagCode})`
        : `Vehicle Safety Tag (${tag.tagCode}${tag.vehiclePlateLast4 ? ` · *${tag.vehiclePlateLast4}` : ''})`;
    const statusDesc =
      tag.status === 'grace'
        ? `is currently in its 30-day Grace Period (expired ${tag.renewalExpiresAt || 'recently'})`
        : tag.status === 'expired'
          ? `expired on ${tag.renewalExpiresAt || 'a previous date'} and needs renewal to restore live alerts`
          : `is due for renewal on ${tag.renewalExpiresAt || 'soon'}`;
    return `${greeting} your QR Scan ${label} ${statusDesc}. Please renew from your Owner Dashboard to keep instant WhatsApp & SOS safety alerts active: ${window.location.origin}/dashboard`;
  };

  // Full-batch CSV Export
  const handleExportAllCsv = async () => {
    if (exporting) {
      exportCancelRef.current = true;
      return;
    }
    setExporting(true);
    setExportCount(0);
    exportCancelRef.current = false;

    try {
      const result = await fetchAllMatchingTagsForExport({
        filters: activeFilters,
        searchContext,
        maxRows: 2000,
        onProgress: (count) => setExportCount(count),
        shouldCancel: () => exportCancelRef.current,
      });

      if (result.cancelled) {
        onNotify(`CSV export cancelled after ${result.tags.length} rows.`);
        return;
      }

      if (result.tags.length === 0) {
        onNotify('No matching tags to export.');
        return;
      }

      const exportCols = visibleOrderedColumns.filter((c) => c.id !== 'actions');
      const headers = exportCols.map((c) => c.csvHeader);
      const csvRows = result.tags.map((tag) => {
        const priv = result.privateMap[tag.publicToken] || privateMap[tag.publicToken];
        const owner = tag.ownerId ? userByUid.get(tag.ownerId) : undefined;
        const org = tag.orgId ? orgById.get(tag.orgId) : undefined;
        const batch = tag.batchId ? batchById.get(tag.batchId) : undefined;
        const tagAlerts = alertsByToken.get(tag.publicToken) || [];
        const openFlags = (abuseByToken.get(tag.publicToken) || []).filter(
          (r) => r.status === 'open' || r.status === 'investigating',
        ).length;

        return exportCols.map((col) => {
          switch (col.id) {
            case 'tagCode':
              return `${tag.tagCode} / ${tag.publicToken}`;
            case 'owner':
              return owner ? `${owner.displayName} (${owner.email})` : tag.ownerId || 'Unclaimed';
            case 'description':
              return buildShortDescription(tag, priv, owner?.displayName || '');
            case 'category':
              return tag.category === 'child' ? 'Child' : 'Vehicle';
            case 'status':
              return formatStatusLabel(tag.status);
            case 'expiry':
              return tag.renewalExpiresAt || '';
            case 'source':
              return org
                ? `${org.name}${priv?.unitAlias ? ` (${priv.unitAlias})` : ''}`
                : 'Retail D2C';
            case 'batch':
              return batch?.batchCode || tag.batchId || 'D2C';
            case 'scratchPin':
              return priv?.activationPin || '';
            case 'safeLabel':
              return tag.category === 'child'
                ? 'Zero-PII locked'
                : tag.vehiclePlateLast4
                  ? `*${tag.vehiclePlateLast4}`
                  : priv?.privateLabel || '';
            case 'activity':
              return `${tagAlerts.length} alerts / ${openFlags} open flags`;
            case 'updatedAt':
              return tag.updatedAt ? formatShortDateTime(tag.updatedAt) : '';
            default:
              return '';
          }
        });
      });

      const dateSlug = new Date().toISOString().slice(0, 10);
      downloadCsvFile(`qrscan_tag_lookup_${dateSlug}.csv`, headers, csvRows);
      onNotify(
        result.truncated
          ? `Exported first ${result.tags.length} matching tags (safety cap reached).`
          : `Exported all ${result.tags.length} matching tags to CSV.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to export CSV.');
    } finally {
      setExporting(false);
      setExportCount(0);
      exportCancelRef.current = false;
    }
  };

  // Pagination navigation
  const handleNextPage = () => {
    if (!hasMore || !nextCursor || loading) return;
    setCursorStack((prev) => {
      const next = prev.slice(0, pageIndex + 1);
      next.push(nextCursor);
      return next;
    });
    setPageIndex((i) => i + 1);
  };

  const handlePrevPage = () => {
    if (pageIndex === 0 || loading) return;
    setPageIndex((i) => Math.max(0, i - 1));
  };

  // Triage tab definitions with accurate server counts
  const triageTabs: { key: TriageKey; label: string; count: number | undefined }[] = [
    { key: 'all', label: 'All', count: counts?.total },
    {
      key: 'needs_action',
      label: 'Needs Action',
      count: counts ? counts.grace + counts.expired : undefined,
    },
    { key: 'active', label: 'Active', count: counts?.active },
    { key: 'unactivated', label: 'Unactivated', count: counts?.unactivated },
    { key: 'grace', label: 'Grace', count: counts?.grace },
    { key: 'expired', label: 'Expired', count: counts?.expired },
    { key: 'lost_mode', label: 'Lost Mode', count: counts?.lostMode },
    { key: 'paused', label: 'Paused', count: counts?.paused },
    { key: 'revoked', label: 'Revoked', count: counts?.revoked },
  ];

  // Accurate total for footer range display
  const totalForCurrentView =
    !hasAnyFilter && counts
      ? counts.total
      : activeTriageTab === 'needs_action' &&
          !debouncedSearch &&
          categoryFilter === 'all' &&
          sourceFilter === 'all' &&
          orgFilter === 'all' &&
          batchFilter === 'all' &&
          counts
        ? counts.grace + counts.expired
        : statusFilter !== 'all' &&
            !debouncedSearch &&
            categoryFilter === 'all' &&
            sourceFilter === 'all' &&
            orgFilter === 'all' &&
            batchFilter === 'all' &&
            expiryFilter === 'all' &&
            counts
          ? statusFilter === 'active'
            ? counts.active
            : statusFilter === 'lost_mode'
              ? counts.lostMode
              : statusFilter === 'unactivated'
                ? counts.unactivated
                : statusFilter === 'paused'
                  ? counts.paused
                  : statusFilter === 'grace'
                    ? counts.grace
                    : statusFilter === 'expired'
                      ? counts.expired
                      : counts.revoked
          : null;

  const rangeStart = rows.length === 0 ? 0 : pageIndex * pageSize + 1;
  const rangeEnd = pageIndex * pageSize + rows.length;

  // Inspector context
  const drawerOwner = selectedTag?.ownerId ? userByUid.get(selectedTag.ownerId) : undefined;
  const drawerOrg = selectedTag?.orgId ? orgById.get(selectedTag.orgId) : undefined;
  const drawerBatch = selectedTag?.batchId ? batchById.get(selectedTag.batchId) : undefined;
  const drawerOrder = selectedTag
    ? orderByToken.get(selectedTag.publicToken) || orderById.get(selectedTag.batchId)
    : undefined;
  const drawerAlerts = selectedTag ? (alertsByToken.get(selectedTag.publicToken) || []).slice(0, 6) : [];
  const drawerAbuseReports = selectedTag ? abuseByToken.get(selectedTag.publicToken) || [] : [];
  const drawerPlaybook = selectedTag
    ? STATUS_PLAYBOOK.find((p) => p.status === selectedTag.status)
    : undefined;

  // Shared Filters form body (used inside mobile bottom sheet AND desktop popover)
  const renderFiltersForm = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#57534E]">Category</span>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as TagCategory | 'all')}
            className="w-full h-11 md:h-9 px-3 text-sm md:text-xs text-[#1C1917] bg-white border border-[#D6D1C7] rounded-lg focus:outline-none focus:border-[#0F766E]"
          >
            <option value="all">All categories</option>
            <option value="vehicle">Vehicle</option>
            <option value="child">Child</option>
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#57534E]">Source</span>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value as TagLookupSourceFilter)}
            className="w-full h-11 md:h-9 px-3 text-sm md:text-xs text-[#1C1917] bg-white border border-[#D6D1C7] rounded-lg focus:outline-none focus:border-[#0F766E]"
          >
            <option value="all">Retail & B2B</option>
            <option value="retail">Retail D2C</option>
            <option value="b2b">B2B Partner</option>
          </select>
        </label>

        <label className="block space-y-1 sm:col-span-2">
          <span className="text-xs font-medium text-[#57534E]">Organisation</span>
          <select
            value={orgFilter}
            onChange={(e) => setOrgFilter(e.target.value)}
            className="w-full h-11 md:h-9 px-3 text-sm md:text-xs text-[#1C1917] bg-white border border-[#D6D1C7] rounded-lg focus:outline-none focus:border-[#0F766E]"
          >
            <option value="all">All organisations</option>
            {organisations.map((o) => (
              <option key={o.orgId} value={o.orgId}>
                {o.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#57534E]">Batch</span>
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="w-full h-11 md:h-9 px-3 text-sm md:text-xs text-[#1C1917] bg-white border border-[#D6D1C7] rounded-lg focus:outline-none focus:border-[#0F766E]"
          >
            <option value="all">All batches</option>
            {batches.map((b) => (
              <option key={b.batchId} value={b.batchId}>
                {b.batchCode}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-[#57534E]">Expiry Window</span>
          <select
            value={expiryFilter}
            onChange={(e) => setExpiryFilter(e.target.value as TagLookupExpiryFilter)}
            className="w-full h-11 md:h-9 px-3 text-sm md:text-xs text-[#1C1917] bg-white border border-[#D6D1C7] rounded-lg focus:outline-none focus:border-[#0F766E]"
          >
            <option value="all">Any expiry date</option>
            <option value="expiring_30d">Expiring in 30 days</option>
            <option value="overdue">Overdue</option>
            <option value="grace_or_expired">Grace or Expired</option>
          </select>
        </label>

        <label className="block space-y-1 sm:col-span-2 md:hidden">
          <span className="text-xs font-medium text-[#57534E]">Sort Order</span>
          <select
            value={`${sortField}:${sortDir}`}
            onChange={(e) => {
              const [f, d] = e.target.value.split(':') as [TagLookupSortField, TagLookupSortDir];
              setSortField(f);
              setSortDir(d);
            }}
            className="w-full h-11 px-3 text-sm text-[#1C1917] bg-white border border-[#D6D1C7] rounded-lg focus:outline-none focus:border-[#0F766E]"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );

  // Desktop Table Cell Renderer
  const renderCell = (col: ColumnDef, tag: PublicTag, isSelectedRow: boolean) => {
    const priv = privateMap[tag.publicToken] || cachedPrivateMap[tag.publicToken];
    const owner = tag.ownerId ? userByUid.get(tag.ownerId) : undefined;
    const org = tag.orgId ? orgById.get(tag.orgId) : undefined;
    const batch = tag.batchId ? batchById.get(tag.batchId) : undefined;
    const tagAlerts = alertsByToken.get(tag.publicToken) || [];
    const openAbuse = (abuseByToken.get(tag.publicToken) || []).filter(
      (r) => r.status === 'open' || r.status === 'investigating',
    ).length;

    switch (col.id) {
      case 'tagCode':
        return (
          <td
            key={col.id}
            className={`py-2.5 px-4 whitespace-nowrap sticky left-0 z-[5] transition-colors ${
              isSelectedRow ? 'bg-[#F0F7F6]' : 'bg-white group-hover:bg-[#FAF9F6]'
            }`}
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedTag(tag)}
                className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded"
              >
                <div className="font-mono text-xs font-semibold text-[#0F766E] hover:underline">
                  {tag.tagCode}
                </div>
                <div className="font-mono text-[11px] text-[#78716C]">{tag.publicToken}</div>
              </button>
              <button
                type="button"
                title="Copy public token"
                aria-label={`Copy token ${tag.publicToken}`}
                onClick={() =>
                  void copyTextSafe(tag.publicToken, `Copied token ${tag.publicToken}.`)
                }
                className="p-1 text-[#A8A29E] hover:text-[#0F766E] rounded"
              >
                <Copy className="w-3 h-3" />
              </button>
            </div>
          </td>
        );

      case 'owner':
        return (
          <td key={col.id} className="py-2.5 px-3.5 max-w-[190px]">
            {owner ? (
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#1C1917] truncate">
                  {owner.displayName}
                </div>
                <div className="font-mono text-[11px] text-[#78716C] truncate">{owner.email}</div>
              </div>
            ) : tag.ownerId ? (
              <div className="font-mono text-[11px] text-[#57534E] truncate" title={tag.ownerId}>
                UID {tag.ownerId.slice(0, 10)}…
              </div>
            ) : (
              <span className="text-xs text-[#78716C]">Unclaimed</span>
            )}
          </td>
        );

      case 'description': {
        const desc = buildShortDescription(tag, priv, owner?.displayName || '');
        return (
          <td key={col.id} className="py-2.5 px-3.5 max-w-[260px]">
            <div className="text-xs text-[#44403C] truncate" title={desc}>
              {desc}
            </div>
          </td>
        );
      }

      case 'category':
        return (
          <td key={col.id} className="py-2.5 px-3.5 whitespace-nowrap text-xs text-[#57534E]">
            {tag.category === 'child' ? 'Child' : 'Vehicle'}
          </td>
        );

      case 'status':
        return (
          <td key={col.id} className="py-2.5 px-3.5 whitespace-nowrap">
            <TagStatusText status={tag.status} />
          </td>
        );

      case 'expiry': {
        const rel = getRelativeExpiryLabel(tag);
        return (
          <td key={col.id} className="py-2.5 px-3.5 text-right whitespace-nowrap">
            <div className="font-mono text-xs text-[#1C1917] tabular-nums">
              {tag.renewalExpiresAt || '—'}
            </div>
            {rel && (
              <div className={`font-mono text-[11px] tabular-nums ${rel.tone}`}>{rel.text}</div>
            )}
          </td>
        );
      }

      case 'source':
        return (
          <td key={col.id} className="py-2.5 px-3.5 max-w-[200px]">
            {org ? (
              <div className="min-w-0">
                <div className="text-xs text-[#1C1917] truncate" title={org.name}>
                  {org.name}
                </div>
                <div className="text-[11px] text-[#78716C] truncate">
                  {org.orgType.toUpperCase()}
                  {priv?.unitAlias ? ` · ${priv.unitAlias}` : ''}
                </div>
              </div>
            ) : (
              <span className="text-xs text-[#57534E]">Retail D2C</span>
            )}
          </td>
        );

      case 'batch':
        return (
          <td key={col.id} className="py-2.5 px-3.5 whitespace-nowrap">
            <div className="font-mono text-xs text-[#44403C]">
              {batch?.batchCode || (tag.batchId === 'd2c_direct' ? 'D2C' : tag.batchId || '—')}
            </div>
          </td>
        );

      case 'scratchPin': {
        const revealed = Boolean(revealedPins[tag.publicToken]);
        return (
          <td key={col.id} className="py-2.5 px-3.5 whitespace-nowrap">
            {priv?.activationPin ? (
              <div className="inline-flex items-center gap-1.5 font-mono text-xs text-[#1C1917] tabular-nums">
                <span>{revealed ? priv.activationPin : '••••••'}</span>
                <button
                  type="button"
                  aria-label={revealed ? 'Hide Scratch PIN' : 'Reveal Scratch PIN'}
                  onClick={() =>
                    setRevealedPins((prev) => ({
                      ...prev,
                      [tag.publicToken]: !prev[tag.publicToken],
                    }))
                  }
                  className="p-1 text-[#78716C] hover:text-[#1C1917] rounded"
                >
                  {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  aria-label={`Copy Scratch PIN for ${tag.tagCode}`}
                  onClick={() =>
                    void copyTextSafe(
                      priv.activationPin,
                      `Copied Scratch PIN for ${tag.tagCode}.`,
                    )
                  }
                  className="p-1 text-[#78716C] hover:text-[#0F766E] rounded"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <span className="text-xs text-[#A8A29E]">—</span>
            )}
          </td>
        );
      }

      case 'safeLabel':
        return (
          <td key={col.id} className="py-2.5 px-3.5 max-w-[180px]">
            {tag.category === 'child' ? (
              <span className="text-xs text-[#78716C]">Zero-PII locked</span>
            ) : (
              <span className="text-xs text-[#44403C] truncate block">
                {tag.vehiclePlateLast4 ? `*${tag.vehiclePlateLast4}` : priv?.privateLabel || '—'}
              </span>
            )}
          </td>
        );

      case 'activity':
        return (
          <td
            key={col.id}
            className="py-2.5 px-3.5 text-right whitespace-nowrap font-mono text-xs tabular-nums"
          >
            <span className="text-[#44403C]">{tagAlerts.length}</span>
            <span className="text-[#D6D1C7] mx-1">·</span>
            <span className={openAbuse > 0 ? 'text-[#B91C1C] font-semibold' : 'text-[#78716C]'}>
              {openAbuse} flag{openAbuse === 1 ? '' : 's'}
            </span>
          </td>
        );

      case 'updatedAt':
        return (
          <td
            key={col.id}
            className="py-2.5 px-3.5 text-right whitespace-nowrap font-mono text-xs text-[#78716C] tabular-nums"
          >
            {formatShortDateTime(tag.updatedAt)}
          </td>
        );

      case 'actions': {
        const busy = rowBusyToken === tag.publicToken;
        const menuOpen = rowMenuToken === tag.publicToken;
        const confirmingRevoke = rowConfirmRevokeToken === tag.publicToken;
        return (
          <td key={col.id} className="py-2.5 px-4 text-right whitespace-nowrap">
            <div className="inline-flex items-center gap-1 relative" data-row-menu-root>
              <button
                type="button"
                onClick={() => setSelectedTag(tag)}
                className="px-2.5 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F3F0EA] rounded-md transition-colors"
              >
                Details
              </button>
              <button
                type="button"
                title="Preview live finder scan screen"
                aria-label={`Scan view for ${tag.tagCode}`}
                onClick={() => onPreviewTagInFinder(tag)}
                className="p-1.5 text-[#0F766E] hover:bg-[#F0F7F6] rounded-md transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={`More actions for ${tag.tagCode}`}
                aria-expanded={menuOpen}
                onClick={() => {
                  setRowConfirmRevokeToken('');
                  setRowMenuToken((curr) => (curr === tag.publicToken ? '' : tag.publicToken));
                }}
                className="p-1.5 text-[#57534E] hover:text-[#1C1917] hover:bg-[#F3F0EA] rounded-md transition-colors"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-[#E5E1D8] rounded-xl shadow-lg py-1.5 z-30 text-left">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runSingleTagAction(tag, 'renew_1y', 'row')}
                    className="w-full px-3.5 py-2 text-xs text-[#1C1917] hover:bg-[#FAF9F6] flex items-center gap-2 disabled:opacity-50"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" />
                    Renew +1 Year
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runSingleTagAction(tag, 'extend_grace_30d', 'row')}
                    className="w-full px-3.5 py-2 text-xs text-[#1C1917] hover:bg-[#FAF9F6] flex items-center gap-2 disabled:opacity-50"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-[#B45309]" />
                    Extend Grace +30d
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const msg = buildRenewalReminderMessage(tag);
                      setRowMenuToken('');
                      void copyTextSafe(
                        msg,
                        `Copied renewal reminder for ${tag.tagCode}.`,
                        (fallback) => {
                          setSelectedTag(tag);
                          setManualReminderText(fallback);
                        },
                      );
                    }}
                    className="w-full px-3.5 py-2 text-xs text-[#1C1917] hover:bg-[#FAF9F6] flex items-center gap-2"
                  >
                    <MessageSquareText className="w-3.5 h-3.5 text-[#57534E]" />
                    Copy Renewal Reminder
                  </button>
                  <div className="my-1 border-t border-[#EFECE6]" />
                  {tag.status !== 'paused' && tag.status !== 'revoked' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runSingleTagAction(tag, 'pause', 'row')}
                      className="w-full px-3.5 py-2 text-xs text-[#44403C] hover:bg-[#FAF9F6] flex items-center gap-2 disabled:opacity-50"
                    >
                      <PauseCircle className="w-3.5 h-3.5 text-[#57534E]" />
                      Pause Tag
                    </button>
                  )}
                  {(tag.status === 'paused' || tag.status === 'revoked') && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runSingleTagAction(tag, 'restore', 'row')}
                      className="w-full px-3.5 py-2 text-xs text-[#047857] hover:bg-[#FAF9F6] flex items-center gap-2 disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore Tag
                    </button>
                  )}
                  {tag.status !== 'revoked' &&
                    (confirmingRevoke ? (
                      <div className="px-3 py-2 bg-[#FEF2F2] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void runSingleTagAction(tag, 'revoke', 'row')}
                          className="text-xs font-semibold text-[#B91C1C] hover:underline disabled:opacity-50"
                        >
                          {busy ? 'Revoking…' : 'Confirm Revoke'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRowConfirmRevokeToken('')}
                          className="text-[11px] text-[#57534E] hover:text-[#1C1917]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setRowConfirmRevokeToken(tag.publicToken)}
                        className="w-full px-3.5 py-2 text-xs text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center gap-2"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Revoke Sticker
                      </button>
                    ))}
                </div>
              )}
            </div>
          </td>
        );
      }
    }
  };

  return (
    <div
      className={`space-y-4 rounded-2xl bg-[#F7F5F0] p-3 sm:p-5 md:p-6 ${
        selectedList.length > 0 ? 'pb-24 md:pb-6' : ''
      }`}
    >
      {/* Calm Editorial Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#1C1917]">
            Support Tag Lookup
          </h2>
          <p className="text-xs sm:text-sm text-[#57534E] mt-0.5 hidden sm:block">
            Inspect owner details, manage renewals and Scratch PINs, and audit tags across retail and partner batches.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setGuideOpen((o) => !o)}
            aria-label="Toggle Status and Scratch PIN Guide"
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] md:min-h-[36px] px-2.5 md:px-3 text-xs font-medium text-[#44403C] bg-white hover:bg-[#FAF9F6] border border-[#E5E1D8] rounded-lg whitespace-nowrap shrink-0 transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#0F766E]" />
            <span className="hidden sm:inline">Guide</span>
          </button>

          <button
            type="button"
            onClick={() => void triggerReload()}
            disabled={loading}
            aria-label="Refresh tags"
            className="inline-flex items-center justify-center min-h-[40px] min-w-[40px] md:min-h-[36px] md:min-w-[36px] text-[#44403C] bg-white hover:bg-[#FAF9F6] border border-[#E5E1D8] disabled:opacity-50 rounded-lg shrink-0 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => void handleExportAllCsv()}
            aria-label="Export all matching tags to CSV"
            className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] md:min-h-[36px] px-3 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
              exporting
                ? 'text-[#991B1B] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA]'
                : 'text-white bg-[#0F766E] hover:bg-[#115E59]'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {exporting ? `${exportCount}… Cancel` : <><span className="hidden sm:inline">Export </span>CSV</>}
            </span>
          </button>
        </div>
      </div>

      {/* Collapsible Status Lifecycle & Scratch PIN Playbook */}
      {guideOpen && (
        <div className="bg-white border border-[#E5E1D8] rounded-xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3 border-b border-[#EFECE6] flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-[#1C1917]">
              Status Playbook & Scratch PIN Guide
            </div>
            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="min-h-[36px] px-2 text-xs text-[#57534E] hover:text-[#1C1917]"
            >
              Close
            </button>
          </div>
          <div className="px-4 sm:px-5 py-3 border-b border-[#EFECE6] text-xs text-[#44403C] leading-relaxed bg-[#FAF9F6]">
            <span className="font-semibold text-[#1C1917]">Why does a Scratch PIN exist?</span>{' '}
            Every sticker includes a private 6-digit PIN under a scratch coating. It proves physical ownership during{' '}
            <span className="font-medium text-[#1C1917]">first-time activation</span> so strangers scanning an unclaimed QR cannot hijack it. Once Active, the PIN is never needed again — only share it after verifying a buyer or partner coordinator.
          </div>
          <div className="divide-y divide-[#EFECE6] md:hidden">
            {STATUS_PLAYBOOK.map((item) => (
              <div key={item.status} className="p-4 space-y-1 text-xs">
                <TagStatusText status={item.status} />
                <div className="text-[#44403C]">{item.meaning}</div>
                <div className="text-[#1C1917] font-medium">Action: {item.action}</div>
                <div className="text-[#78716C]">Before: {item.preAction} · After: {item.postAction}</div>
              </div>
            ))}
          </div>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#EFECE6] bg-[#FAF9F6] text-[11px] font-semibold text-[#57534E]">
                  <th className="py-2.5 px-5 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-3">Meaning</th>
                  <th className="py-2.5 px-3">Pre-Action</th>
                  <th className="py-2.5 px-3">Recommended Action</th>
                  <th className="py-2.5 px-5">Post-Action Result</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE6]">
                {STATUS_PLAYBOOK.map((item) => (
                  <tr key={item.status} className="align-top">
                    <td className="py-2.5 px-5 whitespace-nowrap">
                      <TagStatusText status={item.status} />
                    </td>
                    <td className="py-2.5 px-3 text-[#44403C]">{item.meaning}</td>
                    <td className="py-2.5 px-3 text-[#57534E]">{item.preAction}</td>
                    <td className="py-2.5 px-3 text-[#1C1917] font-medium">{item.action}</td>
                    <td className="py-2.5 px-5 text-[#57534E]">{item.postAction}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Horizontal Scrollable Triage Tabs (puts tags immediately above the fold!) */}
      <div className="border-b border-[#E5E1D8] -mx-3 px-3 sm:mx-0 sm:px-0 overflow-x-auto">
        <div role="tablist" aria-label="Filter tags by status" className="flex items-center gap-1 min-w-max">
          {triageTabs.map((tab) => {
            const isActive = activeTriageTab === tab.key;
            const isUrgent =
              (tab.key === 'needs_action' || tab.key === 'lost_mode') &&
              typeof tab.count === 'number' &&
              tab.count > 0;
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => handleSelectTriageTab(tab.key)}
                className={`relative min-h-[44px] md:min-h-[40px] px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F766E] ${
                  isActive
                    ? 'text-[#0F766E] font-semibold'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== undefined && (
                  <span
                    className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                      isActive
                        ? 'text-[#0F766E]'
                        : isUrgent
                          ? 'text-[#B45309] font-semibold'
                          : 'text-[#78716C]'
                    }`}
                  >
                    {tab.count.toLocaleString('en-IN')}
                  </span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-2 right-2 bottom-0 h-[2px] bg-[#0F766E] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {countsError && (
        <div className="px-3.5 py-2 rounded-lg bg-[#FEF3C7] text-xs text-[#92400E] flex items-center justify-between gap-2">
          <span>Counts unavailable: {countsError}</span>
          <button type="button" onClick={() => void loadCounts()} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      {/* Unified Search + Filters Sheet Trigger + Desktop Columns Manager */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search tag code (QRS-V4821), token, owner, or batch…"
              className="w-full h-11 md:h-10 pl-9 pr-9 text-sm md:text-xs text-[#1C1917] placeholder:text-[#78716C] bg-white border border-[#E5E1D8] rounded-xl focus:outline-none focus:border-[#0F766E]"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchInput('')}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#78716C] hover:text-[#1C1917] absolute right-1 top-1/2 -translate-y-1/2"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Filters Button (opens bottom sheet on mobile, popover on desktop) */}
          <div ref={filtersPopoverRef} className="relative shrink-0">
            <button
              type="button"
              aria-expanded={filtersOpen}
              onClick={() => {
                setColumnsOpen(false);
                setFiltersOpen((o) => !o);
              }}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] md:min-h-[40px] px-3 text-xs font-medium border rounded-xl whitespace-nowrap shrink-0 transition-colors ${
                secondaryFilterChips.length > 0 || filtersOpen
                  ? 'text-[#0F766E] bg-[#F0F7F6] border-[#99CFC9]'
                  : 'text-[#1C1917] bg-white hover:bg-[#FAF9F6] border-[#E5E1D8]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Filters</span>
              {secondaryFilterChips.length > 0 && (
                <span className="font-mono text-[11px] font-semibold tabular-nums">
                  ({secondaryFilterChips.length})
                </span>
              )}
            </button>

            {/* Desktop Filters Popover */}
            {filtersOpen && (
              <div className="hidden md:block absolute right-0 mt-1.5 w-[380px] bg-white border border-[#E5E1D8] rounded-xl shadow-xl z-30 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#1C1917]">Filter tags</span>
                  {hasAnyFilter && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="text-xs font-medium text-[#0F766E] hover:underline"
                    >
                      Clear all
                    </button>
                  )}
                </div>
                {renderFiltersForm()}
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setFiltersOpen(false)}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Desktop Columns Manager Popover */}
          <div ref={columnsRef} className="relative hidden md:block shrink-0">
            <button
              type="button"
              aria-expanded={columnsOpen}
              onClick={() => {
                setFiltersOpen(false);
                setColumnsOpen((o) => !o);
              }}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 text-xs font-medium text-[#1C1917] bg-white hover:bg-[#FAF9F6] border border-[#E5E1D8] rounded-xl whitespace-nowrap shrink-0 transition-colors"
            >
              <Columns3 className="w-3.5 h-3.5 text-[#0F766E]" />
              <span>Columns</span>
              <span className="font-mono text-[11px] text-[#78716C] tabular-nums">
                {visibleColumns.length}/{COLUMN_DEFS.length}
              </span>
            </button>

            {columnsOpen && (
              <div className="absolute right-0 mt-1.5 w-80 bg-white border border-[#E5E1D8] rounded-xl shadow-xl z-30 overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-[#EFECE6] bg-[#FAF9F6] flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#1C1917]">Customize Columns</div>
                    <div className="text-[11px] text-[#78716C]">
                      Drag rows or use arrows to reorder
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={resetColumnsToDefault}
                    className="text-[11px] font-semibold text-[#0F766E] hover:underline whitespace-nowrap"
                  >
                    Reset
                  </button>
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-[#F3F0EA]">
                  {columnOrder.map((colId, idx) => {
                    const def = COLUMN_MAP[colId];
                    const checked = visibleColumns.includes(colId);
                    const isDragOver = dragOverColId === colId && dragColId !== colId;
                    return (
                      <div
                        key={colId}
                        draggable
                        onDragStart={(e) => {
                          setDragColId(colId);
                          e.dataTransfer.effectAllowed = 'move';
                          try {
                            e.dataTransfer.setData('text/plain', colId);
                          } catch {
                            // Ignore restricted drag dataTransfer environments
                          }
                        }}
                        onDragOver={(e) => {
                          e.preventDefault();
                          if (dragOverColId !== colId) setDragOverColId(colId);
                        }}
                        onDragLeave={() => {
                          if (dragOverColId === colId) setDragOverColId(null);
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          handleColumnDrop(colId);
                        }}
                        onDragEnd={() => {
                          setDragColId(null);
                          setDragOverColId(null);
                        }}
                        className={`px-3 py-2 flex items-center justify-between gap-2 bg-white hover:bg-[#FAF9F6] cursor-grab active:cursor-grabbing ${
                          isDragOver ? 'border-t-2 border-t-[#0F766E]' : ''
                        } ${dragColId === colId ? 'opacity-50' : ''}`}
                      >
                        <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                          <GripVertical className="w-3.5 h-3.5 text-[#A8A29E] shrink-0" />
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={Boolean(def.locked)}
                            onChange={() => toggleColumnVisibility(colId)}
                            className="w-3.5 h-3.5 accent-[#0F766E] rounded shrink-0"
                          />
                          <span className="text-xs text-[#1C1917] truncate">{def.label}</span>
                          {def.locked && (
                            <span className="text-[10px] font-mono text-[#A8A29E] shrink-0">
                              locked
                            </span>
                          )}
                        </label>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            aria-label={`Move ${def.label} up`}
                            disabled={idx === 0}
                            onClick={() => moveColumn(colId, -1)}
                            className="p-1 text-[#78716C] hover:text-[#1C1917] disabled:opacity-30 rounded"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${def.label} down`}
                            disabled={idx === columnOrder.length - 1}
                            onClick={() => moveColumn(colId, 1)}
                            className="p-1 text-[#78716C] hover:text-[#1C1917] disabled:opacity-30 rounded"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Removable Active Filter Summary (only rendered when secondary filters apply) */}
        {(secondaryFilterChips.length > 0 || (exactMatch && !loading) || (usedFallback && !loading)) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {secondaryFilterChips.map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={chip.onRemove}
                className="inline-flex items-center gap-1 min-h-[30px] px-2.5 text-xs font-medium text-[#0F766E] bg-[#F0F7F6] hover:bg-[#E1F1EE] rounded-lg transition-colors"
              >
                <span className="truncate max-w-[180px]">{chip.label}</span>
                <X className="w-3 h-3 shrink-0" />
              </button>
            ))}
            {secondaryFilterChips.length > 1 && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs font-medium text-[#57534E] hover:text-[#1C1917] underline px-1"
              >
                Clear all
              </button>
            )}
            {exactMatch && !loading && !loadError && (
              <span className="text-[11px] text-[#57534E]">Exact code/token lookup matched.</span>
            )}
            {usedFallback && !loading && !loadError && (
              <span className="text-[11px] text-[#78716C]">Showing sorted cursor scan results.</span>
            )}
          </div>
        )}
      </div>

      {/* Desktop Inline Bulk Action Bar */}
      {selectedList.length > 0 && (
        <div className="hidden md:flex items-center justify-between gap-3 px-4 py-2.5 bg-[#F0F7F6] border border-[#B2DFDA] rounded-xl">
          {pendingBulkAction ? (
            <>
              <span className="text-xs font-medium text-[#134E4A]">
                Confirm: {BULK_ACTION_LABELS[pendingBulkAction].confirm}{' '}
                <span className="font-mono font-bold tabular-nums">{selectedList.length}</span>{' '}
                selected tag{selectedList.length === 1 ? '' : 's'}?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleConfirmBulkAction()}
                  className={`min-h-[34px] px-3.5 text-xs font-semibold text-white rounded-lg disabled:opacity-50 ${
                    pendingBulkAction === 'revoke'
                      ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                      : 'bg-[#0F766E] hover:bg-[#115E59]'
                  }`}
                >
                  {bulkBusy ? 'Applying…' : 'Confirm'}
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => setPendingBulkAction(null)}
                  className="min-h-[34px] px-3 text-xs font-medium text-[#44403C] bg-white border border-[#D6D1C7] hover:bg-[#FAF9F6] rounded-lg"
                >
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <>
              <span className="text-xs font-semibold text-[#134E4A] font-mono tabular-nums">
                {selectedList.length} selected
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPendingBulkAction('renew_1y')}
                  className="min-h-[32px] px-3 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg"
                >
                  Renew +1 Yr
                </button>
                <button
                  type="button"
                  onClick={() => setPendingBulkAction('extend_grace_30d')}
                  className="min-h-[32px] px-3 text-xs font-medium text-[#92400E] bg-white hover:bg-[#FFFBEB] border border-[#E5E1D8] rounded-lg"
                >
                  Extend +30d
                </button>
                <button
                  type="button"
                  onClick={() => setPendingBulkAction('pause')}
                  className="min-h-[32px] px-3 text-xs font-medium text-[#44403C] bg-white hover:bg-[#FAF9F6] border border-[#E5E1D8] rounded-lg"
                >
                  Pause
                </button>
                <button
                  type="button"
                  onClick={() => setPendingBulkAction('restore')}
                  className="min-h-[32px] px-3 text-xs font-medium text-[#047857] bg-white hover:bg-[#ECFDF5] border border-[#E5E1D8] rounded-lg"
                >
                  Restore
                </button>
                <button
                  type="button"
                  onClick={() => setPendingBulkAction('revoke')}
                  className="min-h-[32px] px-3 text-xs font-semibold text-[#B91C1C] bg-white hover:bg-[#FEF2F2] border border-[#E5E1D8] rounded-lg"
                >
                  Revoke
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedTokens({});
                    setPendingBulkAction(null);
                  }}
                  className="min-h-[32px] px-2 text-xs text-[#57534E] hover:text-[#1C1917]"
                >
                  Clear
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* MOBILE CARD FEED (< 768px)                                        */}
      {/* ================================================================= */}
      <div className="md:hidden space-y-2.5">
        {loading ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className="bg-white border border-[#E5E1D8] rounded-2xl p-4 space-y-2.5 animate-pulse"
            >
              <div className="flex items-center justify-between">
                <div className="h-4 w-24 bg-[#EAE6DE] rounded" />
                <div className="h-3.5 w-16 bg-[#EAE6DE] rounded" />
              </div>
              <div className="h-3.5 w-3/4 bg-[#F3F0EA] rounded" />
              <div className="h-3 w-1/2 bg-[#F3F0EA] rounded" />
            </div>
          ))
        ) : loadError ? (
          <div className="bg-white border border-[#E5E1D8] rounded-2xl p-8 text-center">
            <ShieldAlert className="w-7 h-7 text-[#B91C1C] mx-auto mb-2" />
            <div className="text-sm font-semibold text-[#1C1917]">Unable to load tags</div>
            <p className="text-xs text-[#57534E] mt-1">{loadError}</p>
            <button
              type="button"
              onClick={() => setRefreshNonce((n) => n + 1)}
              className="mt-4 min-h-[44px] px-5 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-xl"
            >
              Retry
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="bg-white border border-[#E5E1D8] rounded-2xl p-8 text-center">
            <div className="text-sm font-semibold text-[#1C1917]">
              {hasAnyFilter ? 'No matching tags' : 'No QR tags issued yet'}
            </div>
            <p className="text-xs text-[#57534E] mt-1">
              {hasAnyFilter
                ? 'Try clearing filters or double-checking the Tag Code format.'
                : 'Generate a batch or complete a tag order to see tags here.'}
            </p>
            {hasAnyFilter && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="mt-4 min-h-[44px] px-4 text-xs font-semibold text-[#0F766E] bg-[#F0F7F6] rounded-xl"
              >
                Clear All Filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between px-1 text-[11px] text-[#78716C]">
              <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allCurrentPageSelected}
                  ref={(el) => {
                    if (el) el.indeterminate = someCurrentPageSelected;
                  }}
                  onChange={toggleSelectAllPage}
                  className="w-4 h-4 accent-[#0F766E] rounded"
                />
                <span>Select page ({rows.length})</span>
              </label>
              <span className="font-mono tabular-nums">
                {totalForCurrentView !== null
                  ? `${rangeStart}–${rangeEnd} of ${totalForCurrentView.toLocaleString('en-IN')}`
                  : `${rangeStart}–${rangeEnd}`}
              </span>
            </div>

            {rows.map((tag) => {
              const priv = privateMap[tag.publicToken] || cachedPrivateMap[tag.publicToken];
              const owner = tag.ownerId ? userByUid.get(tag.ownerId) : undefined;
              const rel = getRelativeExpiryLabel(tag);
              const alertCount = (alertsByToken.get(tag.publicToken) || []).length;
              const openAbuse = (abuseByToken.get(tag.publicToken) || []).filter(
                (r) => r.status === 'open' || r.status === 'investigating',
              ).length;
              const checked = Boolean(selectedTokens[tag.publicToken]);
              const summary = buildShortDescription(tag, priv, owner?.displayName || '');

              return (
                <div
                  key={tag.publicToken}
                  className={`bg-white border rounded-2xl transition-colors flex items-stretch overflow-hidden ${
                    checked ? 'border-[#0F766E] bg-[#FAFDFC]' : 'border-[#E5E1D8]'
                  }`}
                >
                  <label
                    className="w-11 shrink-0 flex items-start justify-center pt-4 cursor-pointer active:bg-[#F3F0EA]"
                    aria-label={`Select ${tag.tagCode}`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelectRow(tag)}
                      className="w-4 h-4 accent-[#0F766E] rounded"
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => setSelectedTag(tag)}
                    className="flex-1 min-w-0 py-3.5 pr-4 text-left active:bg-[#FAF9F6] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F766E]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-[#0F766E]">
                        {tag.tagCode}
                      </span>
                      <TagStatusText status={tag.status} />
                    </div>

                    <div className="mt-1 text-xs text-[#44403C] line-clamp-1">{summary}</div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#78716C] font-mono tabular-nums">
                      <span className="font-sans capitalize text-[#57534E]">{tag.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className={rel?.tone || 'text-[#57534E]'}>
                        {tag.renewalExpiresAt ? `${tag.renewalExpiresAt}${rel ? ` (${rel.text})` : ''}` : 'No expiry'}
                      </span>
                      {(alertCount > 0 || openAbuse > 0) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className={openAbuse > 0 ? 'text-[#B91C1C] font-semibold' : ''}>
                            {alertCount} alert{alertCount === 1 ? '' : 's'}
                            {openAbuse > 0 ? ` · ${openAbuse} flag` : ''}
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`Inspect ${tag.tagCode}`}
                    onClick={() => setSelectedTag(tag)}
                    className="w-9 shrink-0 flex items-center justify-center text-[#A8A29E] active:bg-[#FAF9F6]"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* ================================================================= */}
      {/* DESKTOP DATA TABLE (>= 768px)                                     */}
      {/* ================================================================= */}
      <div className="hidden md:block bg-white border border-[#E5E1D8] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-10 bg-[#FAF9F6] border-b border-[#E5E1D8]">
              <tr className="text-[11px] font-semibold text-[#57534E]">
                <th className="py-2.5 pl-4 pr-2 w-10 bg-[#FAF9F6]">
                  <input
                    type="checkbox"
                    aria-label="Select all tags on this page"
                    checked={allCurrentPageSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = someCurrentPageSelected;
                    }}
                    onChange={toggleSelectAllPage}
                    className="w-3.5 h-3.5 accent-[#0F766E] rounded cursor-pointer"
                  />
                </th>
                {visibleOrderedColumns.map((col) => {
                  const isSorted = col.sortField && sortField === col.sortField;
                  const isStickyTag = col.id === 'tagCode';
                  return (
                    <th
                      key={col.id}
                      className={`py-2.5 whitespace-nowrap ${
                        isStickyTag ? 'px-4 sticky left-0 z-20 bg-[#FAF9F6]' : 'px-3.5'
                      } ${col.id === 'actions' ? 'px-4' : ''} ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      {col.sortField ? (
                        <button
                          type="button"
                          onClick={() => handleSort(col.sortField!)}
                          className={`inline-flex items-center gap-1 hover:text-[#1C1917] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded ${
                            col.align === 'right' ? 'flex-row-reverse' : ''
                          }`}
                        >
                          <span>{col.label}</span>
                          {isSorted ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="w-3 h-3 text-[#0F766E]" />
                            ) : (
                              <ArrowDown className="w-3 h-3 text-[#0F766E]" />
                            )
                          ) : (
                            <ArrowUpDown className="w-3 h-3 text-[#A8A29E]" />
                          )}
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody className="divide-y divide-[#F0EDE6]">
              {loading ? (
                Array.from({ length: Math.min(pageSize, 8) }).map((_, i) => (
                  <tr key={i} className="h-[48px]">
                    <td className="pl-4 pr-2">
                      <div className="w-3.5 h-3.5 bg-[#EAE6DE] rounded animate-pulse" />
                    </td>
                    {visibleOrderedColumns.map((col) => (
                      <td key={col.id} className="px-3.5">
                        <div className="h-3.5 bg-[#EAE6DE] rounded animate-pulse max-w-[140px]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : loadError ? (
                <tr>
                  <td colSpan={visibleOrderedColumns.length + 1} className="p-12 text-center">
                    <ShieldAlert className="w-7 h-7 text-[#B91C1C] mx-auto mb-2" />
                    <div className="text-sm font-semibold text-[#1C1917]">Unable to load tags</div>
                    <p className="text-xs text-[#57534E] mt-1 max-w-md mx-auto">{loadError}</p>
                    <button
                      type="button"
                      onClick={() => setRefreshNonce((n) => n + 1)}
                      className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-lg"
                    >
                      Retry
                    </button>
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={visibleOrderedColumns.length + 1} className="p-12 text-center">
                    <div className="text-sm font-semibold text-[#1C1917]">
                      {hasAnyFilter ? 'No tags match these filters' : 'No QR tags issued yet'}
                    </div>
                    <p className="text-xs text-[#57534E] mt-1">
                      {hasAnyFilter
                        ? 'Try clearing a filter or checking the exact Tag Code format (e.g., QRS-V4821).'
                        : 'Generate a batch in Batch Generator or complete a tag order to populate this table.'}
                    </p>
                    {hasAnyFilter && (
                      <button
                        type="button"
                        onClick={clearAllFilters}
                        className="mt-4 px-3.5 py-2 text-xs font-semibold text-[#0F766E] bg-[#F0F7F6] hover:bg-[#E1F1EE] rounded-lg"
                      >
                        Clear All Filters
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                rows.map((tag) => {
                  const checked = Boolean(selectedTokens[tag.publicToken]);
                  const isActiveDrawer = selectedTag?.publicToken === tag.publicToken;
                  const isSelectedRow = checked || isActiveDrawer;
                  return (
                    <tr
                      key={tag.publicToken}
                      className={`group h-[48px] transition-colors ${
                        isSelectedRow ? 'bg-[#F0F7F6]' : 'hover:bg-[#FAF9F6]'
                      }`}
                    >
                      <td className="pl-4 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Select ${tag.tagCode}`}
                          checked={checked}
                          onChange={() => toggleSelectRow(tag)}
                          className="w-3.5 h-3.5 accent-[#0F766E] rounded cursor-pointer"
                        />
                      </td>
                      {visibleOrderedColumns.map((col) => renderCell(col, tag, isSelectedRow))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Shared Pagination Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#57534E]">
          <span className="font-mono tabular-nums">
            {rows.length === 0
              ? 'Showing 0 tags'
              : totalForCurrentView !== null
                ? `Showing ${rangeStart}–${rangeEnd} of ${totalForCurrentView.toLocaleString('en-IN')}`
                : `Showing ${rangeStart}–${rangeEnd}${hasMore ? '+' : ''}`}
          </span>

          <label className="hidden sm:inline-flex items-center gap-1.5">
            <span>Rows:</span>
            <select
              aria-label="Rows per page"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              className="h-8 px-2 text-xs font-mono text-[#1C1917] bg-white border border-[#E5E1D8] rounded-lg focus:outline-none focus:border-[#0F766E]"
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            disabled={pageIndex === 0 || loading}
            onClick={handlePrevPage}
            className="inline-flex items-center gap-1 min-h-[40px] md:min-h-[34px] px-3 text-xs font-medium text-[#1C1917] bg-white hover:bg-[#FAF9F6] border border-[#E5E1D8] disabled:opacity-40 rounded-lg"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Prev
          </button>
          <span className="font-mono text-xs text-[#57534E] tabular-nums px-1">
            {pageIndex + 1}
          </span>
          <button
            type="button"
            disabled={!hasMore || !nextCursor || loading}
            onClick={handleNextPage}
            className="inline-flex items-center gap-1 min-h-[40px] md:min-h-[34px] px-3 text-xs font-medium text-[#1C1917] bg-white hover:bg-[#FAF9F6] border border-[#E5E1D8] disabled:opacity-40 rounded-lg"
          >
            Next
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* MOBILE FLOATING BULK ACTION BAR (< 768px, <= 15% sticky height)   */}
      {/* ================================================================= */}
      {selectedList.length > 0 && !selectedTag && (
        <div className="md:hidden fixed bottom-3 left-3 right-3 z-40 bg-[#1C1917] text-white rounded-2xl shadow-2xl px-3.5 py-2.5">
          {pendingBulkAction ? (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs leading-snug">
                {BULK_ACTION_LABELS[pendingBulkAction].label}{' '}
                <strong className="font-mono">{selectedList.length}</strong> tag
                {selectedList.length === 1 ? '' : 's'}?
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => void handleConfirmBulkAction()}
                  className={`min-h-[38px] px-3 text-xs font-semibold text-white rounded-xl disabled:opacity-50 ${
                    pendingBulkAction === 'revoke' ? 'bg-[#B91C1C]' : 'bg-[#0F766E]'
                  }`}
                >
                  {bulkBusy ? '…' : 'Confirm'}
                </button>
                <button
                  type="button"
                  disabled={bulkBusy}
                  onClick={() => setPendingBulkAction(null)}
                  className="min-h-[38px] px-2.5 text-xs text-stone-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2" ref={bulkMoreRef}>
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  aria-label="Clear selection"
                  onClick={() => {
                    setSelectedTokens({});
                    setBulkMoreOpen(false);
                  }}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
                <span className="font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                  {selectedList.length} selected
                </span>
              </div>

              <div className="flex items-center gap-1.5 relative">
                <button
                  type="button"
                  onClick={() => setPendingBulkAction('renew_1y')}
                  className="min-h-[38px] px-3 text-xs font-semibold bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl whitespace-nowrap"
                >
                  Renew
                </button>
                <button
                  type="button"
                  aria-expanded={bulkMoreOpen}
                  onClick={() => setBulkMoreOpen((o) => !o)}
                  className="min-h-[38px] px-3 text-xs font-medium bg-white/15 hover:bg-white/25 text-white rounded-xl whitespace-nowrap"
                >
                  More
                </button>

                {bulkMoreOpen && (
                  <div className="absolute right-0 bottom-full mb-2 w-48 bg-white text-[#1C1917] border border-[#E5E1D8] rounded-xl shadow-2xl py-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setBulkMoreOpen(false);
                        setPendingBulkAction('extend_grace_30d');
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium hover:bg-[#FAF9F6]"
                    >
                      Extend Grace +30d
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBulkMoreOpen(false);
                        setPendingBulkAction('pause');
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium hover:bg-[#FAF9F6]"
                    >
                      Pause Selected
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBulkMoreOpen(false);
                        setPendingBulkAction('restore');
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-medium text-[#047857] hover:bg-[#FAF9F6]"
                    >
                      Restore Selected
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBulkMoreOpen(false);
                        setPendingBulkAction('revoke');
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
                    >
                      Revoke Selected
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* MOBILE FILTERS BOTTOM SHEET (< 768px)                             */}
      {/* ================================================================= */}
      {filtersOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setFiltersOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Filter and sort tags"
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-2xl h-[75vh] flex flex-col shadow-2xl border-t border-slate-200"
          >
            <div className="pt-2.5 pb-1 flex justify-center">
              <div className="w-10 h-1 bg-[#D6D1C7] rounded-full" />
            </div>
            <div className="px-5 py-3 border-b border-[#EFECE6] flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#1C1917]">Filters & Sort</h3>
              <button
                type="button"
                aria-label="Close filters"
                onClick={() => setFiltersOpen(false)}
                className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#57534E]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">{renderFiltersForm()}</div>
            <div className="px-5 py-4 border-t border-[#EFECE6] flex items-center gap-3 bg-white">
              <button
                type="button"
                onClick={() => {
                  clearAllFilters();
                  setFiltersOpen(false);
                }}
                className="min-h-[46px] px-4 text-sm font-medium text-[#44403C] bg-[#F7F5F0] rounded-xl"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="flex-1 min-h-[46px] text-sm font-semibold text-white bg-[#0F766E] rounded-xl"
              >
                Show Results
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ADAPTIVE INSPECTOR: 75vh sheet on mobile, 75vw drawer on desktop   */}
      {/* ================================================================= */}
      {selectedTag && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={() => setSelectedTag(null)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`Tag details for ${selectedTag.tagCode}`}
            onClick={(e) => e.stopPropagation()}
            className="w-full h-[75vh] md:h-full md:w-[75vw] bg-white rounded-t-2xl md:rounded-none md:border-l border-slate-200 shadow-2xl flex flex-col transition-transform duration-200 motion-reduce:transition-none"
          >
            {/* Sticky Sheet Header */}
            <div className="px-5 py-3.5 border-b border-[#EFECE6] flex items-start justify-between gap-3 shrink-0 bg-white">
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-base font-bold text-[#1C1917]">
                    {selectedTag.tagCode}
                  </span>
                  <span aria-hidden="true" className="text-[#D6D1C7]">
                    ·
                  </span>
                  <TagStatusText status={selectedTag.status} />
                </div>
                <div className="flex items-center gap-1.5 font-mono text-xs text-[#78716C]">
                  <span className="truncate">{selectedTag.publicToken}</span>
                  <button
                    type="button"
                    aria-label="Copy public token"
                    onClick={() =>
                      void copyTextSafe(
                        selectedTag.publicToken,
                        `Copied token ${selectedTag.publicToken}.`,
                      )
                    }
                    className="p-1 text-[#78716C] hover:text-[#0F766E] shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close inspector"
                onClick={() => setSelectedTag(null)}
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-[#57534E] hover:bg-[#FAF9F6] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Editorial Body */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#EFECE6]">
              {/* Summary + QR Preview */}
              <div className="p-5 space-y-4">
                <p className="text-sm text-[#1C1917] leading-relaxed">
                  {buildShortDescription(
                    selectedTag,
                    drawerPrivate || undefined,
                    drawerOwner?.displayName || '',
                  )}
                </p>

                <div className="flex items-center gap-4">
                  <div className="p-2 bg-white border border-[#E5E1D8] rounded-xl shrink-0">
                    <QRCodeSVG
                      value={`${window.location.origin}/t/${selectedTag.publicToken}`}
                      size={84}
                      level="M"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="text-[11px] font-medium text-[#78716C]">Scan Link</div>
                    <div className="font-mono text-[11px] text-[#44403C] break-all">
                      {`${window.location.origin}/t/${selectedTag.publicToken}`}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void copyTextSafe(
                            `${window.location.origin}/t/${selectedTag.publicToken}`,
                            'Copied scan URL.',
                          )
                        }
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 text-xs font-medium text-[#44403C] bg-[#F7F5F0] hover:bg-[#EFECE6] rounded-lg"
                      >
                        <Copy className="w-3 h-3" />
                        Copy Link
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewTagInFinder(selectedTag)}
                        className="hidden md:inline-flex items-center gap-1 min-h-[34px] px-2.5 text-xs font-semibold text-[#0F766E] bg-[#F0F7F6] hover:bg-[#E1F1EE] rounded-lg"
                      >
                        <Smartphone className="w-3 h-3" />
                        Test Scan View
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Desktop Inline Lifecycle Actions */}
              <div className="hidden md:block p-5 space-y-3 bg-[#FAF9F6]">
                <div className="text-xs font-semibold text-[#1C1917]">Lifecycle Actions</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={Boolean(drawerBusyAction)}
                    onClick={() => void runSingleTagAction(selectedTag, 'renew_1y', 'drawer')}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 rounded-lg"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {drawerBusyAction === 'renew_1y' ? 'Renewing…' : 'Renew +1 Year'}
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(drawerBusyAction)}
                    onClick={() =>
                      void runSingleTagAction(selectedTag, 'extend_grace_30d', 'drawer')
                    }
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-medium text-[#92400E] bg-white hover:bg-[#FFFBEB] border border-[#E5E1D8] disabled:opacity-50 rounded-lg"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    {drawerBusyAction === 'extend_grace_30d' ? 'Extending…' : 'Extend +30d'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const msg = buildRenewalReminderMessage(selectedTag);
                      setManualReminderText('');
                      void copyTextSafe(
                        msg,
                        `Copied renewal reminder for ${selectedTag.tagCode}.`,
                        (fallback) => setManualReminderText(fallback),
                      );
                    }}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-medium text-[#44403C] bg-white hover:bg-[#F7F5F0] border border-[#E5E1D8] rounded-lg"
                  >
                    <MessageSquareText className="w-3.5 h-3.5" />
                    Copy Reminder
                  </button>

                  {selectedTag.status !== 'paused' && selectedTag.status !== 'revoked' && (
                    <button
                      type="button"
                      disabled={Boolean(drawerBusyAction)}
                      onClick={() => void runSingleTagAction(selectedTag, 'pause', 'drawer')}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-medium text-[#44403C] bg-white hover:bg-[#F7F5F0] border border-[#E5E1D8] disabled:opacity-50 rounded-lg"
                    >
                      <PauseCircle className="w-3.5 h-3.5" />
                      {drawerBusyAction === 'pause' ? 'Pausing…' : 'Pause'}
                    </button>
                  )}

                  {(selectedTag.status === 'paused' || selectedTag.status === 'revoked') && (
                    <button
                      type="button"
                      disabled={Boolean(drawerBusyAction)}
                      onClick={() => void runSingleTagAction(selectedTag, 'restore', 'drawer')}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-3 text-xs font-semibold text-[#047857] bg-white hover:bg-[#ECFDF5] border border-[#E5E1D8] disabled:opacity-50 rounded-lg"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {drawerBusyAction === 'restore' ? 'Restoring…' : 'Restore'}
                    </button>
                  )}

                  {selectedTag.status !== 'revoked' &&
                    (drawerConfirmRevoke ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={Boolean(drawerBusyAction)}
                          onClick={() => void runSingleTagAction(selectedTag, 'revoke', 'drawer')}
                          className="min-h-[36px] px-3 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-50 rounded-lg"
                        >
                          {drawerBusyAction === 'revoke' ? 'Revoking…' : 'Confirm Revoke'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrawerConfirmRevoke(false)}
                          className="min-h-[36px] px-2.5 text-xs text-[#57534E]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDrawerConfirmRevoke(true)}
                        className="min-h-[36px] px-3 text-xs font-semibold text-[#B91C1C] bg-white hover:bg-[#FEF2F2] border border-[#E5E1D8] rounded-lg"
                      >
                        Revoke
                      </button>
                    ))}
                </div>

                {drawerPlaybook && (
                  <p className="text-xs text-[#57534E] leading-relaxed">
                    <span className="font-semibold text-[#1C1917]">Next step:</span>{' '}
                    {drawerPlaybook.action}
                  </p>
                )}
              </div>

              {/* Manual Copy Fallback (shown only if clipboard API is blocked) */}
              {manualReminderText && (
                <div className="p-5 bg-[#FAF9F6] space-y-1.5">
                  <div className="text-xs font-medium text-[#57534E]">
                    Copy this reminder manually:
                  </div>
                  <textarea
                    readOnly
                    value={manualReminderText}
                    rows={3}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full text-xs text-[#1C1917] bg-white border border-[#D6D1C7] rounded-lg p-2.5"
                  />
                </div>
              )}

              {/* Identity & Ownership */}
              <div className="p-5 space-y-3">
                <div className="text-xs font-semibold text-[#1C1917]">Identity & Ownership</div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                  <div>
                    <dt className="text-[11px] text-[#78716C]">Owner</dt>
                    <dd className="mt-0.5 font-medium text-[#1C1917]">
                      {drawerOwner?.displayName ||
                        (selectedTag.ownerId ? 'Registered User' : 'Unclaimed')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#78716C]">Email</dt>
                    <dd className="mt-0.5 font-mono text-[11px] text-[#44403C] break-all">
                      {drawerOwner?.email || (selectedTag.ownerId ? selectedTag.ownerId : '—')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#78716C]">Phone</dt>
                    <dd className="mt-0.5 font-mono text-xs text-[#1C1917] flex items-center gap-1.5">
                      {drawerPrivate?.ownerPhone || drawerOwner?.phone ? (
                        <>
                          <span>
                            {drawerPhoneVisible
                              ? drawerPrivate?.ownerPhone || drawerOwner?.phone
                              : maskPhoneNumber(
                                  drawerPrivate?.ownerPhone || drawerOwner?.phone || '',
                                ).masked}
                          </span>
                          <button
                            type="button"
                            aria-label={drawerPhoneVisible ? 'Hide phone' : 'Reveal phone'}
                            onClick={() => setDrawerPhoneVisible((v) => !v)}
                            className="p-1 text-[#78716C] hover:text-[#1C1917]"
                          >
                            {drawerPhoneVisible ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </>
                      ) : (
                        '—'
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#78716C]">Expiry / Renewal</dt>
                    <dd className="mt-0.5 font-mono text-xs text-[#1C1917] tabular-nums">
                      {selectedTag.renewalExpiresAt || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#78716C]">Source / Org</dt>
                    <dd className="mt-0.5 text-[#1C1917]">
                      {drawerOrg
                        ? `${drawerOrg.name} (${drawerOrg.orgType.toUpperCase()})`
                        : 'Retail D2C'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#78716C]">Unit / Batch</dt>
                    <dd className="mt-0.5 font-mono text-[11px] text-[#44403C]">
                      {drawerPrivate?.unitAlias ? `${drawerPrivate.unitAlias} · ` : ''}
                      {drawerBatch?.batchCode || selectedTag.batchId || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#78716C]">Private Label</dt>
                    <dd className="mt-0.5 text-[#44403C]">
                      {drawerPrivateLoading ? 'Loading…' : drawerPrivate?.privateLabel || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#78716C]">Plate / Privacy</dt>
                    <dd className="mt-0.5 font-mono text-xs text-[#44403C]">
                      {selectedTag.category === 'child'
                        ? 'Zero-PII Locked'
                        : drawerPrivate?.fullPlateNumber ||
                          (selectedTag.vehiclePlateLast4
                            ? `**** ${selectedTag.vehiclePlateLast4}`
                            : '—')}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Scratch PIN */}
              <div className="p-5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[#1C1917]">6-Digit Scratch PIN</div>
                  {drawerPrivate?.activationPin && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDrawerPinVisible((v) => !v)}
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 text-xs font-medium text-[#44403C] bg-[#F7F5F0] hover:bg-[#EFECE6] rounded-lg"
                      >
                        {drawerPinVisible ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" /> Hide
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" /> Reveal
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void copyTextSafe(
                            drawerPrivate.activationPin,
                            `Copied Scratch PIN for ${selectedTag.tagCode}.`,
                          )
                        }
                        className="inline-flex items-center gap-1 min-h-[34px] px-2.5 text-xs font-medium text-[#0F766E] bg-[#F0F7F6] hover:bg-[#E1F1EE] rounded-lg"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </button>
                    </div>
                  )}
                </div>
                <div className="font-mono text-xl font-bold tracking-widest text-[#1C1917] tabular-nums">
                  {drawerPrivateLoading
                    ? 'Loading…'
                    : drawerPrivate?.activationPin
                      ? drawerPinVisible
                        ? drawerPrivate.activationPin
                        : '••••••'
                      : '—'}
                </div>
                <p className="text-[11px] text-[#78716C] leading-relaxed">
                  Used once during first-time activation to prove physical sticker ownership. Not needed after activation.
                </p>
              </div>

              {/* Linked Order Receipt */}
              {drawerOrder && (
                <div className="p-5 space-y-2.5">
                  <div className="text-xs font-semibold text-[#1C1917]">Linked Order Receipt</div>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <dt className="text-[11px] text-[#78716C]">Order ID</dt>
                      <dd className="font-mono font-semibold text-[#1C1917]">
                        {drawerOrder.orderId}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[#78716C]">Amount Paid</dt>
                      <dd className="font-mono font-semibold text-[#047857] tabular-nums">
                        ₹{drawerOrder.amountInr} ({drawerOrder.paymentMethod.toUpperCase()})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[#78716C]">Pack</dt>
                      <dd className="text-[#44403C]">
                        {TAG_PACK_CATALOG[drawerOrder.packType]?.name || drawerOrder.packType}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-[#78716C]">Ref · Date</dt>
                      <dd className="font-mono text-[11px] text-[#57534E]">
                        {drawerOrder.paymentRef} · {formatShortDateTime(drawerOrder.createdAt)}
                      </dd>
                    </div>
                  </dl>
                </div>
              )}

              {/* Recent Alerts & Abuse History */}
              <div className="p-5 space-y-5">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#1C1917]">
                    Recent Alerts ({drawerAlerts.length})
                  </div>
                  {drawerAlerts.length === 0 ? (
                    <div className="text-xs text-[#78716C]">No scan alerts recorded yet.</div>
                  ) : (
                    <div className="divide-y divide-[#EFECE6]">
                      {drawerAlerts.map((a) => (
                        <div key={a.sessionId} className="py-2.5 text-xs space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <AlertStatusText status={a.status} />
                            <span className="font-mono text-[11px] text-[#78716C] tabular-nums">
                              {formatShortDateTime(a.createdAt)}
                            </span>
                          </div>
                          <div className="text-[#1C1917] font-medium">{a.reason}</div>
                          {a.finderNote && (
                            <div className="text-[11px] text-[#57534E]">{a.finderNote}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-[#1C1917]">
                      Abuse Reports ({drawerAbuseReports.length})
                    </div>
                    <Link
                      to="/admin/abuse-queue"
                      onClick={() => setSelectedTag(null)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F766E] hover:underline"
                    >
                      Open Abuse Queue
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  </div>
                  {drawerAbuseReports.length === 0 ? (
                    <div className="text-xs text-[#78716C]">No abuse reports for this tag.</div>
                  ) : (
                    <div className="divide-y divide-[#EFECE6]">
                      {drawerAbuseReports.map((rep) => (
                        <div key={rep.reportId} className="py-2.5 text-xs space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <AbuseStatusText status={rep.status} />
                            <span className="font-mono text-[11px] text-[#78716C] tabular-nums">
                              {formatShortDateTime(rep.createdAt)}
                            </span>
                          </div>
                          <div className="font-medium text-[#1C1917]">{rep.reason}</div>
                          {rep.notes && (
                            <div className="text-[11px] text-[#57534E]">{rep.notes}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Mobile Sticky Bottom Thumb-Zone Action Bar */}
            <div className="md:hidden shrink-0 border-t border-[#E5E1D8] bg-white px-4 py-3 relative">
              {drawerMoreOpen && (
                <div className="absolute right-4 bottom-full mb-2 w-60 bg-white border border-[#E5E1D8] rounded-2xl shadow-2xl py-1.5 z-20">
                  <button
                    type="button"
                    disabled={Boolean(drawerBusyAction)}
                    onClick={() =>
                      void runSingleTagAction(selectedTag, 'extend_grace_30d', 'drawer')
                    }
                    className="w-full px-4 py-3 text-left text-sm text-[#1C1917] hover:bg-[#FAF9F6] flex items-center gap-2.5 disabled:opacity-50"
                  >
                    <CalendarPlus className="w-4 h-4 text-[#B45309]" />
                    Extend Grace +30d
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const msg = buildRenewalReminderMessage(selectedTag);
                      setDrawerMoreOpen(false);
                      setManualReminderText('');
                      void copyTextSafe(
                        msg,
                        `Copied renewal reminder for ${selectedTag.tagCode}.`,
                        (fallback) => setManualReminderText(fallback),
                      );
                    }}
                    className="w-full px-4 py-3 text-left text-sm text-[#1C1917] hover:bg-[#FAF9F6] flex items-center gap-2.5"
                  >
                    <MessageSquareText className="w-4 h-4 text-[#57534E]" />
                    Copy Renewal Reminder
                  </button>
                  <div className="my-1 border-t border-[#EFECE6]" />
                  {selectedTag.status !== 'paused' && selectedTag.status !== 'revoked' && (
                    <button
                      type="button"
                      disabled={Boolean(drawerBusyAction)}
                      onClick={() => void runSingleTagAction(selectedTag, 'pause', 'drawer')}
                      className="w-full px-4 py-3 text-left text-sm text-[#44403C] hover:bg-[#FAF9F6] flex items-center gap-2.5 disabled:opacity-50"
                    >
                      <PauseCircle className="w-4 h-4 text-[#57534E]" />
                      Pause Tag
                    </button>
                  )}
                  {(selectedTag.status === 'paused' || selectedTag.status === 'revoked') && (
                    <button
                      type="button"
                      disabled={Boolean(drawerBusyAction)}
                      onClick={() => void runSingleTagAction(selectedTag, 'restore', 'drawer')}
                      className="w-full px-4 py-3 text-left text-sm font-medium text-[#047857] hover:bg-[#FAF9F6] flex items-center gap-2.5 disabled:opacity-50"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Restore Tag
                    </button>
                  )}
                  {selectedTag.status !== 'revoked' &&
                    (drawerConfirmRevoke ? (
                      <div className="px-4 py-3 bg-[#FEF2F2] flex items-center justify-between gap-2">
                        <button
                          type="button"
                          disabled={Boolean(drawerBusyAction)}
                          onClick={() => void runSingleTagAction(selectedTag, 'revoke', 'drawer')}
                          className="text-sm font-semibold text-[#B91C1C]"
                        >
                          {drawerBusyAction === 'revoke' ? 'Revoking…' : 'Confirm Revoke'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDrawerConfirmRevoke(false)}
                          className="text-xs text-[#57534E]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDrawerConfirmRevoke(true)}
                        className="w-full px-4 py-3 text-left text-sm font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] flex items-center gap-2.5"
                      >
                        <ShieldAlert className="w-4 h-4" />
                        Revoke Sticker
                      </button>
                    ))}
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onPreviewTagInFinder(selectedTag)}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-3.5 text-sm font-medium text-[#0F766E] bg-[#F0F7F6] rounded-xl shrink-0"
                >
                  <Smartphone className="w-4 h-4" />
                  Scan
                </button>
                <button
                  type="button"
                  disabled={Boolean(drawerBusyAction)}
                  onClick={() => void runSingleTagAction(selectedTag, 'renew_1y', 'drawer')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[46px] text-sm font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] disabled:opacity-50 rounded-xl"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {drawerBusyAction === 'renew_1y' ? 'Renewing…' : 'Renew +1 Yr'}
                </button>
                <button
                  type="button"
                  aria-label="More tag actions"
                  aria-expanded={drawerMoreOpen}
                  onClick={() => {
                    setDrawerConfirmRevoke(false);
                    setDrawerMoreOpen((o) => !o);
                  }}
                  className="min-h-[46px] min-w-[46px] flex items-center justify-center text-[#44403C] bg-[#F7F5F0] hover:bg-[#EFECE6] rounded-xl shrink-0"
                >
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
