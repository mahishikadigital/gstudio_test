import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  ShieldCheck,
  Search,
  Download,
  BellRing,
  Smartphone,
  Check,
  Edit3,
  Layers,
  ArrowRight,
} from 'lucide-react';
import type {
  Organisation,
  OrgRosterEntry,
  PublicTag,
  TagBatch,
  TagStatus,
} from '../types/qrscan';
import {
  downloadCsvFile,
  fetchPublicTagByToken,
  recordOrgDistributionReminder,
  updateOrgRosterUnitAlias,
} from '../lib/qrscanService';
import { formatShortDateTime, TagStatusText } from './StatusText';

export type B2bSection = 'overview' | 'roster' | 'batches';

interface Props {
  section: B2bSection;
  organisations: Organisation[];
  roster: OrgRosterEntry[];
  batches: TagBatch[];
  controlledOrgId?: string;
  onSelectOrgId?: (orgId: string) => void;
  onRefresh: () => Promise<void>;
  onPreviewTagInFinder: (tag: PublicTag) => void;
  onNotify: (msg: string) => void;
}

export function B2bConsole({
  section,
  organisations,
  roster,
  batches,
  controlledOrgId,
  onSelectOrgId,
  onRefresh,
  onPreviewTagInFinder,
  onNotify,
}: Props) {
  const [selectedOrgId, setSelectedOrgId] = useState<string>(organisations[0]?.orgId || '');
  const [statusFilter, setStatusFilter] = useState<'all' | TagStatus>('all');
  const [search, setSearch] = useState('');
  const [editingToken, setEditingToken] = useState<string | null>(null);
  const [aliasDraft, setAliasDraft] = useState('');

  const effectiveOrgId = controlledOrgId || selectedOrgId;
  const handleSelectOrg = (nextId: string) => {
    setSelectedOrgId(nextId);
    onSelectOrgId?.(nextId);
  };

  const activeOrg = useMemo(
    () => organisations.find((o) => o.orgId === effectiveOrgId) || organisations[0] || null,
    [organisations, effectiveOrgId],
  );

  const orgEntries = useMemo(() => {
    if (!activeOrg) return [];
    return roster.filter((r) => r.orgId === activeOrg.orgId);
  }, [roster, activeOrg]);

  const orgBatches = useMemo(() => {
    if (!activeOrg) return [];
    return batches.filter((b) => b.orgId === activeOrg.orgId);
  }, [batches, activeOrg]);

  const filteredEntries = useMemo(() => {
    return orgEntries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        entry.tagCode.toLowerCase().includes(q) ||
        entry.unitAlias.toLowerCase().includes(q) ||
        entry.publicToken.toLowerCase().includes(q)
      );
    });
  }, [orgEntries, statusFilter, search]);

  const totalAllocated = orgEntries.length;
  const activatedCount = orgEntries.filter(
    (e) => e.status === 'active' || e.status === 'lost_mode' || e.status === 'paused',
  ).length;
  const unactivatedCount = orgEntries.filter((e) => e.status === 'unactivated').length;
  const graceCount = orgEntries.filter((e) => e.status === 'grace' || e.status === 'expired').length;
  const activationPct = totalAllocated > 0 ? Math.round((activatedCount / totalAllocated) * 100) : 0;

  const handleExportUnactivated = () => {
    if (!activeOrg) return;
    const unact = orgEntries.filter((e) => e.status === 'unactivated');
    downloadCsvFile(
      `${activeOrg.orgId}_unactivated_aliases.csv`,
      ['Tag Code', 'Unit / Student Alias', 'Category', 'Status', 'Reminders Sent', 'Last Reminder'],
      unact.map((e) => [
        e.tagCode,
        e.unitAlias || 'Unassigned',
        e.category,
        e.status,
        String(e.reminderSentCount),
        e.lastReminderAt || 'Never',
      ]),
    );
    onNotify(`Exported ${unact.length} anonymized unactivated tag rows.`);
  };

  if (!activeOrg) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
        <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
        <h3 className="font-display text-base font-semibold text-slate-900">
          No B2B Organisation Assigned
        </h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          Partner Housing Societies (RWAs), Schools, and Vehicle Dealers manage anonymized bulk tag distribution here. Onboard an organisation under Super Admin → B2B Partners to inspect its rollout.
        </p>
      </div>
    );
  }

  const orgSelectorBar = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
        <select
          value={activeOrg.orgId}
          onChange={(e) => handleSelectOrg(e.target.value)}
          className="w-full sm:w-auto min-h-[44px] px-3.5 text-sm font-semibold text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
        >
          {organisations.map((o) => (
            <option key={o.orgId} value={o.orgId}>
              {o.name} ({o.orgType.toUpperCase()} · {o.city})
            </option>
          ))}
        </select>
        <span className="text-xs text-slate-700">
          Coordinator: {activeOrg.contactName} · Plan: {activeOrg.planTier.replace('_', ' ')}
        </span>
      </div>
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-teal-900 whitespace-nowrap">
        <ShieldCheck className="w-4 h-4 text-teal-700" />
        Zero Resident PII
      </span>
    </div>
  );

  // =========================================================================
  // ROUTE: /b2b/overview
  // =========================================================================
  if (section === 'overview') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Partner Rollout Overview</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Track society and school sticker adoption metrics without ever exposing resident phone numbers.
          </p>
        </div>

        {orgSelectorBar}

        {/* Privacy Wall Guarantee Banner */}
        <div className="px-4 py-3 rounded-xl bg-teal-50/70 border border-teal-200 flex items-start gap-2.5 text-xs text-teal-950">
          <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
          <span>
            <strong>B2B Privacy Wall Enforced:</strong> Society & School admins track org-owned unit/student aliases and activation rates only. Resident phone numbers and private alerts remain isolated at the Firestore rules layer.
          </span>
        </div>

        {/* B2B KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Allocated Stickers</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {totalAllocated}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Activation Progress</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold text-emerald-700 tabular-nums">
                {activationPct}%
              </span>
              <span className="text-xs text-slate-500 tabular-nums">
                ({activatedCount}/{totalAllocated})
              </span>
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Unactivated Pending</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {unactivatedCount}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Grace / Renewal Due</div>
            <div className="mt-1 font-display text-2xl font-bold text-amber-700 tabular-nums">
              {graceCount}
            </div>
          </div>
        </div>

        {/* Quick Navigation Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link
            to="/b2b/roster"
            className="p-5 bg-white border border-slate-200 hover:border-teal-600 rounded-xl transition-colors flex items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="font-display text-sm font-semibold text-slate-900">
                Anonymized Rollout Roster ({totalAllocated})
              </div>
              <p className="text-xs text-slate-500">
                Edit flat/student aliases, log distribution reminders, and export unactivated CSV reports.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-teal-700 shrink-0" />
          </Link>

          <Link
            to="/b2b/batches"
            className="p-5 bg-white border border-slate-200 hover:border-teal-600 rounded-xl transition-colors flex items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="font-display text-sm font-semibold text-slate-900">
                Assigned Partner Batches ({orgBatches.length})
              </div>
              <p className="text-xs text-slate-500">
                Audit physical QR sticker print runs allocated to {activeOrg.name}.
              </p>
            </div>
            <ArrowRight className="w-4 h-4 text-teal-700 shrink-0" />
          </Link>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ROUTE: /b2b/batches
  // =========================================================================
  if (section === 'batches') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Assigned Partner Batches</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Non-sequential cryptographic QR print runs allocated to your society or school.
          </p>
        </div>

        {orgSelectorBar}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-display font-semibold text-slate-900">
              <Layers className="w-4 h-4 text-teal-700" />
              Sticker Batches for {activeOrg.name} ({orgBatches.length})
            </div>
          </div>

          {orgBatches.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No manufacturing batches assigned to {activeOrg.name} yet. Platform admins can allocate new batches from Super Admin → QR Batch Generator.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-5">Batch Code</th>
                    <th className="py-2.5 px-4">Category</th>
                    <th className="py-2.5 px-4 text-right">Sticker Qty</th>
                    <th className="py-2.5 px-5 text-right">Issued On</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {orgBatches.map((b) => (
                    <tr key={b.batchId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 font-mono font-semibold text-slate-900">{b.batchCode}</td>
                      <td className="py-3 px-4 capitalize text-slate-600">{b.category}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                        {b.quantity}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-500">
                        {formatShortDateTime(b.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // ROUTE: /b2b/roster
  // =========================================================================
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Anonymized Rollout Roster</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage flat/unit or bus-route aliases and log activation reminders without viewing personal resident details.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportUnactivated}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 text-teal-700" />
          Export Unactivated Aliases CSV
        </button>
      </div>

      {orgSelectorBar}

      {/* Anonymized Rollout Roster Data Grid */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-0 sm:max-w-sm">
            <Search className="w-4 h-4 text-slate-600 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by flat/unit alias or tag code…"
              className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm text-slate-950 placeholder:text-slate-500 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:bg-white focus:border-teal-700"
            />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {(['all', 'unactivated', 'active', 'grace'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[36px] px-3 py-1 text-xs font-semibold rounded-md capitalize whitespace-nowrap ${
                  statusFilter === st ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-700'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-5">Tag Code</th>
                <th className="py-2.5 px-4">Org-Owned Unit / Student Alias</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Reminders</th>
                <th className="py-2.5 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No roster tags match your current filter.
                  </td>
                </tr>
              ) : (
                filteredEntries.map((entry) => {
                  const isEditing = editingToken === entry.publicToken;
                  return (
                    <tr key={entry.publicToken} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {entry.tagCode}
                      </td>
                      <td className="py-3 px-4">
                        {isEditing ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              maxLength={60}
                              value={aliasDraft}
                              onChange={(e) => setAliasDraft(e.target.value)}
                              className="h-8 px-2.5 text-xs border border-teal-600 rounded bg-white focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await updateOrgRosterUnitAlias(entry.publicToken, aliasDraft);
                                setEditingToken(null);
                                await onRefresh();
                                onNotify(`Updated alias for ${entry.tagCode}.`);
                              }}
                              className="p-1.5 text-white bg-teal-700 rounded hover:bg-teal-800"
                              aria-label="Save alias"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-800">
                              {entry.unitAlias || 'Unassigned'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingToken(entry.publicToken);
                                setAliasDraft(entry.unitAlias);
                              }}
                              aria-label={`Edit alias for ${entry.tagCode}`}
                              className="text-slate-400 hover:text-teal-700"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 capitalize text-slate-600">{entry.category}</td>
                      <td className="py-3 px-4">
                        <TagStatusText status={entry.status} />
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                        {entry.reminderSentCount}
                        {entry.lastReminderAt && (
                          <span className="text-[11px] text-slate-400 ml-1">
                            ({entry.lastReminderAt})
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {entry.status === 'unactivated' && (
                            <button
                              type="button"
                              onClick={async () => {
                                await recordOrgDistributionReminder(entry);
                                await onRefresh();
                                onNotify(`Logged distribution nudge for ${entry.unitAlias || entry.tagCode}.`);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded"
                            >
                              <BellRing className="w-3 h-3" />
                              Log Reminder
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              const tag = await fetchPublicTagByToken(entry.publicToken);
                              if (tag) onPreviewTagInFinder(tag);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded"
                          >
                            <Smartphone className="w-3 h-3" />
                            Scan View
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
