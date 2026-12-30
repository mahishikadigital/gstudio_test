import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Building2,
  Check,
  Clock,
  Copy,
  Eye,
  EyeOff,
  Layers,
  Lock,
  Receipt,
  Search,
  ShieldCheck,
  Smartphone,
  Tags,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type {
  AbuseReport,
  AlertSession,
  Guardian,
  Organisation,
  PrivateTag,
  PublicTag,
  RoleAssignment,
  TagBatch,
  TagOrder,
  UserProfile,
} from '../types/qrscan';
import { getExpiryDaysDelta, resolveOrgAdminEmails } from '../lib/qrscanService';
import {
  buildLocalSearchIndex,
  clearRecentSearches,
  formatOrgTypeLabel,
  formatPackLabel,
  loadRecentSearches,
  matchesFilterTab,
  saveRecentSearch,
  searchLocalIndex,
  type LocalSearchIndex,
  type SearchFilterTab,
  type SearchIndexItem,
  type SearchMatch,
  type SearchRecordKind,
} from '../lib/localSearch';
import { TagStatusText } from './StatusText';

interface LocalSearchOverlayProps {
  open: boolean;
  onClose: () => void;
  allPublicTags: PublicTag[];
  allPrivateMap: Record<string, PrivateTag>;
  allUsers: UserProfile[];
  roleAssignments: RoleAssignment[];
  organisations: Organisation[];
  orders: TagOrder[];
  allGuardians: Guardian[];
  alerts: AlertSession[];
  abuseReports: AbuseReport[];
  batches: TagBatch[];
  onNavigate: (path: string) => void;
  onSelectB2bOrgId: (orgId: string) => void;
  onPreviewTagInFinder: (tag: PublicTag) => void;
  onNotify: (msg: string) => void;
}

const FILTER_TABS: Array<{ id: SearchFilterTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'tag', label: 'Tags' },
  { id: 'user', label: 'Users' },
  { id: 'org', label: 'Orgs' },
  { id: 'order', label: 'Orders' },
  { id: 'guardian', label: 'Guardians' },
  { id: 'alert', label: 'Alerts' },
  { id: 'batch', label: 'Batches' },
];

const KIND_LABELS: Record<SearchRecordKind, string> = {
  tag: 'Tag',
  user: 'User',
  org: 'Org',
  order: 'Order',
  guardian: 'Guardian',
  alert: 'Alert',
  report: 'Report',
  batch: 'Batch',
};

function KindIcon({ kind, className = 'w-4 h-4' }: { kind: SearchRecordKind; className?: string }) {
  switch (kind) {
    case 'tag':
      return <Tags className={className} />;
    case 'user':
      return <Users className={className} />;
    case 'org':
      return <Building2 className={className} />;
    case 'order':
      return <Receipt className={className} />;
    case 'guardian':
      return <UserCheck className={className} />;
    case 'alert':
      return <Bell className={className} />;
    case 'report':
      return <AlertTriangle className={className} />;
    case 'batch':
      return <Layers className={className} />;
  }
}

function kindToneClass(kind: SearchRecordKind): string {
  switch (kind) {
    case 'tag':
      return 'text-teal-700 bg-teal-50 border-teal-200';
    case 'user':
      return 'text-slate-700 bg-slate-100 border-slate-200';
    case 'org':
      return 'text-indigo-700 bg-indigo-50 border-indigo-200';
    case 'order':
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    case 'guardian':
      return 'text-sky-700 bg-sky-50 border-sky-200';
    case 'alert':
      return 'text-amber-700 bg-amber-50 border-amber-200';
    case 'report':
      return 'text-rose-700 bg-rose-50 border-rose-200';
    case 'batch':
      return 'text-slate-700 bg-slate-100 border-slate-200';
  }
}

async function copyTextSafely(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // fall through to textarea fallback
  }
  try {
    const el = document.createElement('textarea');
    el.value = value;
    el.setAttribute('readonly', 'true');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function LocalSearchOverlay({
  open,
  onClose,
  allPublicTags,
  allPrivateMap,
  allUsers,
  roleAssignments,
  organisations,
  orders,
  allGuardians,
  alerts,
  abuseReports,
  batches,
  onNavigate,
  onSelectB2bOrgId,
  onPreviewTagInFinder,
  onNotify,
}: LocalSearchOverlayProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<SearchFilterTab>('all');
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [pivotKey, setPivotKey] = useState<string>('');
  const [mobileShowPreview, setMobileShowPreview] = useState(false);
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string>('');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => loadRecentSearches());

  // Build in-memory normalized index across all already-loaded Super Admin datasets
  const searchIndex: LocalSearchIndex = useMemo(
    () =>
      buildLocalSearchIndex({
        allPublicTags,
        allPrivateMap,
        allUsers,
        roleAssignments,
        organisations,
        orders,
        allGuardians,
        alerts,
        abuseReports,
        batches,
      }),
    [
      allPublicTags,
      allPrivateMap,
      allUsers,
      roleAssignments,
      organisations,
      orders,
      allGuardians,
      alerts,
      abuseReports,
      batches,
    ],
  );

  // Instant ranked matches
  const allMatches: SearchMatch[] = useMemo(
    () => searchLocalIndex(searchIndex, query),
    [searchIndex, query],
  );

  const tabCounts = useMemo(() => {
    const counts: Record<SearchFilterTab, number> = {
      all: allMatches.length,
      tag: 0,
      user: 0,
      org: 0,
      order: 0,
      guardian: 0,
      alert: 0,
      batch: 0,
    };
    for (const m of allMatches) {
      if (m.item.kind === 'report') counts.alert += 1;
      else counts[m.item.kind] += 1;
    }
    return counts;
  }, [allMatches]);

  const visibleMatches = useMemo(
    () => allMatches.filter((m) => matchesFilterTab(m.item.kind, activeTab)),
    [allMatches, activeTab],
  );

  // Focus input on open & reset transient pivot state
  useEffect(() => {
    if (!open) return;
    setRecentSearches(loadRecentSearches());
    setMobileShowPreview(false);
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 30);
    return () => window.clearTimeout(t);
  }, [open]);

  // Keep selectedKey aligned with visible results
  useEffect(() => {
    if (pivotKey) return;
    if (visibleMatches.length === 0) {
      setSelectedKey('');
      return;
    }
    if (!visibleMatches.some((m) => m.item.key === selectedKey)) {
      setSelectedKey(visibleMatches[0].item.key);
    }
  }, [visibleMatches, selectedKey, pivotKey]);

  // Determine active item in the preview pane (pivot overrides list selection)
  const activeItem: SearchIndexItem | null = useMemo(() => {
    if (pivotKey) {
      return searchIndex.byKey.get(pivotKey) || null;
    }
    if (selectedKey) {
      return searchIndex.byKey.get(selectedKey) || null;
    }
    return visibleMatches[0]?.item || null;
  }, [pivotKey, selectedKey, searchIndex, visibleMatches]);

  // Scroll active list item into view on keyboard navigation
  useEffect(() => {
    if (!selectedKey || !listRef.current) return;
    const node = listRef.current.querySelector(`[data-search-key="${CSS.escape(selectedKey)}"]`);
    if (node && 'scrollIntoView' in node) {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedKey]);

  const handleCopy = useCallback(
    async (value: string, label: string, tokenKey: string) => {
      if (!value) return;
      const ok = await copyTextSafely(value);
      if (ok) {
        setCopiedId(tokenKey);
        onNotify(`Copied ${label}`);
        window.setTimeout(() => {
          setCopiedId((prev) => (prev === tokenKey ? '' : prev));
        }, 1600);
      } else {
        onNotify(`Unable to copy ${label}`);
      }
    },
    [onNotify],
  );

  const commitRecentQuery = useCallback((q: string) => {
    if (q.trim().length >= 2) {
      setRecentSearches(saveRecentSearch(q));
    }
  }, []);

  const handleNavigateDeep = useCallback(
    (path: string, extra?: () => void) => {
      commitRecentQuery(query);
      extra?.();
      onNavigate(path);
      onClose();
    },
    [commitRecentQuery, query, onNavigate, onClose],
  );

  const handlePreviewTag = useCallback(
    (tag: PublicTag) => {
      commitRecentQuery(query);
      onPreviewTagInFinder(tag);
      onClose();
    },
    [commitRecentQuery, query, onPreviewTagInFinder, onClose],
  );

  const handlePivot = useCallback((targetKey: string) => {
    if (!searchIndex.byKey.has(targetKey)) return;
    setPivotKey(targetKey);
    setSelectedKey(targetKey);
    setMobileShowPreview(true);
  }, [searchIndex]);

  const handleSelectRow = useCallback((itemKey: string) => {
    setPivotKey('');
    setSelectedKey(itemKey);
    setMobileShowPreview(true);
    commitRecentQuery(query);
  }, [commitRecentQuery, query]);

  const handleRunQuickQuery = useCallback((value: string) => {
    setQuery(value);
    setActiveTab('all');
    setPivotKey('');
    setMobileShowPreview(false);
    inputRef.current?.focus();
  }, []);

  // Keyboard navigation inside the overlay
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown' && visibleMatches.length > 0) {
        e.preventDefault();
        setPivotKey('');
        const idx = visibleMatches.findIndex((m) => m.item.key === selectedKey);
        const nextIdx = idx < 0 ? 0 : Math.min(idx + 1, visibleMatches.length - 1);
        setSelectedKey(visibleMatches[nextIdx].item.key);
        return;
      }
      if (e.key === 'ArrowUp' && visibleMatches.length > 0) {
        e.preventDefault();
        setPivotKey('');
        const idx = visibleMatches.findIndex((m) => m.item.key === selectedKey);
        const prevIdx = idx <= 0 ? 0 : idx - 1;
        setSelectedKey(visibleMatches[prevIdx].item.key);
        return;
      }
      if (
        e.key === 'Enter' &&
        activeItem &&
        !(e.target instanceof HTMLButtonElement) &&
        !(e.target instanceof HTMLAnchorElement)
      ) {
        e.preventDefault();
        commitRecentQuery(query);
        if (activeItem.kind === 'tag' && activeItem.tag) {
          onPreviewTagInFinder(activeItem.tag);
          onClose();
        } else if (activeItem.kind === 'user') {
          onNavigate('/admin/users');
          onClose();
        } else if (activeItem.kind === 'org' && activeItem.org) {
          onSelectB2bOrgId(activeItem.org.orgId);
          onNavigate('/b2b/overview');
          onClose();
        } else if (activeItem.kind === 'order') {
          onNavigate('/admin/orders');
          onClose();
        } else if (activeItem.kind === 'batch') {
          onNavigate('/admin/batches');
          onClose();
        } else if (activeItem.kind === 'report') {
          onNavigate('/admin/abuse-queue');
          onClose();
        } else if (activeItem.kind === 'guardian') {
          onNavigate('/admin/users');
          onClose();
        } else if (activeItem.kind === 'alert' && activeItem.alert) {
          const linked = searchIndex.tagsByToken.get(activeItem.alert.publicToken);
          if (linked) onPreviewTagInFinder(linked);
          else onNavigate('/admin/tag-lookup');
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    open,
    onClose,
    visibleMatches,
    selectedKey,
    activeItem,
    commitRecentQuery,
    query,
    onPreviewTagInFinder,
    onNavigate,
    onSelectB2bOrgId,
    searchIndex,
  ]);

  // Quick sample suggestions pulled from real indexed records
  const sampleChips = useMemo(() => {
    const samples: Array<{ label: string; value: string }> = [];
    const firstTag = allPublicTags[0];
    if (firstTag) {
      samples.push({ label: firstTag.tagCode, value: firstTag.tagCode });
      const pTag = allPrivateMap[firstTag.publicToken];
      if (pTag?.fullPlateNumber) {
        samples.push({ label: pTag.fullPlateNumber, value: pTag.fullPlateNumber });
      } else {
        samples.push({ label: firstTag.publicToken, value: firstTag.publicToken });
      }
    }
    const sampleUser = allUsers.find((u) => u.email && !u.email.includes('mahishika.digital'));
    if (sampleUser?.email) {
      samples.push({ label: sampleUser.email, value: sampleUser.email });
    }
    if (organisations[0]) {
      samples.push({ label: organisations[0].name, value: organisations[0].name });
    }
    if (orders[0]) {
      samples.push({ label: orders[0].orderId, value: orders[0].orderId });
    }
    return samples.slice(0, 5);
  }, [allPublicTags, allPrivateMap, allUsers, organisations, orders]);

  if (!open) return null;

  const hasQuery = query.trim().length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-slate-900/45 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Global Local Search"
    >
      {/* 75% viewport command palette overlay */}
      <div className="w-full h-[75vh] md:w-[75vw] md:h-[75vh] bg-white rounded-t-2xl md:rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Top Search Bar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center gap-3 shrink-0 bg-white">
          <Search className="w-4 h-4 text-teal-700 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPivotKey('');
              setMobileShowPreview(false);
            }}
            placeholder="Search tag code, token, vehicle #, email, PIN, phone, order, org, or batch…"
            className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            autoComplete="off"
            spellCheck={false}
          />
          {hasQuery && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setPivotKey('');
                setMobileShowPreview(false);
                inputRef.current?.focus();
              }}
              className="px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors shrink-0"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors shrink-0"
            aria-label="Close search overlay"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="px-4 sm:px-5 border-b border-slate-200 bg-slate-50/70 flex items-center gap-1 overflow-x-auto shrink-0">
          {FILTER_TABS.map((tab) => {
            const count = hasQuery ? tabCounts[tab.id] : searchIndex.counts[tab.id];
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setPivotKey('');
                }}
                className={`relative px-3 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors shrink-0 flex items-center gap-1.5 ${
                  isActive
                    ? 'text-teal-800 border-b-2 border-teal-700 bg-white'
                    : 'text-slate-600 hover:text-slate-900 border-b-2 border-transparent'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isActive ? 'text-teal-700' : 'text-slate-400'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Overlay Body: Zero-Query Home vs Master-Detail Search */}
        {!hasQuery && !pivotKey ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 bg-white">
            {/* Indexed Coverage Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Tags', count: searchIndex.counts.tag, icon: Tags },
                { label: 'Users & Emails', count: searchIndex.counts.user, icon: Users },
                { label: 'B2B Orgs', count: searchIndex.counts.org, icon: Building2 },
                { label: 'Orders', count: searchIndex.counts.order, icon: Receipt },
                { label: 'Guardians', count: searchIndex.counts.guardian, icon: UserCheck },
                { label: 'Alerts & Reports', count: searchIndex.counts.alert, icon: Bell },
                { label: 'Batches', count: searchIndex.counts.batch, icon: Layers },
                { label: 'Total Indexed', count: searchIndex.counts.all, icon: Search },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div
                    key={stat.label}
                    className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-500 truncate">{stat.label}</div>
                      <div className="text-base font-bold font-mono text-slate-900 tabular-nums">
                        {stat.count}
                      </div>
                    </div>
                    <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                  </div>
                );
              })}
            </div>

            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    Recent Searches
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentSearches();
                      setRecentSearches([]);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-700 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recentSearches.map((recent) => (
                    <button
                      key={recent}
                      type="button"
                      onClick={() => handleRunQuickQuery(recent)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-teal-50 hover:text-teal-800 hover:border-teal-300 border border-slate-200 rounded-lg transition-colors"
                    >
                      <Clock className="w-3 h-3 text-slate-400" />
                      <span className="truncate max-w-[200px]">{recent}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Live Samples */}
            {sampleChips.length > 0 && (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-slate-700">Try searching live records</div>
                <div className="flex flex-wrap gap-2">
                  {sampleChips.map((chip) => (
                    <button
                      key={chip.value}
                      type="button"
                      onClick={() => handleRunQuickQuery(chip.value)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors"
                    >
                      <Search className="w-3 h-3 text-teal-700" />
                      <span className="truncate max-w-[220px]">{chip.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Subtle local-index tip */}
            <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 leading-relaxed">
              Matches tag codes, public tokens, full or partial vehicle numbers (spaces and hyphens ignored),
              6-digit scratch PINs, owner emails, phone numbers, order IDs, payment refs, B2B orgs, guardians,
              alerts, abuse reports, and batches instantaneously in memory.
            </div>
          </div>
        ) : visibleMatches.length === 0 && !pivotKey ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white">
            <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center mb-3">
              <Search className="w-5 h-5 text-slate-400" />
            </div>
            <div className="text-sm font-semibold text-slate-900">
              No matching records for &ldquo;{query}&rdquo;
            </div>
            <div className="text-xs text-slate-500 mt-1 max-w-sm">
              {activeTab !== 'all' && allMatches.length > 0
                ? `${allMatches.length} match${allMatches.length === 1 ? '' : 'es'} found in other tabs. Switch back to All to inspect them.`
                : 'Try a shorter code, vehicle last 4 digits, email prefix, order ID, or batch code.'}
            </div>
            {activeTab !== 'all' && allMatches.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className="mt-4 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors"
              >
                Show all {allMatches.length} matches
              </button>
            )}
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex bg-white overflow-hidden">
            {/* Left Ranked Results Pane (~42% on md+) */}
            <div
              ref={listRef}
              className={`${
                mobileShowPreview ? 'hidden md:block' : 'block'
              } w-full md:w-[42%] md:border-r border-slate-200 overflow-y-auto divide-y divide-slate-100`}
            >
              {visibleMatches.map((match) => {
                const isSelected = !pivotKey && activeItem?.key === match.item.key;
                return (
                  <button
                    key={match.item.key}
                    type="button"
                    data-search-key={match.item.key}
                    onClick={() => handleSelectRow(match.item.key)}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors ${
                      isSelected
                        ? 'bg-teal-50/70 border-l-2 border-l-teal-700'
                        : 'hover:bg-slate-50 border-l-2 border-l-transparent'
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${kindToneClass(
                        match.item.kind,
                      )}`}
                    >
                      <KindIcon kind={match.item.kind} className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 truncate font-mono">
                          {match.item.title}
                        </span>
                        <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wide shrink-0">
                          {KIND_LABELS[match.item.kind]}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 truncate mt-0.5">
                        {match.item.subtitle}
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-[11px] font-mono text-slate-400 truncate">
                          {match.item.meta}
                        </span>
                        <span
                          className={`text-[10px] font-medium shrink-0 ${
                            match.matchKind === 'Exact'
                              ? 'text-teal-700'
                              : match.matchKind === 'Linked'
                                ? 'text-indigo-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {match.matchKind} · {match.matchedField}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Brief Summary Preview Pane (~58% on md+) */}
            <div
              className={`${
                mobileShowPreview ? 'flex' : 'hidden md:flex'
              } flex-1 min-w-0 flex-col bg-slate-50/40 overflow-y-auto`}
            >
              {/* Mobile back button */}
              <div className="md:hidden px-4 py-2.5 border-b border-slate-200 bg-white flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setMobileShowPreview(false);
                    setPivotKey('');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to results
                </button>
                {activeItem && (
                  <span className="text-[11px] font-medium text-slate-500">
                    {KIND_LABELS[activeItem.kind]}
                  </span>
                )}
              </div>

              {activeItem ? (
                <PreviewPane
                  item={activeItem}
                  index={searchIndex}
                  isPivoted={Boolean(pivotKey)}
                  onClearPivot={() => setPivotKey('')}
                  revealedPins={revealedPins}
                  onTogglePin={(tok) =>
                    setRevealedPins((prev) => ({ ...prev, [tok]: !prev[tok] }))
                  }
                  copiedId={copiedId}
                  onCopy={handleCopy}
                  onPivot={handlePivot}
                  onPreviewTag={handlePreviewTag}
                  onNavigateDeep={handleNavigateDeep}
                  onSelectB2bOrgId={onSelectB2bOrgId}
                />
              ) : (
                <div className="flex-1 flex items-center justify-center p-6 text-xs text-slate-500">
                  Select a record on the left to inspect its brief summary.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Footer Keyboard Hints */}
        <div className="px-4 sm:px-5 py-2 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 text-[11px] text-slate-500 shrink-0">
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline">
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px] text-slate-700">
                ↑↓
              </kbd>{' '}
              navigate
            </span>
            <span className="hidden sm:inline">
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px] text-slate-700">
                ↵
              </kbd>{' '}
              open primary
            </span>
            <span>
              <kbd className="px-1.5 py-0.5 bg-white border border-slate-300 rounded font-mono text-[10px] text-slate-700">
                Esc
              </kbd>{' '}
              close
            </span>
          </div>
          <span className="font-mono tabular-nums">
            {hasQuery ? `${visibleMatches.length} shown · ${allMatches.length} matched` : `${searchIndex.counts.all} local records`}
          </span>
        </div>
      </div>
    </div>
  );
}

interface PreviewPaneProps {
  item: SearchIndexItem;
  index: LocalSearchIndex;
  isPivoted: boolean;
  onClearPivot: () => void;
  revealedPins: Record<string, boolean>;
  onTogglePin: (token: string) => void;
  copiedId: string;
  onCopy: (value: string, label: string, id: string) => void;
  onPivot: (targetKey: string) => void;
  onPreviewTag: (tag: PublicTag) => void;
  onNavigateDeep: (path: string, extra?: () => void) => void;
  onSelectB2bOrgId: (orgId: string) => void;
}

function CopyButton({
  value,
  label,
  id,
  copiedId,
  onCopy,
}: {
  value: string;
  label: string;
  id: string;
  copiedId: string;
  onCopy: (value: string, label: string, id: string) => void;
}) {
  const isCopied = copiedId === id;
  return (
    <button
      type="button"
      onClick={() => onCopy(value, label, id)}
      className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:text-teal-800 hover:bg-teal-50 rounded transition-colors shrink-0"
      title={`Copy ${label}`}
    >
      {isCopied ? <Check className="w-3 h-3 text-teal-700" /> : <Copy className="w-3 h-3" />}
      <span className="sr-only">Copy {label}</span>
    </button>
  );
}

function SummaryRow({
  label,
  value,
  mono,
  copyId,
  copyValue,
  copiedId,
  onCopy,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  copyId?: string;
  copyValue?: string;
  copiedId: string;
  onCopy: (value: string, label: string, id: string) => void;
}) {
  return (
    <div className="py-2 flex items-start justify-between gap-3 border-b border-slate-100 last:border-b-0">
      <span className="text-xs text-slate-500 shrink-0">{label}</span>
      <div className="flex items-center gap-1 min-w-0 text-right">
        <span className={`text-xs font-medium text-slate-900 break-all ${mono ? 'font-mono tabular-nums' : ''}`}>
          {value}
        </span>
        {copyId && copyValue && (
          <CopyButton
            value={copyValue}
            label={label}
            id={copyId}
            copiedId={copiedId}
            onCopy={onCopy}
          />
        )}
      </div>
    </div>
  );
}

function PivotButton({
  title,
  subtitle,
  kind,
  onClick,
}: {
  title: string;
  subtitle?: string;
  kind: SearchRecordKind;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white hover:border-teal-300 hover:bg-teal-50/40 flex items-center justify-between gap-2 text-left transition-colors"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <span
          className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${kindToneClass(
            kind,
          )}`}
        >
          <KindIcon kind={kind} className="w-3 h-3" />
        </span>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 truncate font-mono">{title}</div>
          {subtitle && <div className="text-[11px] text-slate-500 truncate">{subtitle}</div>}
        </div>
      </div>
      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
    </button>
  );
}

function PreviewPane({
  item,
  index,
  isPivoted,
  onClearPivot,
  revealedPins,
  onTogglePin,
  copiedId,
  onCopy,
  onPivot,
  onPreviewTag,
  onNavigateDeep,
  onSelectB2bOrgId,
}: PreviewPaneProps) {
  const headerShell = (
    title: string,
    subtitle: string,
    right?: React.ReactNode,
  ) => (
    <div className="pb-4 border-b border-slate-200 flex items-start justify-between gap-3">
      <div className="flex items-start gap-3 min-w-0">
        <div
          className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${kindToneClass(
            item.kind,
          )}`}
        >
          <KindIcon kind={item.kind} className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-bold text-slate-900 font-mono break-all">{title}</h3>
            {isPivoted && (
              <button
                type="button"
                onClick={onClearPivot}
                className="text-[11px] font-medium text-teal-700 hover:text-teal-900 underline"
              >
                Back to search match
              </button>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5 break-all">{subtitle}</p>
        </div>
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  );

  // TAG PREVIEW
  if (item.kind === 'tag' && item.tag) {
    const tag = item.tag;
    const pTag = item.privateTag || index.privateByToken.get(tag.publicToken);
    const owner = tag.ownerId ? index.usersByUid.get(tag.ownerId) : undefined;
    const org = tag.orgId ? index.orgsById.get(tag.orgId) : undefined;
    const batch = tag.batchId ? index.batchesById.get(tag.batchId) : undefined;
    const linkedGuardians = index.guardiansByToken.get(tag.publicToken) || [];
    const linkedAlerts = index.alertsByToken.get(tag.publicToken) || [];
    const linkedOrders = index.ordersByToken.get(tag.publicToken) || [];
    const pinRevealed = Boolean(revealedPins[tag.publicToken]);
    const daysDelta = getExpiryDaysDelta(tag.renewalExpiresAt);

    return (
      <div className="p-5 space-y-5">
        {headerShell(
          tag.tagCode,
          `${tag.category === 'child' ? 'Child Safety Tag' : 'Vehicle Tag'} · ${tag.displayTitle || 'Unnamed'}`,
          <TagStatusText status={tag.status} />,
        )}

        <div className="bg-white rounded-xl border border-slate-200 px-4 py-1">
          <SummaryRow
            label="Public Token"
            value={tag.publicToken}
            mono
            copyId={`tok-${tag.publicToken}`}
            copyValue={tag.publicToken}
            copiedId={copiedId}
            onCopy={onCopy}
          />
          <SummaryRow
            label="Vehicle Plate"
            value={
              pTag?.fullPlateNumber ||
              (tag.vehiclePlateLast4 ? `••••${tag.vehiclePlateLast4}` : 'Not set')
            }
            mono
            copyId={pTag?.fullPlateNumber ? `plate-${tag.publicToken}` : undefined}
            copyValue={pTag?.fullPlateNumber}
            copiedId={copiedId}
            onCopy={onCopy}
          />
          <SummaryRow
            label="Scratch PIN"
            value={
              pTag?.activationPin ? (
                <span className="inline-flex items-center gap-1.5">
                  <span className="font-mono tracking-wider">
                    {pinRevealed ? pTag.activationPin : '••••••'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onTogglePin(tag.publicToken)}
                    className="p-0.5 text-slate-500 hover:text-slate-900 rounded"
                    aria-label={pinRevealed ? 'Hide Scratch PIN' : 'Reveal Scratch PIN'}
                  >
                    {pinRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </span>
              ) : (
                'Not loaded'
              )
            }
            copyId={pTag?.activationPin && pinRevealed ? `pin-${tag.publicToken}` : undefined}
            copyValue={pTag?.activationPin}
            copiedId={copiedId}
            onCopy={onCopy}
          />
          {pTag?.privateLabel && (
            <SummaryRow
              label="Private Label"
              value={pTag.privateLabel}
              copiedId={copiedId}
              onCopy={onCopy}
            />
          )}
          {pTag?.unitAlias && (
            <SummaryRow
              label="Unit / Roll Alias"
              value={pTag.unitAlias}
              mono
              copiedId={copiedId}
              onCopy={onCopy}
            />
          )}
          {pTag?.ownerPhone && (
            <SummaryRow
              label="Owner Phone"
              value={pTag.ownerPhone}
              mono
              copiedId={copiedId}
              onCopy={onCopy}
            />
          )}
          <SummaryRow
            label="Renewal Expiry"
            value={
              tag.renewalExpiresAt ? (
                <span>
                  {tag.renewalExpiresAt.slice(0, 10)}
                  {daysDelta !== null && (
                    <span
                      className={`ml-1.5 text-[11px] ${
                        daysDelta < 0
                          ? 'text-rose-700'
                          : daysDelta <= 30
                            ? 'text-amber-700'
                            : 'text-slate-500'
                      }`}
                    >
                      ({daysDelta < 0 ? `${Math.abs(daysDelta)}d overdue` : `${daysDelta}d left`})
                    </span>
                  )}
                </span>
              ) : (
                'Unactivated'
              )
            }
            mono
            copiedId={copiedId}
            onCopy={onCopy}
          />
        </div>

        {/* Linked Records */}
        {(owner || org || batch || linkedOrders.length > 0) && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Linked Records
            </div>
            <div className="space-y-2">
              {owner && (
                <PivotButton
                  kind="user"
                  title={owner.displayName}
                  subtitle={`${owner.email} · ${owner.tagCount} tag${owner.tagCount === 1 ? '' : 's'}`}
                  onClick={() => onPivot(`user:${owner.email}`)}
                />
              )}
              {org && (
                <PivotButton
                  kind="org"
                  title={org.name}
                  subtitle={`${formatOrgTypeLabel(org.orgType)} · ${org.city || org.orgId}`}
                  onClick={() => onPivot(`org:${org.orgId}`)}
                />
              )}
              {batch && (
                <PivotButton
                  kind="batch"
                  title={batch.batchCode}
                  subtitle={`${batch.quantity} ${batch.category} tags`}
                  onClick={() => onPivot(`batch:${batch.batchId}`)}
                />
              )}
              {linkedOrders.map((ord) => (
                <PivotButton
                  key={ord.orderId}
                  kind="order"
                  title={ord.orderId}
                  subtitle={`${ord.buyerName} · ₹${ord.amountInr} · ${ord.status}`}
                  onClick={() => onPivot(`order:${ord.orderId}`)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Linked Guardians / Alerts summary */}
        {(linkedGuardians.length > 0 || linkedAlerts.length > 0) && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Activity & Guardians
            </div>
            <div className="space-y-2">
              {linkedGuardians.slice(0, 3).map((g) => (
                <PivotButton
                  key={g.guardianId}
                  kind="guardian"
                  title={g.name}
                  subtitle={`${g.relationship} · ${g.maskedPhone} · ${g.consentStatus}`}
                  onClick={() => onPivot(`guardian:${g.guardianId}`)}
                />
              ))}
              {linkedAlerts.slice(0, 3).map((al) => (
                <PivotButton
                  key={al.sessionId}
                  kind="alert"
                  title={al.reason || al.channel.replace('_', ' ')}
                  subtitle={`${al.status.replace(/_/g, ' ')} · ${al.sessionId}`}
                  onClick={() => onPivot(`alert:${al.sessionId}`)}
                />
              ))}
            </div>
          </div>
        )}

        {/* Deep-link Actions */}
        <div className="pt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onPreviewTag(tag)}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
          >
            <Smartphone className="w-3.5 h-3.5" />
            Open Live Scan
          </button>
          <button
            type="button"
            onClick={() => onNavigateDeep('/admin/tag-lookup')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors"
          >
            <Tags className="w-3.5 h-3.5 text-teal-700" />
            Open Tag Lookup
          </button>
        </div>
      </div>
    );
  }

  // USER PREVIEW
  if (item.kind === 'user' && item.userRecord) {
    const u = item.userRecord;
    const ownedTags = u.ownerUid ? index.tagsByOwnerUid.get(u.ownerUid) || [] : [];
    const ownedGuardians = u.ownerUid ? index.guardiansByOwnerUid.get(u.ownerUid) || [] : [];
    const userOrders = u.ownerUid ? index.ordersByBuyerUid.get(u.ownerUid) || [] : [];
    const managedOrgs = u.managedOrgIds
      .map((id) => index.orgsById.get(id))
      .filter((o): o is Organisation => Boolean(o));

    return (
      <div className="p-5 space-y-5">
        {headerShell(
          u.displayName,
          u.email,
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
            <Lock className="w-3 h-3" />
            Owner Locked
          </span>,
        )}

        <div className="bg-white rounded-xl border border-slate-200 px-4 py-1">
          <SummaryRow
            label="Email"
            value={u.email}
            mono
            copyId={`em-${u.email}`}
            copyValue={u.email}
            copiedId={copiedId}
            onCopy={onCopy}
          />
          <SummaryRow
            label="Phone"
            value={u.phone || 'Not provided'}
            mono
            copyId={u.phone ? `ph-${u.email}` : undefined}
            copyValue={u.phone}
            copiedId={copiedId}
            onCopy={onCopy}
          />
          <SummaryRow
            label="Persona Tags"
            value={u.personaTags.join(' · ')}
            copiedId={copiedId}
            onCopy={onCopy}
          />
          <SummaryRow
            label="Registered Tags"
            value={String(ownedTags.length)}
            mono
            copiedId={copiedId}
            onCopy={onCopy}
          />
          <SummaryRow
            label="Guardians"
            value={String(ownedGuardians.length)}
            mono
            copiedId={copiedId}
            onCopy={onCopy}
          />
          {u.assignment?.note && (
            <SummaryRow
              label="Access Note"
              value={u.assignment.note}
              copiedId={copiedId}
              onCopy={onCopy}
            />
          )}
        </div>

        {managedOrgs.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              B2B Admin Workspaces ({managedOrgs.length})
            </div>
            <div className="space-y-2">
              {managedOrgs.map((org) => (
                <PivotButton
                  key={org.orgId}
                  kind="org"
                  title={org.name}
                  subtitle={`${formatOrgTypeLabel(org.orgType)} · ${org.city || org.orgId}`}
                  onClick={() => onPivot(`org:${org.orgId}`)}
                />
              ))}
            </div>
          </div>
        )}

        {ownedTags.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Registered Tags ({ownedTags.length})
            </div>
            <div className="space-y-2">
              {ownedTags.slice(0, 6).map((tag) => {
                const pt = index.privateByToken.get(tag.publicToken);
                return (
                  <PivotButton
                    key={tag.publicToken}
                    kind="tag"
                    title={tag.tagCode}
                    subtitle={`${pt?.fullPlateNumber || tag.displayTitle || tag.category} · ${tag.status.replace('_', ' ')}`}
                    onClick={() => onPivot(`tag:${tag.publicToken}`)}
                  />
                );
              })}
              {ownedTags.length > 6 && (
                <div className="text-[11px] text-slate-500 px-1">
                  +{ownedTags.length - 6} more tags inside User & Role Access
                </div>
              )}
            </div>
          </div>
        )}

        {(ownedGuardians.length > 0 || userOrders.length > 0) && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Guardians & Orders
            </div>
            <div className="space-y-2">
              {ownedGuardians.slice(0, 3).map((g) => (
                <PivotButton
                  key={g.guardianId}
                  kind="guardian"
                  title={g.name}
                  subtitle={`${g.relationship} · ${g.maskedPhone}`}
                  onClick={() => onPivot(`guardian:${g.guardianId}`)}
                />
              ))}
              {userOrders.slice(0, 3).map((ord) => (
                <PivotButton
                  key={ord.orderId}
                  kind="order"
                  title={ord.orderId}
                  subtitle={`${formatPackLabel(ord.packType)} · ₹${ord.amountInr}`}
                  onClick={() => onPivot(`order:${ord.orderId}`)}
                />
              ))}
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateDeep('/admin/users')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Open User & Role Access
          </button>
        </div>
      </div>
    );
  }

  // ORGANISATION PREVIEW
  if (item.kind === 'org' && item.org) {
    const org = item.org;
    const adminEmails = resolveOrgAdminEmails(org);
    const orgBatches = index.batchesByOrgId.get(org.orgId) || [];
    const orgTags = index.tagsByOrgId.get(org.orgId) || [];

    return (
      <div className="p-5 space-y-5">
        {headerShell(
          org.name,
          `${formatOrgTypeLabel(org.orgType)} Partner · ${org.city || 'India'}`,
          <span className="text-[11px] font-mono text-slate-600">{org.planTier.replace('_', ' ')}</span>,
        )}

        <div className="bg-white rounded-xl border border-slate-200 px-4 py-1">
          <SummaryRow
            label="Org ID"
            value={org.orgId}
            mono
            copyId={`org-${org.orgId}`}
            copyValue={org.orgId}
            copiedId={copiedId}
            onCopy={onCopy}
          />
          <SummaryRow label="Type" value={formatOrgTypeLabel(org.orgType)} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Contact" value={org.contactName || 'Not set'} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="City" value={org.city || 'Not set'} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Batches / Tags" value={`${orgBatches.length} batches · ${orgTags.length} tags`} mono copiedId={copiedId} onCopy={onCopy} />
        </div>

        {adminEmails.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Authorized Admins ({adminEmails.length})
            </div>
            <div className="space-y-2">
              {adminEmails.map((em) => {
                const uRec = index.usersByEmail.get(em);
                if (uRec) {
                  return (
                    <PivotButton
                      key={em}
                      kind="user"
                      title={uRec.displayName}
                      subtitle={em}
                      onClick={() => onPivot(`user:${em}`)}
                    />
                  );
                }
                return (
                  <div
                    key={em}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-700"
                  >
                    {em}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {orgBatches.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Assigned Batches ({orgBatches.length})
            </div>
            <div className="space-y-2">
              {orgBatches.slice(0, 4).map((b) => (
                <PivotButton
                  key={b.batchId}
                  kind="batch"
                  title={b.batchCode}
                  subtitle={`${b.quantity} ${b.category} tags`}
                  onClick={() => onPivot(`batch:${b.batchId}`)}
                />
              ))}
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              onNavigateDeep('/b2b/overview', () => onSelectB2bOrgId(org.orgId))
            }
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
          >
            <Building2 className="w-3.5 h-3.5" />
            Open B2B Console
          </button>
          <button
            type="button"
            onClick={() => onNavigateDeep('/admin/organisations')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors"
          >
            Open B2B Partners
          </button>
        </div>
      </div>
    );
  }

  // ORDER PREVIEW
  if (item.kind === 'order' && item.order) {
    const order = item.order;
    const buyer = order.buyerUid ? index.usersByUid.get(order.buyerUid) : undefined;

    return (
      <div className="p-5 space-y-5">
        {headerShell(
          order.orderId,
          `${formatPackLabel(order.packType)} · ₹${order.amountInr}`,
          <span
            className={`text-[11px] font-semibold uppercase ${
              order.status === 'paid' ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {order.status}
          </span>,
        )}

        <div className="bg-white rounded-xl border border-slate-200 px-4 py-1">
          <SummaryRow
            label="Order ID"
            value={order.orderId}
            mono
            copyId={`ord-${order.orderId}`}
            copyValue={order.orderId}
            copiedId={copiedId}
            onCopy={onCopy}
          />
          <SummaryRow
            label="Payment Ref"
            value={order.paymentRef || '—'}
            mono
            copyId={order.paymentRef ? `ref-${order.orderId}` : undefined}
            copyValue={order.paymentRef}
            copiedId={copiedId}
            onCopy={onCopy}
          />
          <SummaryRow label="Method" value={order.paymentMethod.toUpperCase()} mono copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Buyer" value={order.buyerName} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Phone" value={order.buyerPhoneMasked || '—'} mono copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="City" value={order.deliveryCity || '—'} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Quantity" value={String(order.quantity)} mono copiedId={copiedId} onCopy={onCopy} />
        </div>

        {buyer && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Buyer Account
            </div>
            <PivotButton
              kind="user"
              title={buyer.displayName}
              subtitle={buyer.email}
              onClick={() => onPivot(`user:${buyer.email}`)}
            />
          </div>
        )}

        {order.issuedTokens && order.issuedTokens.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Issued Tokens ({order.issuedTokens.length})
            </div>
            <div className="space-y-2">
              {order.issuedTokens.map((tok) => {
                const tag = index.tagsByToken.get(tok);
                if (tag) {
                  return (
                    <PivotButton
                      key={tok}
                      kind="tag"
                      title={tag.tagCode}
                      subtitle={`${tok} · ${tag.status.replace('_', ' ')}`}
                      onClick={() => onPivot(`tag:${tok}`)}
                    />
                  );
                }
                return (
                  <div
                    key={tok}
                    className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-mono text-slate-600"
                  >
                    {tok}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateDeep('/admin/orders')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
          >
            <Receipt className="w-3.5 h-3.5" />
            Open Orders & Payments
          </button>
        </div>
      </div>
    );
  }

  // GUARDIAN PREVIEW
  if (item.kind === 'guardian' && item.guardian) {
    const g = item.guardian;
    const owner = g.ownerId ? index.usersByUid.get(g.ownerId) : undefined;
    const linkedTag = g.tagToken ? index.tagsByToken.get(g.tagToken) : undefined;

    return (
      <div className="p-5 space-y-5">
        {headerShell(
          g.name,
          `${g.relationship} · Priority ${g.priority}`,
          <span className="text-[11px] font-semibold uppercase text-slate-600">
            {g.consentStatus}
          </span>,
        )}

        <div className="bg-white rounded-xl border border-slate-200 px-4 py-1">
          <SummaryRow label="Masked Phone" value={g.maskedPhone} mono copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Relationship" value={g.relationship} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Priority" value={`#${g.priority}`} mono copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Consent" value={g.consentStatus} copiedId={copiedId} onCopy={onCopy} />
        </div>

        {(owner || linkedTag) && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Linked Records
            </div>
            <div className="space-y-2">
              {owner && (
                <PivotButton
                  kind="user"
                  title={owner.displayName}
                  subtitle={owner.email}
                  onClick={() => onPivot(`user:${owner.email}`)}
                />
              )}
              {linkedTag && (
                <PivotButton
                  kind="tag"
                  title={linkedTag.tagCode}
                  subtitle={`${linkedTag.publicToken} · ${linkedTag.status.replace('_', ' ')}`}
                  onClick={() => onPivot(`tag:${linkedTag.publicToken}`)}
                />
              )}
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateDeep('/admin/users')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
          >
            <Users className="w-3.5 h-3.5" />
            Open User & Role Access
          </button>
        </div>
      </div>
    );
  }

  // ALERT PREVIEW
  if (item.kind === 'alert' && item.alert) {
    const al = item.alert;
    const owner = al.ownerId ? index.usersByUid.get(al.ownerId) : undefined;
    const linkedTag = al.publicToken ? index.tagsByToken.get(al.publicToken) : undefined;

    return (
      <div className="p-5 space-y-5">
        {headerShell(
          al.tagCode,
          `${al.channel.replace('_', ' ')} · ${al.sessionId}`,
          <span className="text-[11px] font-semibold uppercase text-amber-700">
            {al.status.replace(/_/g, ' ')}
          </span>,
        )}

        <div className="bg-white rounded-xl border border-slate-200 px-4 py-1">
          <SummaryRow label="Reason" value={al.reason || '—'} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Finder Note" value={al.finderNote || '—'} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Owner Reply" value={al.ownerQuickReply || '—'} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Finder Phone" value={al.finderPhoneMasked || '—'} mono copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Bridge #" value={al.maskedBridgeNumber || '—'} mono copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="SMS Fallback" value={al.smsFallbackTriggered ? 'Triggered' : 'No'} copiedId={copiedId} onCopy={onCopy} />
        </div>

        {(linkedTag || owner) && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Linked Records
            </div>
            <div className="space-y-2">
              {linkedTag && (
                <PivotButton
                  kind="tag"
                  title={linkedTag.tagCode}
                  subtitle={`${linkedTag.publicToken} · ${linkedTag.status.replace('_', ' ')}`}
                  onClick={() => onPivot(`tag:${linkedTag.publicToken}`)}
                />
              )}
              {owner && (
                <PivotButton
                  kind="user"
                  title={owner.displayName}
                  subtitle={owner.email}
                  onClick={() => onPivot(`user:${owner.email}`)}
                />
              )}
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-wrap gap-2">
          {linkedTag && (
            <button
              type="button"
              onClick={() => onPreviewTag(linkedTag)}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Open Live Scan
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigateDeep('/admin/abuse-queue')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors"
          >
            Open Abuse Moderation
          </button>
        </div>
      </div>
    );
  }

  // ABUSE REPORT PREVIEW
  if (item.kind === 'report' && item.report) {
    const rep = item.report;
    const owner = rep.ownerId ? index.usersByUid.get(rep.ownerId) : undefined;
    const linkedTag = rep.publicToken ? index.tagsByToken.get(rep.publicToken) : undefined;

    return (
      <div className="p-5 space-y-5">
        {headerShell(
          rep.reportId,
          `Abuse Report · ${rep.tagCode}`,
          <span className="text-[11px] font-semibold uppercase text-rose-700">
            {rep.status}
          </span>,
        )}

        <div className="bg-white rounded-xl border border-slate-200 px-4 py-1">
          <SummaryRow label="Reason" value={rep.reason} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Notes" value={rep.notes || '—'} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Admin Action" value={rep.adminAction || 'Pending'} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Session ID" value={rep.sessionId || '—'} mono copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Fingerprint" value={rep.finderFingerprint || '—'} mono copiedId={copiedId} onCopy={onCopy} />
        </div>

        {(linkedTag || owner) && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Linked Records
            </div>
            <div className="space-y-2">
              {linkedTag && (
                <PivotButton
                  kind="tag"
                  title={linkedTag.tagCode}
                  subtitle={linkedTag.publicToken}
                  onClick={() => onPivot(`tag:${linkedTag.publicToken}`)}
                />
              )}
              {owner && (
                <PivotButton
                  kind="user"
                  title={owner.displayName}
                  subtitle={owner.email}
                  onClick={() => onPivot(`user:${owner.email}`)}
                />
              )}
            </div>
          </div>
        )}

        <div className="pt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateDeep('/admin/abuse-queue')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Open Abuse Moderation
          </button>
        </div>
      </div>
    );
  }

  // BATCH PREVIEW
  if (item.kind === 'batch' && item.batch) {
    const batch = item.batch;
    const org = batch.orgId ? index.orgsById.get(batch.orgId) : undefined;

    return (
      <div className="p-5 space-y-5">
        {headerShell(
          batch.batchCode,
          `${batch.quantity} ${batch.category} tags`,
          <span className="text-[11px] font-mono text-slate-600">{batch.category}</span>,
        )}

        <div className="bg-white rounded-xl border border-slate-200 px-4 py-1">
          <SummaryRow
            label="Batch Code"
            value={batch.batchCode}
            mono
            copyId={`bc-${batch.batchId}`}
            copyValue={batch.batchCode}
            copiedId={copiedId}
            onCopy={onCopy}
          />
          <SummaryRow
            label="Batch ID"
            value={batch.batchId}
            mono
            copyId={`bid-${batch.batchId}`}
            copyValue={batch.batchId}
            copiedId={copiedId}
            onCopy={onCopy}
          />
          <SummaryRow label="Quantity" value={String(batch.quantity)} mono copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Category" value={batch.category} copiedId={copiedId} onCopy={onCopy} />
          <SummaryRow label="Partner Org" value={batch.orgName || 'Unassigned'} copiedId={copiedId} onCopy={onCopy} />
        </div>

        {org && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Assigned Partner
            </div>
            <PivotButton
              kind="org"
              title={org.name}
              subtitle={`${formatOrgTypeLabel(org.orgType)} · ${org.city || org.orgId}`}
              onClick={() => onPivot(`org:${org.orgId}`)}
            />
          </div>
        )}

        <div className="pt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateDeep('/admin/batches')}
            className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors"
          >
            <Layers className="w-3.5 h-3.5" />
            Open QR Batch Generator
          </button>
        </div>
      </div>
    );
  }

  return null;
}
