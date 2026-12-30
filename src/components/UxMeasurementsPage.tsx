import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  GraduationCap,
  MinusCircle,
  RotateCcw,
  Search,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Users,
  X,
} from 'lucide-react';
import { downloadCsvFile } from '../lib/qrscanService';
import {
  ACTION_TYPE_LABELS,
  INITIAL_CHECKLIST_ITEMS,
  JOURNEY_STEPS,
  PERSONA_PROFILES,
  PROS_CONS_DATA,
  QUADRANT_META,
  STATUS_LABELS,
  UX_MEASUREMENTS_STORAGE_KEY,
  computePersonaScore,
  type ActionType,
  type ChecklistStatus,
  type PersonaId,
  type QuadrantId,
} from '../data/uxMeasurementsData';

interface Props {
  onNotify?: (message: string) => void;
}

const PERSONA_ICONS: Record<PersonaId, typeof Users> = {
  user: Users,
  school: GraduationCap,
  partner: Building2,
  admin: ShieldCheck,
};

const QUADRANT_ORDER: QuadrantId[] = [
  'quick_wins',
  'strategic_bets',
  'fill_ins',
  'deprioritize',
];

const SEVERITY_STYLE: Record<'low' | 'medium' | 'high', string> = {
  high: 'text-rose-700',
  medium: 'text-amber-700',
  low: 'text-teal-800',
};

const SEVERITY_LABEL: Record<'low' | 'medium' | 'high', string> = {
  high: 'High friction',
  medium: 'Moderate friction',
  low: 'Minor friction',
};

const STATUS_SELECT_STYLE: Record<ChecklistStatus, string> = {
  planned: 'bg-white border-slate-300 text-slate-800',
  in_progress: 'bg-amber-50 border-amber-300 text-amber-900',
  done: 'bg-teal-50 border-teal-300 text-teal-900',
  deferred: 'bg-slate-100 border-slate-300 text-slate-700',
};

const QUADRANT_HEADER_TONE: Record<'teal' | 'amber' | 'slate' | 'rose', string> = {
  teal: 'text-teal-800',
  amber: 'text-amber-800',
  slate: 'text-slate-800',
  rose: 'text-rose-800',
};

const QUADRANT_SURFACE_TONE: Record<'teal' | 'amber' | 'slate' | 'rose', string> = {
  teal: 'border-teal-200 bg-teal-50/40',
  amber: 'border-amber-200 bg-amber-50/40',
  slate: 'border-slate-200 bg-slate-50/60',
  rose: 'border-rose-200 bg-rose-50/40',
};

function buildDefaultStatusMap(): Record<string, ChecklistStatus> {
  const map: Record<string, ChecklistStatus> = {};
  for (const item of INITIAL_CHECKLIST_ITEMS) {
    map[item.id] = item.defaultStatus;
  }
  return map;
}

function loadSavedStatusMap(): Record<string, ChecklistStatus> {
  const fallback = buildDefaultStatusMap();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(UX_MEASUREMENTS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const validStatuses: ChecklistStatus[] = ['planned', 'in_progress', 'done', 'deferred'];
    const merged: Record<string, ChecklistStatus> = { ...fallback };
    for (const item of INITIAL_CHECKLIST_ITEMS) {
      const candidate = parsed[item.id];
      if (typeof candidate === 'string' && validStatuses.includes(candidate as ChecklistStatus)) {
        merged[item.id] = candidate as ChecklistStatus;
      }
    }
    return merged;
  } catch {
    return fallback;
  }
}

function getPersonaLabel(scope: PersonaId | 'all'): string {
  if (scope === 'all') return 'All Personas';
  return PERSONA_PROFILES.find((p) => p.id === scope)?.shortLabel ?? scope;
}

export function UxMeasurementsPage({ onNotify }: Props) {
  const [statusMap, setStatusMap] = useState<Record<string, ChecklistStatus>>(loadSavedStatusMap);
  const [activePersona, setActivePersona] = useState<PersonaId | 'all'>('all');
  const [journeyPersona, setJourneyPersona] = useState<PersonaId>('user');
  const [actionFilter, setActionFilter] = useState<ActionType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<ChecklistStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const checklistSectionRef = useRef<HTMLElement | null>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    try {
      window.localStorage.setItem(UX_MEASUREMENTS_STORAGE_KEY, JSON.stringify(statusMap));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }, [statusMap]);

  useEffect(() => {
    if (!highlightedId) return;
    const timer = window.setTimeout(() => {
      setHighlightedId(null);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [highlightedId]);

  const personaScores = useMemo(
    () =>
      PERSONA_PROFILES.map((p) => ({
        id: p.id,
        score: computePersonaScore(p),
      })),
    [],
  );

  const overallScore = useMemo(() => {
    if (personaScores.length === 0) return 0;
    const total = personaScores.reduce((sum, p) => sum + p.score, 0);
    return Math.round(total / personaScores.length);
  }, [personaScores]);

  const summaryCounts = useMemo(() => {
    let mustHave = 0;
    let deprioritized = 0;
    let doneCount = 0;
    let actionableTotal = 0;
    let preLaunchOpen = 0;

    for (const item of INITIAL_CHECKLIST_ITEMS) {
      const currentStatus = statusMap[item.id] ?? item.defaultStatus;
      if (item.actionType === 'improve_now') mustHave += 1;
      if (item.actionType === 'deprioritize') {
        deprioritized += 1;
      } else {
        actionableTotal += 1;
        if (currentStatus === 'done') doneCount += 1;
      }
      if (item.preLaunchBlocker && currentStatus !== 'done') {
        preLaunchOpen += 1;
      }
    }

    const completionPct =
      actionableTotal === 0 ? 0 : Math.round((doneCount / actionableTotal) * 100);

    return {
      total: INITIAL_CHECKLIST_ITEMS.length,
      mustHave,
      deprioritized,
      doneCount,
      actionableTotal,
      completionPct,
      preLaunchOpen,
    };
  }, [statusMap]);

  const visiblePros = useMemo(
    () =>
      PROS_CONS_DATA.filter(
        (entry) =>
          entry.kind === 'pro' &&
          (activePersona === 'all' || entry.scope === 'all' || entry.scope === activePersona),
      ),
    [activePersona],
  );

  const visibleCons = useMemo(
    () =>
      PROS_CONS_DATA.filter(
        (entry) =>
          entry.kind === 'con' &&
          (activePersona === 'all' || entry.scope === 'all' || entry.scope === activePersona),
      ),
    [activePersona],
  );

  const visibleJourneySteps = useMemo(
    () =>
      JOURNEY_STEPS.filter((step) => step.persona === journeyPersona).sort(
        (a, b) => a.stageNumber - b.stageNumber,
      ),
    [journeyPersona],
  );

  const filteredChecklist = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return INITIAL_CHECKLIST_ITEMS.filter((item) => {
      if (activePersona !== 'all' && item.persona !== 'all' && item.persona !== activePersona) {
        return false;
      }
      if (actionFilter !== 'all' && item.actionType !== actionFilter) {
        return false;
      }
      const status = statusMap[item.id] ?? item.defaultStatus;
      if (statusFilter !== 'all' && status !== statusFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          item.title,
          item.summary,
          getPersonaLabel(item.persona),
          QUADRANT_META[item.quadrant].title,
          ACTION_TYPE_LABELS[item.actionType],
          item.routeLabel,
          item.route,
          item.metricToWatch,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [activePersona, actionFilter, statusFilter, searchQuery, statusMap]);

  const handleSelectPersonaFocus = (id: PersonaId | 'all') => {
    setActivePersona((prev) => {
      const next = id !== 'all' && prev === id ? 'all' : id;
      if (next !== 'all') {
        setJourneyPersona(next);
      }
      return next;
    });
  };

  const handleStatusChange = (itemId: string, nextStatus: ChecklistStatus) => {
    setStatusMap((prev) => ({
      ...prev,
      [itemId]: nextStatus,
    }));
    const item = INITIAL_CHECKLIST_ITEMS.find((entry) => entry.id === itemId);
    if (item && onNotify) {
      onNotify(`Marked "${item.title.slice(0, 42)}${item.title.length > 42 ? '…' : ''}" as ${STATUS_LABELS[nextStatus]}.`);
    }
  };

  const handleJumpFromMatrix = (itemId: string) => {
    setActivePersona('all');
    setActionFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
    setHighlightedId(itemId);

    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        const targetEl = rowRefs.current[itemId] ?? checklistSectionRef.current;
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 40);
    });
  };

  const handleClearFilters = () => {
    setActivePersona('all');
    setActionFilter('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  const handleExportCsv = () => {
    const headers = [
      'ID',
      'Title',
      'Persona',
      'Action Type',
      'Quadrant',
      'Impact',
      'Effort',
      'Status',
      'Pre-Launch Blocker',
      'Mapped Route',
      'Metric To Watch',
      'Summary',
    ];
    const rows = filteredChecklist.map((item) => [
      item.id,
      item.title,
      getPersonaLabel(item.persona),
      ACTION_TYPE_LABELS[item.actionType],
      QUADRANT_META[item.quadrant].title,
      item.impact.toUpperCase(),
      item.effort.toUpperCase(),
      STATUS_LABELS[statusMap[item.id] ?? item.defaultStatus],
      item.preLaunchBlocker ? 'YES' : 'NO',
      item.route,
      item.metricToWatch,
      item.summary,
    ]);
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(`qrscan-ux-measurements-${dateStamp}.csv`, headers, rows);
    onNotify?.(`Exported ${rows.length} UX measurement items to CSV.`);
  };

  const handleResetConfirm = () => {
    const defaults = buildDefaultStatusMap();
    setStatusMap(defaults);
    try {
      window.localStorage.removeItem(UX_MEASUREMENTS_STORAGE_KEY);
    } catch {
      // ignore
    }
    setConfirmReset(false);
    onNotify?.('Checklist statuses reset to baseline audit defaults.');
  };

  const hasActiveFilters =
    activePersona !== 'all' ||
    actionFilter !== 'all' ||
    statusFilter !== 'all' ||
    searchQuery.trim().length > 0;

  return (
    <div className="space-y-8 pb-6">
      {/* Header & Overall Readiness Summary */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <p className="text-xs font-mono font-semibold text-teal-800 tracking-wide uppercase">
              Super Admin Product Audit · Internal Only
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              UX Measurements &amp; Roadmap Mapper
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Senior product review across all four QR Scan stakeholders—evaluating strengths,
              gaps, must-have improvements, and what to deprioritize before public launch.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors"
            >
              <Download className="w-4 h-4 text-teal-700" />
              Export CSV
            </button>
            {activePersona !== 'all' && (
              <button
                type="button"
                onClick={() => setActivePersona('all')}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                Showing {getPersonaLabel(activePersona)}
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-200">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-600">Overall UX Readiness</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                {overallScore}
              </span>
              <span className="font-mono text-xs text-slate-500 tabular-nums">/ 100</span>
            </div>
            <div className="mt-2 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-700 rounded-full transition-all"
                style={{ width: `${overallScore}%` }}
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-600">Improve — Must Have</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                {summaryCounts.mustHave}
              </span>
              <span className="text-xs text-slate-600 tabular-nums">
                {summaryCounts.preLaunchOpen} pre-launch open
              </span>
            </div>
            <div className="mt-2 text-[11px] text-slate-600">
              Includes temporary ₹0/₹1 test tick removal
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-600">Deprioritized / Deferred</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                {summaryCounts.deprioritized}
              </span>
              <span className="text-xs text-slate-600">out of v1</span>
            </div>
            <div className="mt-2 text-[11px] text-slate-600">
              Protects launch speed &amp; focus
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-600">Actionable Progress</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl sm:text-3xl font-bold text-teal-800 tabular-nums">
                {summaryCounts.completionPct}%
              </span>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {summaryCounts.doneCount}/{summaryCounts.actionableTotal} done
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-700 rounded-full transition-all"
                style={{ width: `${summaryCounts.completionPct}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 4 Balanced Persona Scorecards */}
      <section className="space-y-4" aria-labelledby="persona-scorecards-heading">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h3
              id="persona-scorecards-heading"
              className="font-display text-lg font-bold text-slate-900"
            >
              Balanced 4-Persona Scorecards
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Select any persona card to focus Pros &amp; Cons, Journey Gaps, and the Checklist on
              that stakeholder.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 tabular-nums">
            Equal 25% weight · 5 dimensions (1–5)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PERSONA_PROFILES.map((persona) => {
            const Icon = PERSONA_ICONS[persona.id];
            const score = computePersonaScore(persona);
            const isSelected = activePersona === persona.id;

            return (
              <div
                key={persona.id}
                className={`bg-white rounded-xl border transition-colors p-5 flex flex-col gap-4 ${
                  isSelected
                    ? 'border-teal-700 ring-1 ring-teal-700'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => handleSelectPersonaFocus(persona.id)}
                    className="text-left min-w-0 flex-1 group"
                  >
                    <div className="flex items-center gap-2 text-teal-800">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="font-display text-base font-bold text-slate-900 group-hover:text-teal-800 transition-colors">
                        {persona.label}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{persona.subtitle}</p>
                  </button>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums leading-none">
                      {score}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 mt-1 tabular-nums">
                      / 100
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">{persona.summary}</p>

                <div className="space-y-2.5 pt-2 border-t border-slate-100">
                  {persona.dimensions.map((dim) => {
                    const pct = (dim.score / 5) * 100;
                    const barColor =
                      dim.score >= 4
                        ? 'bg-teal-700'
                        : dim.score === 3
                          ? 'bg-amber-600'
                          : 'bg-rose-600';
                    return (
                      <div key={dim.id} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">{dim.label}</span>
                          <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums">
                            {dim.score}/5
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-600 leading-snug">{dim.note}</p>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-3 mt-auto border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                    {persona.primaryRoutes.slice(0, 3).map((route) => (
                      <Link
                        key={route.to}
                        to={route.to}
                        className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:text-teal-950"
                      >
                        {route.label}
                        <ArrowUpRight className="w-3 h-3" />
                      </Link>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectPersonaFocus(persona.id)}
                    className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg border transition-colors ${
                      isSelected
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    {isSelected ? 'Focused' : 'Focus Persona'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pros & Cons Comparison */}
      <section className="space-y-4" aria-labelledby="pros-cons-heading">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 id="pros-cons-heading" className="font-display text-lg font-bold text-slate-900">
              Product Pros &amp; Cons
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Grounded directly in the current QR Scan product, security rules, and pilot
              readiness.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter pros and cons by persona">
            <button
              type="button"
              role="tab"
              aria-selected={activePersona === 'all'}
              onClick={() => handleSelectPersonaFocus('all')}
              className={`min-h-[40px] px-3 text-xs font-semibold rounded-lg border transition-colors ${
                activePersona === 'all'
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              All
            </button>
            {PERSONA_PROFILES.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={activePersona === p.id}
                onClick={() => handleSelectPersonaFocus(p.id)}
                className={`min-h-[40px] px-3 text-xs font-semibold rounded-lg border transition-colors ${
                  activePersona === p.id
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {p.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ThumbsUp className="w-4 h-4 text-teal-700" />
                <h4 className="font-display text-sm font-bold text-slate-900">
                  Strengths (Pros)
                </h4>
              </div>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {visiblePros.length} items
              </span>
            </div>
            <ul className="space-y-3.5">
              {visiblePros.map((item) => (
                <li key={item.id} className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                    <span className="text-[11px] font-mono text-teal-800 shrink-0">
                      {getPersonaLabel(item.scope)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                  {item.route && (
                    <Link
                      to={item.route}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 hover:text-teal-950"
                    >
                      Open {item.routeLabel || item.route}
                      <ArrowUpRight className="w-3 h-3" />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <ThumbsDown className="w-4 h-4 text-rose-700" />
                <h4 className="font-display text-sm font-bold text-slate-900">
                  Current Gaps &amp; Risks (Cons)
                </h4>
              </div>
              <span className="font-mono text-xs text-slate-600 tabular-nums">
                {visibleCons.length} items
              </span>
            </div>
            <ul className="space-y-3.5">
              {visibleCons.map((item) => (
                <li key={item.id} className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-sm font-semibold text-slate-900">{item.title}</div>
                    <span className="text-[11px] font-mono text-rose-700 shrink-0">
                      {getPersonaLabel(item.scope)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                  {item.route && (
                    <Link
                      to={item.route}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-800 hover:text-teal-950"
                    >
                      Inspect {item.routeLabel || item.route}
                      <ArrowUpRight className="w-3 h-3" />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* End-to-End Journey Gap Mapper */}
      <section className="space-y-4" aria-labelledby="journey-gaps-heading">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 id="journey-gaps-heading" className="font-display text-lg font-bold text-slate-900">
              End-to-End Journey Gaps
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Step-by-step comparison of ideal UX versus current friction, mapped to each live page.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Journey persona selector">
            {PERSONA_PROFILES.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={journeyPersona === p.id}
                onClick={() => setJourneyPersona(p.id)}
                className={`min-h-[40px] px-3.5 text-xs font-semibold rounded-lg border transition-colors ${
                  journeyPersona === p.id
                    ? 'bg-teal-700 border-teal-700 text-white'
                    : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {p.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleJourneySteps.map((step) => (
            <div
              key={step.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-mono text-slate-600 tabular-nums">
                    Stage {step.stageNumber} ·{' '}
                    <span className={`font-semibold ${SEVERITY_STYLE[step.severity]}`}>
                      {SEVERITY_LABEL[step.severity]}
                    </span>
                  </div>
                  <h4 className="font-display text-base font-bold text-slate-900">{step.stage}</h4>
                </div>
                <Link
                  to={step.route}
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg shrink-0 whitespace-nowrap"
                >
                  Open {step.routeLabel}
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="space-y-2.5 text-xs pt-2 border-t border-slate-100">
                <div>
                  <span className="font-semibold text-slate-900">Ideal UX: </span>
                  <span className="text-slate-600 leading-relaxed">{step.ideal}</span>
                </div>
                <div>
                  <span className="font-semibold text-rose-800">Current gap: </span>
                  <span className="text-slate-700 leading-relaxed">{step.currentGap}</span>
                </div>
                <div>
                  <span className="font-semibold text-teal-900">Recommended fix: </span>
                  <span className="text-slate-700 leading-relaxed">{step.recommendedFix}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Interactive 2x2 Impact-vs-Effort Matrix */}
      <section className="space-y-4" aria-labelledby="impact-effort-heading">
        <div>
          <h3 id="impact-effort-heading" className="font-display text-lg font-bold text-slate-900">
            Impact-vs-Effort Matrix
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Click any item to jump straight to it inside the checklist below and update its status.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {QUADRANT_ORDER.map((quadId) => {
            const meta = QUADRANT_META[quadId];
            const items = INITIAL_CHECKLIST_ITEMS.filter((item) => item.quadrant === quadId);
            return (
              <div
                key={quadId}
                className={`rounded-xl border p-5 space-y-3.5 ${QUADRANT_SURFACE_TONE[meta.tone]}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className={`font-display text-base font-bold ${QUADRANT_HEADER_TONE[meta.tone]}`}>
                      {meta.title}
                    </div>
                    <div className="text-[11px] font-mono text-slate-600 mt-0.5">
                      {meta.axisHint}
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                    {items.length}
                  </span>
                </div>
                <p className="text-xs text-slate-700">{meta.guidance}</p>

                <div className="space-y-2 pt-1">
                  {items.map((item) => {
                    const currentStatus = statusMap[item.id] ?? item.defaultStatus;
                    const isDone = currentStatus === 'done';
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleJumpFromMatrix(item.id)}
                        className="w-full text-left p-3 rounded-lg bg-white border border-slate-200 hover:border-teal-600 transition-colors space-y-1"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`text-xs font-semibold leading-snug ${
                              isDone ? 'text-slate-500 line-through' : 'text-slate-900'
                            }`}
                          >
                            {item.title}
                          </span>
                          {isDone ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                          ) : item.actionType === 'deprioritize' ? (
                            <MinusCircle className="w-3.5 h-3.5 text-rose-700 shrink-0 mt-0.5" />
                          ) : null}
                        </div>
                        <div className="text-[11px] text-slate-600 font-mono">
                          {getPersonaLabel(item.persona)} · {STATUS_LABELS[currentStatus]}
                          {item.preLaunchBlocker ? ' · Pre-launch' : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Improve vs. Deprioritize Checklist */}
      <section
        ref={checklistSectionRef}
        className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5"
        aria-labelledby="checklist-heading"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 id="checklist-heading" className="font-display text-lg font-bold text-slate-900">
              Improve vs. Deprioritize Checklist
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Status changes save automatically in this browser so you can track product decisions
              across sessions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-slate-700 tabular-nums">
              Showing {filteredChecklist.length} of {INITIAL_CHECKLIST_ITEMS.length}
            </span>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Progress
              </button>
            ) : (
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-xs">
                <span className="font-medium text-rose-900">Reset all statuses?</span>
                <button
                  type="button"
                  onClick={handleResetConfirm}
                  className="min-h-[32px] px-2.5 rounded bg-rose-700 hover:bg-rose-800 text-white font-semibold"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[32px] px-2 rounded text-slate-700 hover:text-slate-950 font-semibold"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Filter Toolbar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <label className="relative block sm:col-span-2 lg:col-span-1">
            <span className="sr-only">Search UX measurements</span>
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search items or routes…"
              className="w-full min-h-[44px] pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-500 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            />
          </label>

          <label className="block">
            <span className="sr-only">Filter by persona</span>
            <select
              value={activePersona}
              onChange={(e) => setActivePersona(e.target.value as PersonaId | 'all')}
              className="w-full min-h-[44px] px-3 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            >
              <option value="all">Persona: All</option>
              {PERSONA_PROFILES.map((p) => (
                <option key={p.id} value={p.id}>
                  Persona: {p.shortLabel}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="sr-only">Filter by action type</span>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value as ActionType | 'all')}
              className="w-full min-h-[44px] px-3 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            >
              <option value="all">Action: All</option>
              <option value="improve_now">Improve — Must Have</option>
              <option value="improve_next">Improve — Next</option>
              <option value="deprioritize">Deprioritize / Defer</option>
            </select>
          </label>

          <label className="block">
            <span className="sr-only">Filter by status</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ChecklistStatus | 'all')}
              className="w-full min-h-[44px] px-3 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
            >
              <option value="all">Status: All</option>
              <option value="planned">Status: Planned</option>
              <option value="in_progress">Status: In Progress</option>
              <option value="done">Status: Done</option>
              <option value="deferred">Status: Deferred</option>
            </select>
          </label>
        </div>

        {/* Checklist Rows */}
        {filteredChecklist.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-slate-300 rounded-xl space-y-3">
            <p className="text-sm font-medium text-slate-800">
              No UX measurement items match the current filters.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
            {filteredChecklist.map((item) => {
              const currentStatus = statusMap[item.id] ?? item.defaultStatus;
              const isHighlighted = highlightedId === item.id;
              const quadrant = QUADRANT_META[item.quadrant];

              return (
                <div
                  key={item.id}
                  ref={(el) => {
                    rowRefs.current[item.id] = el;
                  }}
                  className={`p-4 sm:p-5 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    isHighlighted ? 'bg-teal-50' : 'bg-white hover:bg-slate-50/70'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="text-[11px] font-mono text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className={QUADRANT_HEADER_TONE[quadrant.tone]}>
                        {quadrant.title}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{ACTION_TYPE_LABELS[item.actionType]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getPersonaLabel(item.persona)}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Impact: {item.impact.toUpperCase()} / Effort: {item.effort.toUpperCase()}
                      </span>
                      {item.preLaunchBlocker && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-rose-700">Pre-Launch Required</span>
                        </>
                      )}
                    </div>

                    <div
                      className={`text-sm font-semibold leading-snug ${
                        currentStatus === 'done'
                          ? 'text-slate-500 line-through'
                          : 'text-slate-900'
                      }`}
                    >
                      {item.title}
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                      {item.summary}
                    </p>

                    <div className="text-[11px] text-slate-600 pt-0.5">
                      <span className="font-semibold text-slate-700">Success metric:</span>{' '}
                      <span className="font-mono">{item.metricToWatch}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 shrink-0">
                    <label className="min-w-[140px]">
                      <span className="sr-only">Update status for {item.title}</span>
                      <select
                        value={currentStatus}
                        onChange={(e) =>
                          handleStatusChange(item.id, e.target.value as ChecklistStatus)
                        }
                        className={`w-full min-h-[42px] px-3 text-xs font-semibold border rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700 ${STATUS_SELECT_STYLE[currentStatus]}`}
                      >
                        <option value="planned">Planned</option>
                        <option value="in_progress">In Progress</option>
                        <option value="done">Done</option>
                        <option value="deferred">Deferred</option>
                      </select>
                    </label>

                    <Link
                      to={item.route}
                      className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-white hover:bg-teal-50 border border-teal-300 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Open {item.routeLabel}
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
