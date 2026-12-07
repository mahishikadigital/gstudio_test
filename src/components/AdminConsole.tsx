import { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  QrCode,
  Download,
  Building2,
  ShieldAlert,
  Search,
  Smartphone,
  Ban,
  CheckCircle2,
  Copy,
  Layers,
  Receipt,
  UserCog,
  UserPlus,
  Trash2,
  ShieldCheck,
} from 'lucide-react';
import type {
  AbuseReport,
  BlockRule,
  Organisation,
  OrgType,
  PlanTier,
  PrivateTag,
  PublicTag,
  RoleAssignment,
  TagBatch,
  TagCategory,
  TagOrder,
  UserProfile,
} from '../types/qrscan';
import {
  ADMIN_EMAIL,
  adminUpdateTagStatus,
  assignUserRoleByAdmin,
  createPartnerOrganisation,
  deleteRoleAssignmentByAdmin,
  downloadCsvFile,
  generateNonSequentialTagBatch,
  type GeneratedTagExportRow,
  isSuperAdminEmail,
  moderateAbuseReport,
  removeBlockRule,
  TAG_PACK_CATALOG,
} from '../lib/qrscanService';
import { AbuseStatusText, formatShortDateTime, TagStatusText } from './StatusText';

export type AdminSection =
  | 'users'
  | 'batches'
  | 'organisations'
  | 'abuse-queue'
  | 'tag-lookup'
  | 'orders';

interface Props {
  section: AdminSection;
  adminUid: string;
  isAdmin: boolean;
  users: UserProfile[];
  roleAssignments: RoleAssignment[];
  organisations: Organisation[];
  batches: TagBatch[];
  allPublicTags: PublicTag[];
  allPrivateMap: Record<string, PrivateTag>;
  abuseReports: AbuseReport[];
  blockRules: BlockRule[];
  orders: TagOrder[];
  onRefresh: () => Promise<void>;
  onPreviewTagInFinder: (tag: PublicTag) => void;
  onNotify: (msg: string) => void;
}

export function AdminConsole({
  section,
  adminUid,
  isAdmin,
  users,
  roleAssignments,
  organisations,
  batches,
  allPublicTags,
  allPrivateMap,
  abuseReports,
  blockRules,
  orders,
  onRefresh,
  onPreviewTagInFinder,
  onNotify,
}: Props) {
  // Batch generator state
  const [batchCategory, setBatchCategory] = useState<TagCategory>('vehicle');
  const [batchQty, setBatchQty] = useState(4);
  const [batchOrgId, setBatchOrgId] = useState(organisations[0]?.orgId || '');
  const [aliasPrefix, setAliasPrefix] = useState('Tower C · Flat 10');
  const [generating, setGenerating] = useState(false);
  const [latestGenerated, setLatestGenerated] = useState<{
    batchCode: string;
    rows: GeneratedTagExportRow[];
  } | null>(null);

  // Org creation state
  const [orgName, setOrgName] = useState('');
  const [orgType, setOrgType] = useState<OrgType>('rwa');
  const [orgCity, setOrgCity] = useState('Bengaluru');
  const [orgContact, setOrgContact] = useState('');
  const [orgAdminEmail, setOrgAdminEmail] = useState('');
  const [orgPlan, setOrgPlan] = useState<PlanTier>('society_annual');
  const [creatingOrg, setCreatingOrg] = useState(false);

  // User & Role assignment state
  const [assignEmail, setAssignEmail] = useState('');
  const [assignRole, setAssignRole] = useState<'owner' | 'org_admin'>('org_admin');
  const [assignOrgId, setAssignOrgId] = useState(organisations[0]?.orgId || 'org_nps_indiranagar');
  const [assignNote, setAssignNote] = useState('');
  const [assigningRole, setAssigningRole] = useState(false);
  const [assignError, setAssignError] = useState('');
  const [updatingEmail, setUpdatingEmail] = useState('');

  // Support Lookup state
  const [lookupQuery, setLookupQuery] = useState('');

  const openAbuseCount = abuseReports.filter(
    (r) => r.status === 'open' || r.status === 'investigating',
  ).length;

  const totalRevenueInr = useMemo(
    () => orders.filter((o) => o.status === 'paid').reduce((sum, o) => sum + o.amountInr, 0),
    [orders],
  );
  const totalPaidTagsSold = useMemo(
    () => orders.filter((o) => o.status === 'paid').reduce((sum, o) => sum + o.quantity, 0),
    [orders],
  );

  const lookupTags = useMemo(() => {
    const q = lookupQuery.trim().toLowerCase();
    if (!q) return allPublicTags.slice(0, 40);
    return allPublicTags.filter(
      (t) =>
        t.tagCode.toLowerCase().includes(q) ||
        t.publicToken.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q) ||
        t.batchId.toLowerCase().includes(q),
    );
  }, [allPublicTags, lookupQuery]);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
        <h3 className="font-display text-base font-semibold text-slate-900">
          Super Admin Access Required
        </h3>
        <p className="text-xs text-slate-500 max-w-md mx-auto">
          QR batch manufacturing, partner onboarding, order audits, and global abuse moderation are restricted to verified platform administrators.
        </p>
      </div>
    );
  }

  const handleGenerateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const selectedOrg = organisations.find((o) => o.orgId === batchOrgId);
      const res = await generateNonSequentialTagBatch({
        createdByUid: adminUid,
        category: batchCategory,
        quantity: batchQty,
        orgId: selectedOrg?.orgId || '',
        orgName: selectedOrg?.name || 'Direct Retail D2C',
        aliasPrefix,
      });
      setLatestGenerated(res);
      await onRefresh();
      onNotify(`Generated ${res.rows.length} non-sequential tags in batch ${res.batchCode}.`);
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim() || !orgContact.trim()) return;
    setCreatingOrg(true);
    try {
      await createPartnerOrganisation({
        name: orgName,
        orgType,
        city: orgCity,
        contactName: orgContact,
        adminUid,
        adminEmail: orgAdminEmail.trim().toLowerCase(),
        planTier: orgPlan,
      });
      setOrgName('');
      setOrgContact('');
      setOrgAdminEmail('');
      await onRefresh();
      onNotify(`Onboarded B2B partner ${orgName}.`);
    } finally {
      setCreatingOrg(false);
    }
  };

  const handleAssignUserRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssignError('');
    const cleanEmail = assignEmail.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setAssignError('Enter a valid Google email address.');
      return;
    }
    if (assignRole === 'org_admin' && !assignOrgId) {
      setAssignError('Select a B2B Society or School for B2B Admin access.');
      return;
    }
    setAssigningRole(true);
    try {
      const matchedUser = users.find((u) => u.email.toLowerCase() === cleanEmail);
      await assignUserRoleByAdmin({
        adminUid,
        targetEmail: cleanEmail,
        targetUid: matchedUser?.uid,
        accountRole: assignRole,
        orgId: assignRole === 'org_admin' ? assignOrgId : '',
        previousOrgId: matchedUser?.orgId || '',
        note: assignNote.trim(),
      });
      setAssignEmail('');
      setAssignNote('');
      await onRefresh();
      onNotify(
        `Assigned ${cleanEmail} as ${
          assignRole === 'org_admin' ? 'B2B Partner Admin' : 'Single Owner'
        }.`,
      );
    } catch (err) {
      setAssignError(err instanceof Error ? err.message : 'Unable to save role assignment.');
    } finally {
      setAssigningRole(false);
    }
  };

  const handleQuickRoleUpdate = async (
    email: string,
    targetUid: string | undefined,
    nextRole: 'owner' | 'org_admin',
    nextOrgId: string,
    previousOrgId?: string,
  ) => {
    setUpdatingEmail(email);
    try {
      await assignUserRoleByAdmin({
        adminUid,
        targetEmail: email,
        targetUid,
        accountRole: nextRole,
        orgId: nextRole === 'org_admin' ? nextOrgId : '',
        previousOrgId,
      });
      await onRefresh();
      onNotify(
        `Updated ${email} to ${nextRole === 'org_admin' ? 'B2B Partner Admin' : 'Single Owner'}.`,
      );
    } finally {
      setUpdatingEmail('');
    }
  };

  const handleExportGeneratedCsv = () => {
    if (!latestGenerated) return;
    downloadCsvFile(
      `${latestGenerated.batchCode}_print_sheet.csv`,
      ['Tag Code', 'Public Token', 'Scan URL', '6-Digit Scratch PIN', 'Category', 'Unit Alias'],
      latestGenerated.rows.map((r) => [
        r.tagCode,
        r.publicToken,
        `${window.location.origin}/t/${r.publicToken}`,
        r.activationPin,
        r.category,
        r.unitAlias,
      ]),
    );
  };

  // =========================================================================
  // ROUTE: /admin/users — SUPER ADMIN USER & ROLE MANAGEMENT
  // =========================================================================
  if (section === 'users') {
    const orgMap = new Map(organisations.map((o) => [o.orgId, o]));
    const assignmentByEmail = new Map(roleAssignments.map((r) => [r.email.toLowerCase(), r]));
    const userByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));
    const allEmails = Array.from(
      new Set([
        ADMIN_EMAIL,
        ...users.map((u) => u.email.toLowerCase()),
        ...roleAssignments.map((r) => r.email.toLowerCase()),
      ]),
    );

    const b2bCount = allEmails.filter((em) => {
      if (isSuperAdminEmail(em)) return false;
      const role = assignmentByEmail.get(em)?.accountRole || userByEmail.get(em)?.accountRole;
      return role === 'org_admin';
    }).length;
    const ownerCount = allEmails.filter((em) => {
      if (isSuperAdminEmail(em)) return false;
      const role = assignmentByEmail.get(em)?.accountRole || userByEmail.get(em)?.accountRole || 'owner';
      return role === 'owner';
    }).length;

    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950">
            User & Role Access Control
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            Assign any email to Single Owner access or isolated B2B Society / School access. Only{' '}
            <span className="font-mono font-semibold text-slate-900">{ADMIN_EMAIL}</span> holds Super Admin control.
          </p>
        </div>

        {/* Role Governance Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-600">Super Admin (Locked)</div>
            <div className="mt-1 font-mono text-sm font-bold text-teal-800 truncate">
              {ADMIN_EMAIL}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-600">B2B Society / School Admins</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-950 tabular-nums">
              {b2bCount}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs font-medium text-slate-600">Single Owner Accounts</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-950 tabular-nums">
              {ownerCount}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Assign / Pre-Assign Email Form */}
          <form
            onSubmit={handleAssignUserRole}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-teal-700" />
              <h3 className="font-display text-sm sm:text-base font-bold text-slate-950">
                Assign User or B2B Partner Access
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Works for existing users and pre-authorizes new emails before their first Google sign-in.
            </p>

            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  User Google Email
                </label>
                <input
                  type="email"
                  required
                  value={assignEmail}
                  onChange={(e) => setAssignEmail(e.target.value)}
                  placeholder="e.g., pintu.collegedunia@gmail.com"
                  className="w-full h-11 px-3.5 text-sm text-slate-950 placeholder:text-slate-500 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Dashboard Access Level
                </label>
                <select
                  value={assignRole}
                  onChange={(e) => setAssignRole(e.target.value as 'owner' | 'org_admin')}
                  className="w-full h-11 px-3 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                >
                  <option value="owner">Single Owner (Owner Dashboard Only)</option>
                  <option value="org_admin">B2B Admin (Society / School Section Only)</option>
                </select>
              </div>

              {assignRole === 'org_admin' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">
                    Assigned Society / School
                  </label>
                  <select
                    value={assignOrgId}
                    onChange={(e) => setAssignOrgId(e.target.value)}
                    className="w-full h-11 px-3 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                  >
                    {organisations.map((o) => (
                      <option key={o.orgId} value={o.orgId}>
                        {o.name} ({o.orgType.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Admin Note (optional)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={assignNote}
                  onChange={(e) => setAssignNote(e.target.value)}
                  placeholder="e.g., B2B School Coordinator"
                  className="w-full h-11 px-3.5 text-sm text-slate-950 placeholder:text-slate-500 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            </div>

            {assignError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                {assignError}
              </div>
            )}

            <button
              type="submit"
              disabled={assigningRole}
              className="w-full min-h-[44px] text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
            >
              {assigningRole ? 'Saving Role Assignment…' : 'Save Role Access'}
            </button>
          </form>

          {/* Directory of Users & Role Rules */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <UserCog className="w-4 h-4 text-teal-700" />
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-950">
                  Assigned Accounts & Access Directory ({allEmails.length})
                </h3>
              </div>
            </div>

            <div className="divide-y divide-slate-200">
              {allEmails.map((em) => {
                const isRootSuperAdmin = isSuperAdminEmail(em);
                const prof = userByEmail.get(em);
                const rule = assignmentByEmail.get(em);
                const currentRole = isRootSuperAdmin
                  ? 'super_admin'
                  : rule?.accountRole || prof?.accountRole || 'owner';
                const currentOrgId = isRootSuperAdmin
                  ? ''
                  : rule?.orgId || prof?.orgId || '';
                const assignedOrg = currentOrgId ? orgMap.get(currentOrgId) : undefined;
                const busy = updatingEmail === em;

                return (
                  <div
                    key={em}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-950 truncate">
                          {prof?.displayName || em.split('@')[0]}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            isRootSuperAdmin
                              ? 'text-teal-800'
                              : currentRole === 'org_admin'
                                ? 'text-indigo-800'
                                : 'text-slate-700'
                          }`}
                        >
                          {isRootSuperAdmin
                            ? 'Super Admin'
                            : currentRole === 'org_admin'
                              ? 'B2B Partner Admin'
                              : 'Single Owner'}
                        </span>
                      </div>
                      <div className="font-mono text-xs text-slate-700 break-all">{em}</div>
                      <div className="text-xs text-slate-600">
                        {isRootSuperAdmin
                          ? 'Full platform governance · Locked'
                          : currentRole === 'org_admin'
                            ? `B2B Access Only → ${assignedOrg?.name || currentOrgId || 'Select Organisation'}`
                            : 'Owner Dashboard Only (Family Tags, Alerts, Guardians)'}
                        {!prof && !isRootSuperAdmin ? ' · Pre-authorized (awaiting first login)' : ''}
                      </div>
                    </div>

                    {isRootSuperAdmin ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 shrink-0">
                        <ShieldCheck className="w-4 h-4" />
                        Locked Super Admin
                      </span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Change role for ${em}`}
                          disabled={busy}
                          value={currentRole === 'org_admin' ? `org:${currentOrgId}` : 'owner'}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'owner') {
                              handleQuickRoleUpdate(em, prof?.uid, 'owner', '', currentOrgId);
                            } else if (val.startsWith('org:')) {
                              handleQuickRoleUpdate(
                                em,
                                prof?.uid,
                                'org_admin',
                                val.slice(4),
                                currentOrgId,
                              );
                            }
                          }}
                          className="min-h-[42px] px-3 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                        >
                          <option value="owner">Single Owner Only</option>
                          {organisations.map((o) => (
                            <option key={o.orgId} value={`org:${o.orgId}`}>
                              B2B: {o.name}
                            </option>
                          ))}
                        </select>

                        {rule && !prof && (
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteRoleAssignmentByAdmin(rule.emailKey);
                              await onRefresh();
                              onNotify(`Removed pre-assigned rule for ${em}.`);
                            }}
                            aria-label={`Remove pre-assignment for ${em}`}
                            className="min-h-[42px] min-w-[42px] flex items-center justify-center text-slate-600 hover:text-red-700 hover:bg-red-50 border border-slate-200 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ROUTE: /admin/batches
  // =========================================================================
  if (section === 'batches') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">QR Batch Generator</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Manufacture non-sequential cryptographic QR tokens with 6-digit scratch activation PINs for retail or B2B rollouts.
          </p>
        </div>

        {/* Platform Operations KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Issued QR Tags</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {allPublicTags.length}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Manufacturing Batches</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {batches.length}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">B2B Organisations</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {organisations.length}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Open Abuse Reports</div>
            <div
              className={`mt-1 font-display text-2xl font-bold tabular-nums ${
                openAbuseCount > 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {openAbuseCount}
            </div>
          </div>
        </div>

        <form
          onSubmit={handleGenerateBatch}
          className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4"
        >
          <h3 className="font-display text-sm font-semibold text-slate-900 flex items-center gap-2">
            <QrCode className="w-4 h-4 text-teal-700" />
            Generate Non-Sequential Cryptographic QR Batch
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tag Category</label>
              <select
                value={batchCategory}
                onChange={(e) => setBatchCategory(e.target.value as TagCategory)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              >
                <option value="vehicle">Vehicle Sticker Pack</option>
                <option value="child">Child Bag / ID Tag Pack</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Quantity (1–25 per run)
              </label>
              <input
                type="number"
                min={1}
                max={25}
                value={batchQty}
                onChange={(e) => setBatchQty(Number(e.target.value))}
                className="w-full h-10 px-3 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Assign to Organisation
              </label>
              <select
                value={batchOrgId}
                onChange={(e) => setBatchOrgId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-600"
              >
                <option value="">Direct Retail (D2C)</option>
                {organisations.map((o) => (
                  <option key={o.orgId} value={o.orgId}>
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Org Unit Alias Prefix
              </label>
              <input
                type="text"
                maxLength={40}
                value={aliasPrefix}
                onChange={(e) => setAliasPrefix(e.target.value)}
                placeholder="Tower C · Flat 10"
                disabled={!batchOrgId}
                className="w-full h-10 px-3 text-sm border border-slate-200 rounded-lg disabled:bg-slate-50 focus:outline-none focus:border-teal-600"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors"
            >
              <Layers className="w-3.5 h-3.5" />
              {generating ? 'Generating Batch…' : 'Generate Print Batch'}
            </button>
          </div>
        </form>

        {latestGenerated && (
          <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
              <div>
                <h4 className="font-display text-sm font-semibold text-slate-900">
                  Printable Sticker Sheet · <span className="font-mono">{latestGenerated.batchCode}</span>
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Copy any token + 6-digit scratch PIN below to test the 2-minute activation flow immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportGeneratedCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Download Print-Ready CSV
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {latestGenerated.rows.map((r) => (
                <div
                  key={r.publicToken}
                  className="p-4 border border-slate-200 rounded-xl flex flex-col items-center text-center space-y-2 bg-slate-50/50"
                >
                  <QRCodeSVG
                    value={`${window.location.origin}/t/${r.publicToken}`}
                    size={92}
                    level="M"
                  />
                  <div className="font-mono text-xs font-bold text-slate-900">{r.tagCode}</div>
                  <div className="font-mono text-[11px] text-slate-500">{r.publicToken}</div>
                  <div className="text-[11px] font-mono text-teal-800 bg-teal-50 border border-teal-200 px-2 py-0.5 rounded">
                    Scratch PIN: {r.activationPin}
                  </div>
                  {r.unitAlias && <div className="text-[11px] text-slate-500">{r.unitAlias}</div>}
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 text-xs font-semibold text-slate-900">
            Manufactured Batches ({batches.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-5">Batch Code</th>
                  <th className="py-2.5 px-4">Category</th>
                  <th className="py-2.5 px-4">Destination Partner</th>
                  <th className="py-2.5 px-4 text-right">Qty</th>
                  <th className="py-2.5 px-5 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {batches.map((b) => (
                  <tr key={b.batchId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5 font-mono font-semibold text-slate-900">{b.batchCode}</td>
                    <td className="py-3 px-4 capitalize text-slate-600">{b.category}</td>
                    <td className="py-3 px-4 text-slate-800">{b.orgName}</td>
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
        </div>
      </div>
    );
  }

  // =========================================================================
  // ROUTE: /admin/organisations
  // =========================================================================
  if (section === 'organisations') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">B2B Partners</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Onboard housing societies (RWAs), schools, and vehicle dealers with isolated anonymized rollout dashboards.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 text-sm font-display font-semibold text-slate-900">
              Partner Societies, Schools & Dealers ({organisations.length})
            </div>
            <div className="divide-y divide-slate-100">
              {organisations.map((o) => (
                <div
                  key={o.orgId}
                  className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-950">{o.name}</div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mt-0.5">
                      <span className="uppercase font-mono text-[11px] font-semibold">{o.orgType}</span>
                      <span aria-hidden="true">·</span>
                      <span>{o.city}</span>
                      <span aria-hidden="true">·</span>
                      <span>{o.contactName}</span>
                    </div>
                    {o.adminEmail && (
                      <div className="text-xs text-teal-800 font-mono mt-1">
                        B2B Login: {o.adminEmail}
                      </div>
                    )}
                  </div>
                  <span className="font-mono text-xs text-slate-700 whitespace-nowrap">
                    {o.planTier.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleCreateOrg}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-700" />
              <h3 className="font-display text-sm font-semibold text-slate-950">
                Onboard B2B Partner Organisation
              </h3>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Organisation Name
                </label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="e.g., Sobha Dream Acres RWA"
                  className="w-full h-11 px-3 text-sm text-slate-950 placeholder:text-slate-500 border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">Partner Type</label>
                  <select
                    value={orgType}
                    onChange={(e) => setOrgType(e.target.value as OrgType)}
                    className="w-full h-11 px-3 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="rwa">Housing Society (RWA)</option>
                    <option value="school">School / Campus</option>
                    <option value="dealer">Vehicle Dealer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-800 mb-1">City</label>
                  <input
                    type="text"
                    required
                    value={orgCity}
                    onChange={(e) => setOrgCity(e.target.value)}
                    className="w-full h-11 px-3 text-sm text-slate-950 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Coordinator Name & Role
                </label>
                <input
                  type="text"
                  required
                  value={orgContact}
                  onChange={(e) => setOrgContact(e.target.value)}
                  placeholder="e.g., Suresh Kulkarni (Estate Manager)"
                  className="w-full h-11 px-3 text-sm text-slate-950 placeholder:text-slate-500 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">
                  Assigned B2B Admin Google Email (optional)
                </label>
                <input
                  type="email"
                  value={orgAdminEmail}
                  onChange={(e) => setOrgAdminEmail(e.target.value)}
                  placeholder="e.g., coordinator@school.edu"
                  className="w-full h-11 px-3 text-sm text-slate-950 placeholder:text-slate-500 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-800 mb-1">Contract Tier</label>
                <select
                  value={orgPlan}
                  onChange={(e) => setOrgPlan(e.target.value as PlanTier)}
                  className="w-full h-11 px-3 text-sm text-slate-950 bg-white border border-slate-300 rounded-lg"
                >
                  <option value="pilot">Pilot Rollout</option>
                  <option value="society_annual">Society Annual Contract</option>
                  <option value="school_campus">School Campus Safety Plan</option>
                  <option value="dealer_pack">Dealer Delivery Pack</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={creatingOrg}
              className="w-full min-h-[44px] text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg"
            >
              {creatingOrg ? 'Onboarding…' : 'Create Partner Organisation'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ROUTE: /admin/abuse-queue
  // =========================================================================
  if (section === 'abuse-queue') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Abuse Moderation Queue</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Review owner-flagged spam or harassment reports and apply platform-wide finder blocks.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Abuse & Harassment Reports ({abuseReports.length})
            </h3>
          </div>
          {abuseReports.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">No open abuse reports.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {abuseReports.map((rep) => (
                <div
                  key={rep.reportId}
                  className="p-5 flex flex-wrap items-start justify-between gap-4"
                >
                  <div className="space-y-1 max-w-xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">{rep.tagCode}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{rep.finderFingerprint}</span>
                      <span aria-hidden="true">·</span>
                      <AbuseStatusText status={rep.status} />
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatShortDateTime(rep.createdAt)}</span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900">{rep.reason}</div>
                    {rep.notes && <p className="text-xs text-slate-600">{rep.notes}</p>}
                    {rep.adminAction && (
                      <p className="text-xs text-teal-800 font-medium">
                        Moderation outcome: {rep.adminAction}
                      </p>
                    )}
                  </div>

                  {rep.status !== 'resolved' && rep.status !== 'dismissed' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await moderateAbuseReport({
                            report: rep,
                            status: 'resolved',
                            adminAction: 'Device globally blocked across all QR Scan tags',
                            applyGlobalBlock: true,
                            adminUid,
                          });
                          await onRefresh();
                          onNotify(`Globally blocked ${rep.finderFingerprint} and resolved report.`);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg whitespace-nowrap"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Global Block & Resolve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await moderateAbuseReport({
                            report: rep,
                            status: 'dismissed',
                            adminAction: 'Reviewed — no platform-wide abuse detected',
                            applyGlobalBlock: false,
                            adminUid,
                          });
                          await onRefresh();
                          onNotify('Dismissed abuse report.');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 text-xs font-semibold text-slate-900">
            Active Block Rules ({blockRules.length})
          </div>
          {blockRules.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">No active block rules.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {blockRules.map((b) => (
                <div
                  key={b.blockKey}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <span className="font-mono font-semibold text-slate-900">{b.finderFingerprint}</span>
                    <span className="mx-2 text-slate-300">·</span>
                    <span className="uppercase text-[11px] font-semibold text-red-700">{b.scope}</span>
                    <span className="mx-2 text-slate-300">·</span>
                    <span className="text-slate-600">{b.reason}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await removeBlockRule(b.blockKey);
                      await onRefresh();
                      onNotify(`Removed block rule ${b.blockKey}.`);
                    }}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                  >
                    Lift Block
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // ROUTE: /admin/orders
  // =========================================================================
  if (section === 'orders') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Orders & Payments</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Audited payment receipts for direct public and owner-purchased QR safety tag packs.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Paid Orders</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {orders.length}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Paid Tags Issued</div>
            <div className="mt-1 font-display text-2xl font-bold text-slate-900 tabular-nums">
              {totalPaidTagsSold}
            </div>
          </div>
          <div className="p-4 sm:p-5">
            <div className="text-xs text-slate-500">Gross Tag Revenue</div>
            <div className="mt-1 font-display text-2xl font-bold text-emerald-700 tabular-nums">
              ₹{totalRevenueInr.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2 text-sm font-display font-semibold text-slate-900">
            <Receipt className="w-4 h-4 text-teal-700" />
            All Paid Tag Orders ({orders.length})
          </div>
          {orders.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No paid tag orders recorded yet. Complete a purchase from the public storefront or Owner → Buy New Tag.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                    <th className="py-2.5 px-5">Order / Payment Ref</th>
                    <th className="py-2.5 px-4">Buyer & City</th>
                    <th className="py-2.5 px-4">Pack</th>
                    <th className="py-2.5 px-4">Issued Tokens</th>
                    <th className="py-2.5 px-4 text-right">Paid</th>
                    <th className="py-2.5 px-5 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {orders.map((ord) => (
                    <tr key={ord.orderId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-5">
                        <div className="font-mono font-semibold text-slate-900">{ord.orderId}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {ord.paymentRef} · {ord.paymentMethod.toUpperCase()}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{ord.buyerName}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {ord.buyerPhoneMasked} · {ord.deliveryCity}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {TAG_PACK_CATALOG[ord.packType]?.name || ord.packType} (×{ord.quantity})
                      </td>
                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                        {ord.issuedTokens.join(', ')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        ₹{ord.amountInr}
                      </td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-slate-500">
                        {formatShortDateTime(ord.createdAt)}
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
  // ROUTE: /admin/tag-lookup
  // =========================================================================
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-lg font-bold text-slate-900">Support Tag Lookup</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Search any QR tag across retail and partner batches, inspect scratch PINs, preview scan views, or revoke lost stickers.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Search any Tag Code, Public Token, Batch, or Status…"
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-teal-600"
            />
          </div>
          <span className="text-xs text-slate-500">
            Unactivated scratch PINs shown for activation QA
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                <th className="py-2.5 px-5">Tag Code / Token</th>
                <th className="py-2.5 px-4">Type</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Scratch PIN</th>
                <th className="py-2.5 px-5 text-right">Support Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {lookupTags.map((t) => {
                const priv = allPrivateMap[t.publicToken];
                return (
                  <tr key={t.publicToken} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5">
                      <div className="font-mono font-semibold text-slate-900">{t.tagCode}</div>
                      <div className="font-mono text-[11px] text-slate-500">{t.publicToken}</div>
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-600">{t.category}</td>
                    <td className="py-3 px-4">
                      <TagStatusText status={t.status} />
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-700">
                      {priv?.activationPin ? (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(priv.activationPin);
                            onNotify(`Copied scratch PIN ${priv.activationPin} for ${t.tagCode}.`);
                          }}
                          className="inline-flex items-center gap-1 hover:text-teal-700"
                        >
                          {priv.activationPin}
                          <Copy className="w-3 h-3 text-slate-400" />
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onPreviewTagInFinder(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded"
                        >
                          <Smartphone className="w-3 h-3" />
                          Scan View
                        </button>
                        {t.status !== 'revoked' ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminUpdateTagStatus(t, 'revoked');
                              await onRefresh();
                              onNotify(`Revoked tag ${t.tagCode}.`);
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded"
                          >
                            Revoke
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminUpdateTagStatus(t, t.ownerId ? 'active' : 'unactivated');
                              await onRefresh();
                              onNotify(`Restored tag ${t.tagCode}.`);
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium text-emerald-700 bg-white border border-emerald-200 hover:bg-emerald-50 rounded"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
