import { useEffect, useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Car,
  Baby,
  Plus,
  QrCode,
  ShieldAlert,
  Users,
  Bell,
  Ban,
  Search,
  Check,
  Smartphone,
  Copy,
  RefreshCw,
  Clock,
  Trash2,
} from 'lucide-react';
import type {
  AlertSession,
  BlockRule,
  Guardian,
  PrivateTag,
  PublicTag,
  TagCategory,
  TagStatus,
} from '../types/qrscan';
import {
  addFamilyGuardian,
  blockFinderAndReportAbuse,
  claimChildSosSession,
  createPersonalTag,
  removeBlockRule,
  removeFamilyGuardian,
  renewTagSubscription,
  resolveAlertSession,
  sendOwnerQuickReply,
  setGuardianConsentStatus,
  updateTagConfiguration,
} from '../lib/qrscanService';
import {
  AlertStatusText,
  formatShortDateTime,
  GuardianConsentText,
  TagStatusText,
} from './StatusText';
import { TagActivationFlow } from './TagActivationFlow';

interface Props {
  uid: string;
  userPhone: string;
  publicTags: PublicTag[];
  privateMap: Record<string, PrivateTag>;
  guardians: Guardian[];
  alerts: AlertSession[];
  blockRules: BlockRule[];
  onRefresh: () => Promise<void>;
  onPreviewTagInFinder: (tag: PublicTag) => void;
  onNotify: (msg: string) => void;
}

type OwnerTab = 'tags' | 'alerts' | 'guardians' | 'blocked';

const QUICK_REPLIES = [
  'Coming in 5 mins, sorry for the inconvenience.',
  'Moving the vehicle right now.',
  'Please wait 2 minutes — sending someone down.',
];

export function OwnerDashboard({
  uid,
  userPhone,
  publicTags,
  privateMap,
  guardians,
  alerts,
  blockRules,
  onRefresh,
  onPreviewTagInFinder,
  onNotify,
}: Props) {
  const [tab, setTab] = useState<OwnerTab>('tags');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | TagCategory>('all');
  const [selectedToken, setSelectedToken] = useState<string>(publicTags[0]?.publicToken || '');
  const [showActivateModal, setShowActivateModal] = useState(false);
  const [showNewTagForm, setShowNewTagForm] = useState(false);

  // Selected Tag editor state
  const selectedTag = useMemo(
    () => publicTags.find((t) => t.publicToken === selectedToken) || publicTags[0] || null,
    [publicTags, selectedToken],
  );
  const selectedPrivate = selectedTag ? privateMap[selectedTag.publicToken] : undefined;

  const [editStatus, setEditStatus] = useState<TagStatus>('active');
  const [editDisplayTitle, setEditDisplayTitle] = useState('');
  const [editPrivateLabel, setEditPrivateLabel] = useState('');
  const [editFullPlate, setEditFullPlate] = useState('');
  const [editShowLast4, setEditShowLast4] = useState(true);
  const [editLostModeNote, setEditLostModeNote] = useState('');
  const [editQuietEnabled, setEditQuietEnabled] = useState(false);
  const [editQuietStart, setEditQuietStart] = useState('22:30');
  const [editQuietEnd, setEditQuietEnd] = useState('06:30');
  const [editQuietActiveNow, setEditQuietActiveNow] = useState(false);
  const [editPhone, setEditPhone] = useState(userPhone);
  const [savingTag, setSavingTag] = useState(false);

  // Create personal tag form state
  const [newCat, setNewCat] = useState<TagCategory>('vehicle');
  const [newPrivateLabel, setNewPrivateLabel] = useState('');
  const [newPublicTitle, setNewPublicTitle] = useState('');
  const [newPlate, setNewPlate] = useState('');
  const [creatingTag, setCreatingTag] = useState(false);

  // Guardian form state
  const [gName, setGName] = useState('');
  const [gRel, setGRel] = useState('Spouse');
  const [gPhone, setGPhone] = useState('');
  const [addingGuardian, setAddingGuardian] = useState(false);

  // Custom quick reply input keyed by sessionId
  const [customReplies, setCustomReplies] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!selectedTag) return;
    setSelectedToken(selectedTag.publicToken);
    setEditStatus(selectedTag.status);
    setEditDisplayTitle(selectedTag.displayTitle);
    setEditLostModeNote(selectedTag.lostModeNote);
    setEditQuietActiveNow(selectedTag.quietHoursActive);
    if (selectedPrivate) {
      setEditPrivateLabel(selectedPrivate.privateLabel);
      setEditFullPlate(selectedPrivate.fullPlateNumber);
      setEditShowLast4(selectedPrivate.showPlateLast4);
      setEditQuietEnabled(selectedPrivate.quietHoursEnabled);
      setEditQuietStart(selectedPrivate.quietHoursStart);
      setEditQuietEnd(selectedPrivate.quietHoursEnd);
      setEditPhone(selectedPrivate.ownerPhone || userPhone);
    }
  }, [selectedTag, selectedPrivate, userPhone]);

  const filteredTags = useMemo(() => {
    return publicTags.filter((t) => {
      if (catFilter !== 'all' && t.category !== catFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      const priv = privateMap[t.publicToken];
      return (
        t.tagCode.toLowerCase().includes(q) ||
        t.displayTitle.toLowerCase().includes(q) ||
        (priv?.privateLabel || '').toLowerCase().includes(q) ||
        (priv?.fullPlateNumber || '').toLowerCase().includes(q)
      );
    });
  }, [publicTags, privateMap, catFilter, search]);

  const activeCount = publicTags.filter((t) => t.status === 'active' || t.status === 'lost_mode').length;
  const graceCount = publicTags.filter((t) => t.status === 'grace' || t.status === 'expired').length;
  const acceptedGuardians = guardians.filter((g) => g.consentStatus === 'accepted');
  const pendingGuardians = guardians.filter((g) => g.consentStatus === 'pending');
  const openAlerts = alerts.filter(
    (a) => a.status === 'whatsapp_sent' || a.status === 'sms_fallback_sent' || a.status === 'sos_dispatched',
  );

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTag || !selectedPrivate) return;
    setSavingTag(true);
    try {
      await updateTagConfiguration({
        publicTag: selectedTag,
        privateTag: selectedPrivate,
        status: editStatus,
        displayTitle: editDisplayTitle,
        privateLabel: editPrivateLabel,
        fullPlateNumber: editFullPlate,
        showPlateLast4: editShowLast4,
        lostModeNote: editLostModeNote,
        quietHoursEnabled: editQuietEnabled,
        quietHoursStart: editQuietStart,
        quietHoursEnd: editQuietEnd,
        quietHoursActive: editQuietActiveNow,
        ownerPhone: editPhone,
      });
      await onRefresh();
      onNotify(`Saved privacy & alert settings for ${selectedTag.tagCode}.`);
    } finally {
      setSavingTag(false);
    }
  };

  const handleCreatePersonalTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPrivateLabel.trim()) return;
    setCreatingTag(true);
    try {
      const tok = await createPersonalTag({
        uid,
        category: newCat,
        privateLabel: newPrivateLabel,
        displayTitle: newCat === 'child' ? 'Verified Child Safety Tag' : newPublicTitle || newPrivateLabel,
        fullPlateNumber: newPlate,
        showPlateLast4: true,
        ownerPhone: userPhone,
      });
      setNewPrivateLabel('');
      setNewPublicTitle('');
      setNewPlate('');
      setShowNewTagForm(false);
      await onRefresh();
      setSelectedToken(tok);
      onNotify('Created new personal safety tag.');
    } finally {
      setCreatingTag(false);
    }
  };

  const handleAddGuardian = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gName.trim() || !gPhone.trim()) return;
    if (guardians.length >= 4) {
      onNotify('Maximum 4 emergency guardians per family account.');
      return;
    }
    setAddingGuardian(true);
    try {
      await addFamilyGuardian({
        ownerId: uid,
        tagToken: '',
        name: gName,
        relationship: gRel,
        phoneRaw: gPhone,
        priority: guardians.length + 1,
      });
      setGName('');
      setGPhone('');
      await onRefresh();
      onNotify('Guardian invite sent — awaiting explicit consent.');
    } finally {
      setAddingGuardian(false);
    }
  };

  const scanUrl = selectedTag
    ? `${window.location.origin}/?scan=${selectedTag.publicToken}`
    : '';

  return (
    <div className="space-y-6">
      {/* Pending Guardian Consent Warning Banner (Product Gap #5) */}
      {pendingGuardians.length > 0 && (
        <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-900">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>{pendingGuardians.length} guardian invite pending consent</strong> ({pendingGuardians.map((g) => g.name).join(', ')}). Child SOS alerts route only to verified guardians plus 112 / 1098 until accepted.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setTab('guardians')}
            className="text-xs font-semibold text-amber-900 underline underline-offset-2 whitespace-nowrap"
          >
            Review Guardians
          </button>
        </div>
      )}

      {/* KPI Strip (Single-Elevation, Tabular Numerals) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">Active Family Tags</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {activeCount}
            </span>
            <span className="text-xs text-slate-500">of {publicTags.length} linked</span>
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">Verified Guardians</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-display text-2xl font-bold text-slate-900 tabular-nums">
              {acceptedGuardians.length}
            </span>
            <span className="text-xs text-slate-500">
              {pendingGuardians.length > 0 ? `· ${pendingGuardians.length} pending` : '· Max 4'}
            </span>
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">Open Alerts</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-display text-2xl font-bold tabular-nums ${
                openAlerts.length > 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {openAlerts.length}
            </span>
            <span className="text-xs text-slate-500">· {alerts.length} total logged</span>
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">Renewals / Grace</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span
              className={`font-display text-2xl font-bold tabular-nums ${
                graceCount > 0 ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {graceCount}
            </span>
            <span className="text-xs text-slate-500">· 30-day safety grace</span>
          </div>
        </div>
      </div>

      {/* Sub-navigation & Primary Owner Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
          {(
            [
              { id: 'tags', label: 'Family Tags', count: publicTags.length },
              { id: 'alerts', label: 'Alert History', count: alerts.length },
              { id: 'guardians', label: 'Guardians', count: guardians.length },
              { id: 'blocked', label: 'Blocked Devices', count: blockRules.length },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}{' '}
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">({item.count})</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowActivateModal((v) => !v);
              setShowNewTagForm(false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <QrCode className="w-3.5 h-3.5 text-teal-700" />
            Activate Pack Sticker
          </button>
          <button
            type="button"
            onClick={() => {
              setShowNewTagForm((v) => !v);
              setShowActivateModal(false);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Personal Tag
          </button>
        </div>
      </div>

      {/* Desktop Manual Sticker Activation Panel (Product Gap #1) */}
      {showActivateModal && (
        <TagActivationFlow
          uid={uid}
          defaultPhone={userPhone}
          onRequireSignIn={() => {}}
          onActivated={async (tok) => {
            await onRefresh();
            setSelectedToken(tok);
            setShowActivateModal(false);
            onNotify('Physical sticker activated and bound to your Family Account.');
          }}
          onCancel={() => setShowActivateModal(false)}
        />
      )}

      {/* Quick Add Personal Tag Form */}
      {showNewTagForm && (
        <form
          onSubmit={handleCreatePersonalTag}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Create Personal Safety Tag
            </h3>
            <button
              type="button"
              onClick={() => setShowNewTagForm(false)}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={newCat}
                onChange={(e) => setNewCat(e.target.value as TagCategory)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              >
                <option value="vehicle">Vehicle (Car / Bike)</option>
                <option value="child">Child / Elder Safety</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Private Dashboard Label
              </label>
              <input
                type="text"
                required
                value={newPrivateLabel}
                onChange={(e) => setNewPrivateLabel(e.target.value)}
                placeholder={newCat === 'child' ? 'Riya — Backpack' : 'Tata Nexon EV'}
                className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            {newCat === 'vehicle' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Public Safe Title
                  </label>
                  <input
                    type="text"
                    value={newPublicTitle}
                    onChange={(e) => setNewPublicTitle(e.target.value)}
                    placeholder="White Compact SUV"
                    className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Plate Number (Private)
                  </label>
                  <input
                    type="text"
                    value={newPlate}
                    onChange={(e) => setNewPlate(e.target.value.toUpperCase())}
                    placeholder="KA 01 AB 9012"
                    className="w-full h-10 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>
              </>
            )}
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-500">
              {newCat === 'child'
                ? 'Child public scan pages strictly hide name, photo, and school.'
                : 'Only the safe vehicle description and optional last 4 digits are shown to finders.'}
            </span>
            <button
              type="submit"
              disabled={creatingTag}
              className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap"
            >
              {creatingTag ? 'Creating…' : 'Create Active Tag'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 1: FAMILY TAGS WORKSPACE */}
      {tab === 'tags' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Tag List */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tag code, vehicle, or label…"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600"
                />
              </div>
              <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg">
                {(['all', 'vehicle', 'child'] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCatFilter(c)}
                    className={`px-2 py-1 text-[11px] font-medium rounded capitalize ${
                      catFilter === c ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>

            {filteredTags.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-medium text-slate-900">No tags match this filter</p>
                <p className="text-xs text-slate-500">
                  Activate a physical QR pack sticker or add a personal tag to get started.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredTags.map((t) => {
                  const priv = privateMap[t.publicToken];
                  const isSelected = selectedTag?.publicToken === t.publicToken;
                  return (
                    <button
                      key={t.publicToken}
                      type="button"
                      onClick={() => setSelectedToken(t.publicToken)}
                      className={`w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 transition-colors ${
                        isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="mt-0.5 text-teal-700 shrink-0">
                          {t.category === 'child' ? (
                            <Baby className="w-4 h-4" />
                          ) : (
                            <Car className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {priv?.privateLabel || t.displayTitle}
                          </div>
                          <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                            <span className="font-mono">{t.tagCode}</span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{t.category}</span>
                            {t.vehiclePlateLast4 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">*{t.vehiclePlateLast4}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <TagStatusText status={t.status} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Selected Tag Inspector */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
            {!selectedTag ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Select a tag on the left to manage its privacy rules, Lost Mode, and QR sticker.
              </div>
            ) : (
              <form onSubmit={handleSaveTag} className="space-y-6">
                {/* Tag Header + Scannable QR Preview */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-700">{selectedTag.tagCode}</span>
                      <span aria-hidden="true">·</span>
                      <TagStatusText status={selectedTag.status} />
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Renews {selectedTag.renewalExpiresAt}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {selectedPrivate?.privateLabel || selectedTag.displayTitle}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onPreviewTagInFinder(selectedTag)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        Test Scan in Mobile Finder
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(scanUrl);
                          onNotify('Copied public zero-login scan URL.');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copy Scan URL
                      </button>
                      {(selectedTag.status === 'grace' || selectedTag.status === 'expired') && (
                        <button
                          type="button"
                          onClick={async () => {
                            await renewTagSubscription(selectedTag);
                            await onRefresh();
                            onNotify(`Renewed ${selectedTag.tagCode} for 12 months.`);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Renew Annual Plan (₹199/yr)
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Real Scannable QR Code */}
                  <div className="p-2.5 bg-white border border-slate-200 rounded-xl shrink-0 self-start text-center space-y-1">
                    <QRCodeSVG value={scanUrl} size={84} level="M" />
                    <div className="font-mono text-[10px] text-slate-500">{selectedTag.publicToken}</div>
                  </div>
                </div>

                {/* Tag Mode Control */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-900">
                    Live Tag Operating Mode
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'active', label: 'Active', desc: 'Normal privacy alerts' },
                        { id: 'lost_mode', label: 'Lost Mode', desc: 'Priority alert + safe note' },
                        { id: 'paused', label: 'Paused', desc: 'Silences scans temporarily' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setEditStatus(m.id)}
                        className={`p-3 rounded-lg border text-left transition-colors ${
                          editStatus === m.id
                            ? m.id === 'lost_mode'
                              ? 'border-red-600 bg-red-50/70'
                              : 'border-teal-700 bg-teal-50/60'
                            : 'border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div
                          className={`text-xs font-semibold ${
                            editStatus === m.id && m.id === 'lost_mode'
                              ? 'text-red-800'
                              : 'text-slate-900'
                          }`}
                        >
                          {m.label}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{m.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Privacy & Profile Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Private Label (Owner Dashboard only)
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={editPrivateLabel}
                      onChange={(e) => setEditPrivateLabel(e.target.value)}
                      className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-700">
                      Private WhatsApp / SMS Number
                    </label>
                    <input
                      type="tel"
                      maxLength={24}
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full h-10 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  {selectedTag.category === 'vehicle' ? (
                    <>
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-700">
                          Safe Public Vehicle Description
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={editDisplayTitle}
                          onChange={(e) => setEditDisplayTitle(e.target.value)}
                          className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-xs font-medium text-slate-700">
                          Registration Plate (Full Plate Kept Private)
                        </label>
                        <input
                          type="text"
                          maxLength={24}
                          value={editFullPlate}
                          onChange={(e) => setEditFullPlate(e.target.value.toUpperCase())}
                          className="w-full h-10 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </>
                  ) : (
                    <div className="sm:col-span-2 p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                      <strong>Zero-PII Child Privacy Lock:</strong> Public scan screens strictly show{' '}
                      <span className="font-mono text-slate-900">“Verified Child Safety Tag”</span>. Name, photo, and school cannot be published.
                    </div>
                  )}
                </div>

                {/* Optional Lost Mode Safe Note (Product Gap #2) */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700">
                    Optional Lost Mode Safe Note (shown to finder ONLY when Lost Mode is turned on)
                  </label>
                  <input
                    type="text"
                    maxLength={180}
                    value={editLostModeNote}
                    onChange={(e) => setEditLostModeNote(e.target.value)}
                    placeholder={
                      selectedTag.category === 'child'
                        ? 'e.g., Allergic to peanuts · Speaks Hindi & English (do not include child name)'
                        : 'e.g., Vehicle reported missing — please alert immediately'
                    }
                    className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                  />
                </div>

                {/* Vehicle Plate Last-4 & Quiet Hours */}
                {selectedTag.category === 'vehicle' && (
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editShowLast4}
                        onChange={(e) => setEditShowLast4(e.target.checked)}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                      />
                      Show last 4 digits of plate to finders for quick visual confirmation
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editQuietEnabled}
                          onChange={(e) => setEditQuietEnabled(e.target.checked)}
                          className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                        />
                        <Clock className="w-3.5 h-3.5 text-slate-500" />
                        Quiet Hours Schedule ({editQuietStart} – {editQuietEnd})
                      </label>
                      {editQuietEnabled && (
                        <div className="flex items-center gap-2">
                          <input
                            type="time"
                            value={editQuietStart}
                            onChange={(e) => setEditQuietStart(e.target.value)}
                            className="px-2 py-1 text-xs font-mono border border-slate-200 rounded"
                          />
                          <span className="text-xs text-slate-400">to</span>
                          <input
                            type="time"
                            value={editQuietEnd}
                            onChange={(e) => setEditQuietEnd(e.target.value)}
                            className="px-2 py-1 text-xs font-mono border border-slate-200 rounded"
                          />
                          <label className="flex items-center gap-1.5 text-xs text-slate-600 ml-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editQuietActiveNow}
                              onChange={(e) => setEditQuietActiveNow(e.target.checked)}
                              className="rounded border-slate-300 text-teal-700"
                            />
                            Simulate active now
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                  <span className="text-xs text-slate-500">
                    Changes sync immediately to live Mobile Finder scan screens.
                  </span>
                  <button
                    type="submit"
                    disabled={savingTag}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {savingTag ? 'Saving…' : 'Save Tag Settings'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ALERT HISTORY & QUICK REPLIES */}
      {tab === 'alerts' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Scan Alerts, Masked Calls & Child SOS Log
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Quick replies appear live on the finder’s mobile browser without exposing your phone number.
              </p>
            </div>
          </div>

          {alerts.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Bell className="w-7 h-7 text-slate-300 mx-auto" />
              <p className="text-sm font-medium text-slate-900">No scan alerts recorded yet</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Open any tag in the Mobile Finder preview and send a Vehicle Message, Masked Call, or Child SOS to see live alerts and quick replies here.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {alerts.map((al) => {
                const isSos = al.channel === 'child_sos';
                const canRespond =
                  al.status !== 'resolved' && al.status !== 'blocked';
                return (
                  <div key={al.sessionId} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-slate-900">{al.tagCode}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{al.channel.replace('_', ' ')}</span>
                          <span aria-hidden="true">·</span>
                          <AlertStatusText status={al.status} />
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{formatShortDateTime(al.createdAt)}</span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900">{al.reason}</div>
                        {al.finderNote && (
                          <p className="text-xs text-slate-600">Finder note: “{al.finderNote}”</p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono">
                          <span className="text-emerald-700 font-semibold">
                            OTP Verified · {al.finderPhoneMasked}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Mapped ID: {al.finderFingerprint}</span>
                          {al.maskedBridgeNumber && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-teal-700 font-semibold">
                                Bridge: {al.maskedBridgeNumber}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Anti-Abuse & Resolution Controls */}
                      <div className="flex items-center gap-2 shrink-0">
                        {canRespond && (
                          <button
                            type="button"
                            onClick={async () => {
                              await resolveAlertSession(al);
                              await onRefresh();
                              onNotify(`Marked ${al.tagCode} alert resolved.`);
                            }}
                            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                          >
                            Mark Resolved
                          </button>
                        )}
                        {al.status !== 'blocked' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await blockFinderAndReportAbuse({
                                session: al,
                                reason: 'Owner flagged unwanted / spam scan',
                                notes: `Blocked device ${al.finderFingerprint} directly from Owner Alert History.`,
                              });
                              await onRefresh();
                              onNotify(
                                `Blocked device ${al.finderFingerprint} on ${al.tagCode} and filed abuse report.`,
                              );
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg whitespace-nowrap"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            Block & Report
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Existing Quick Reply / Guardian Claim Confirmation */}
                    {al.claimedByGuardian && (
                      <div className="px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                        <strong>Claimed by {al.claimedByGuardian}:</strong> Other guardians notified that response is underway.
                      </div>
                    )}
                    {!al.claimedByGuardian && al.ownerQuickReply && (
                      <div className="px-3.5 py-2 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900">
                        <strong>Your reply sent to finder:</strong> “{al.ownerQuickReply}”
                      </div>
                    )}

                    {/* Action Bar: Child SOS Claim OR Vehicle Quick Replies */}
                    {canRespond && isSos && !al.claimedByGuardian && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <span className="text-xs font-medium text-red-800">Claim Child SOS as:</span>
                        {(acceptedGuardians.length > 0
                          ? acceptedGuardians
                          : [{ guardianId: 'self', name: 'Primary Parent', relationship: 'Parent' }]
                        ).map((g) => (
                          <button
                            key={g.guardianId}
                            type="button"
                            onClick={async () => {
                              await claimChildSosSession(al, `${g.name} (${g.relationship})`);
                              await onRefresh();
                              onNotify(`Child SOS claimed by ${g.name}. Finder & other guardians updated.`);
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
                          >
                            I’ve Got This — {g.name}
                          </button>
                        ))}
                      </div>
                    )}

                    {canRespond && !isSos && (
                      <div className="space-y-2 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {QUICK_REPLIES.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              onClick={async () => {
                                await sendOwnerQuickReply(al, preset);
                                await onRefresh();
                                onNotify('Quick reply pushed live to finder screen.');
                              }}
                              className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors"
                            >
                              {preset}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-2 max-w-xl">
                          <input
                            type="text"
                            maxLength={160}
                            value={customReplies[al.sessionId] || ''}
                            onChange={(e) =>
                              setCustomReplies((prev) => ({ ...prev, [al.sessionId]: e.target.value }))
                            }
                            placeholder="Send a custom privacy-safe reply to finder…"
                            className="flex-1 h-9 px-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const txt = (customReplies[al.sessionId] || '').trim();
                              if (!txt) return;
                              await sendOwnerQuickReply(al, txt);
                              setCustomReplies((prev) => ({ ...prev, [al.sessionId]: '' }));
                              await onRefresh();
                              onNotify('Custom reply delivered to finder screen.');
                            }}
                            className="px-3.5 h-9 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg whitespace-nowrap"
                          >
                            Send Reply
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: FAMILY GUARDIANS */}
      {tab === 'guardians' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-semibold text-slate-900">
                  Emergency Guardians ({guardians.length} / 4)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  All verified guardians are alerted simultaneously on Child SOS, bypassing quiet hours.
                </p>
              </div>
            </div>

            {guardians.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No emergency guardians added yet. Add up to 4 trusted family members on the right.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {guardians.map((g) => (
                  <div
                    key={g.guardianId}
                    className="px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900">
                        {g.name}{' '}
                        <span className="text-xs font-normal text-slate-500">· {g.relationship}</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5">
                        <span className="font-mono">{g.maskedPhone}</span>
                        <span aria-hidden="true">·</span>
                        <span>Priority #{g.priority}</span>
                        <span aria-hidden="true">·</span>
                        <GuardianConsentText status={g.consentStatus} />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {g.consentStatus === 'pending' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await setGuardianConsentStatus(g.guardianId, 'accepted');
                            await onRefresh();
                            onNotify(`${g.name} accepted emergency guardian consent.`);
                          }}
                          className="px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap"
                        >
                          Simulate Accept Consent
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await removeFamilyGuardian(g.guardianId);
                          await onRefresh();
                          onNotify(`Removed ${g.name} from emergency guardians.`);
                        }}
                        aria-label={`Remove guardian ${g.name}`}
                        className="p-2 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={handleAddGuardian}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700" />
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Invite Emergency Guardian
              </h3>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Secondary guardians receive a consent link before receiving alerts, preventing unsolicited additions.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  placeholder="e.g., Vikram Nair"
                  className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Relationship</label>
                <select
                  value={gRel}
                  onChange={(e) => setGRel(e.target.value)}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                >
                  <option>Mother</option>
                  <option>Father</option>
                  <option>Spouse</option>
                  <option>Grandparent</option>
                  <option>Sibling / Caregiver</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mobile Number (Stored Masked)
                </label>
                <input
                  type="tel"
                  required
                  value={gPhone}
                  onChange={(e) => setGPhone(e.target.value)}
                  placeholder="+91 98450 00000"
                  className="w-full h-10 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={addingGuardian || guardians.length >= 4}
              className="w-full h-10 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
            >
              {guardians.length >= 4
                ? 'Maximum 4 Guardians Reached'
                : addingGuardian
                  ? 'Sending Invite…'
                  : 'Send Guardian Consent Invite'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: BLOCKED FINDER DEVICES */}
      {tab === 'blocked' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Active Anti-Abuse Block Rules
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Blocked finder device fingerprints are rejected at the Firestore security rules layer before any alert is created.
            </p>
          </div>
          {blockRules.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No devices blocked. You can block any unwanted finder directly from Alert History.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {blockRules.map((b) => (
                <div
                  key={b.blockKey}
                  className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-mono font-semibold text-slate-900">
                      {b.finderFingerprint}{' '}
                      <span className="font-sans font-normal text-slate-500">
                        · {b.scope === 'global' ? 'Platform Global Block' : `Tag ${b.publicToken}`}
                      </span>
                    </div>
                    <div className="text-slate-600 mt-0.5">{b.reason}</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeBlockRule(b.blockKey);
                      await onRefresh();
                      onNotify(`Unblocked device ${b.finderFingerprint}.`);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg"
                  >
                    Remove Block
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
