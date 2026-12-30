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
import {
  isSuperAdminEmail,
  resolveOrgAdminEmails,
  resolveUserManagedOrgIds,
} from './qrscanService';

export type SearchRecordKind =
  | 'tag'
  | 'user'
  | 'org'
  | 'order'
  | 'guardian'
  | 'alert'
  | 'report'
  | 'batch';

export type SearchFilterTab =
  | 'all'
  | 'tag'
  | 'user'
  | 'org'
  | 'order'
  | 'guardian'
  | 'alert'
  | 'batch';

export interface SearchableField {
  label: string;
  raw: string;
  compact: string;
  lower: string;
  weight: number;
  isIdentifier?: boolean;
  isLinked?: boolean;
}

export interface SearchUserRecord {
  email: string;
  emailKey: string;
  displayName: string;
  phone: string;
  profile?: UserProfile;
  assignment?: RoleAssignment;
  managedOrgIds: string[];
  personaTags: string[];
  isSuperAdmin: boolean;
  ownerUid: string;
  tagCount: number;
  guardianCount: number;
}

export interface SearchIndexItem {
  key: string; // e.g. 'tag:<token>', 'user:<email>'
  kind: SearchRecordKind;
  title: string;
  subtitle: string;
  meta: string;
  badge?: string;
  fields: SearchableField[];
  tag?: PublicTag;
  privateTag?: PrivateTag;
  userRecord?: SearchUserRecord;
  org?: Organisation;
  order?: TagOrder;
  guardian?: Guardian;
  alert?: AlertSession;
  report?: AbuseReport;
  batch?: TagBatch;
}

export interface SearchMatch {
  item: SearchIndexItem;
  score: number;
  matchedField: string;
  matchKind: 'Exact' | 'Prefix' | 'Match' | 'Linked';
}

export interface LocalSearchDataset {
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
}

export interface LocalSearchIndex {
  items: SearchIndexItem[];
  byKey: Map<string, SearchIndexItem>;
  usersByUid: Map<string, SearchUserRecord>;
  usersByEmail: Map<string, SearchUserRecord>;
  orgsById: Map<string, Organisation>;
  tagsByToken: Map<string, PublicTag>;
  privateByToken: Map<string, PrivateTag>;
  batchesById: Map<string, TagBatch>;
  tagsByOwnerUid: Map<string, PublicTag[]>;
  guardiansByOwnerUid: Map<string, Guardian[]>;
  guardiansByToken: Map<string, Guardian[]>;
  ordersByBuyerUid: Map<string, TagOrder[]>;
  ordersByToken: Map<string, TagOrder[]>;
  alertsByToken: Map<string, AlertSession[]>;
  alertsByOwnerUid: Map<string, AlertSession[]>;
  reportsByToken: Map<string, AbuseReport[]>;
  batchesByOrgId: Map<string, TagBatch[]>;
  tagsByOrgId: Map<string, PublicTag[]>;
  counts: Record<SearchFilterTab, number>;
}

const RECENT_STORAGE_KEY = 'qrscan_admin_local_search_recent_v1';
const MAX_RECENT = 8;

export function normalizeCompact(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function makeField(
  label: string,
  value: string | undefined | null,
  weight: number,
  options?: { isIdentifier?: boolean; isLinked?: boolean },
): SearchableField | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  return {
    label,
    raw: trimmed,
    compact: normalizeCompact(trimmed),
    lower: trimmed.toLowerCase(),
    weight,
    isIdentifier: options?.isIdentifier,
    isLinked: options?.isLinked,
  };
}

function pushFields(target: SearchableField[], ...entries: Array<SearchableField | null>): void {
  for (const e of entries) {
    if (e && e.compact.length > 0) target.push(e);
  }
}

export function formatOrgTypeLabel(orgType: Organisation['orgType']): string {
  if (orgType === 'rwa') return 'Society';
  if (orgType === 'school') return 'School';
  return 'Dealer';
}

export function formatPackLabel(packType: TagOrder['packType']): string {
  if (packType === 'family_combo') return 'Family Combo';
  if (packType === 'child_single') return 'Child Safety Tag';
  return 'Vehicle Tag';
}

export function buildLocalSearchIndex(data: LocalSearchDataset): LocalSearchIndex {
  const byKey = new Map<string, SearchIndexItem>();
  const items: SearchIndexItem[] = [];

  const orgsById = new Map<string, Organisation>();
  for (const org of data.organisations) {
    orgsById.set(org.orgId, org);
  }

  const tagsByToken = new Map<string, PublicTag>();
  const tagsByOwnerUid = new Map<string, PublicTag[]>();
  const tagsByOrgId = new Map<string, PublicTag[]>();
  for (const tag of data.allPublicTags) {
    tagsByToken.set(tag.publicToken, tag);
    if (tag.ownerId) {
      const list = tagsByOwnerUid.get(tag.ownerId) || [];
      list.push(tag);
      tagsByOwnerUid.set(tag.ownerId, list);
    }
    if (tag.orgId) {
      const list = tagsByOrgId.get(tag.orgId) || [];
      list.push(tag);
      tagsByOrgId.set(tag.orgId, list);
    }
  }

  const privateByToken = new Map<string, PrivateTag>();
  for (const [tok, pTag] of Object.entries(data.allPrivateMap)) {
    privateByToken.set(tok, pTag);
  }

  const batchesById = new Map<string, TagBatch>();
  const batchesByOrgId = new Map<string, TagBatch[]>();
  for (const batch of data.batches) {
    batchesById.set(batch.batchId, batch);
    if (batch.orgId) {
      const list = batchesByOrgId.get(batch.orgId) || [];
      list.push(batch);
      batchesByOrgId.set(batch.orgId, list);
    }
  }

  const guardiansByOwnerUid = new Map<string, Guardian[]>();
  const guardiansByToken = new Map<string, Guardian[]>();
  for (const g of data.allGuardians) {
    if (g.ownerId) {
      const list = guardiansByOwnerUid.get(g.ownerId) || [];
      list.push(g);
      guardiansByOwnerUid.set(g.ownerId, list);
    }
    if (g.tagToken) {
      const list = guardiansByToken.get(g.tagToken) || [];
      list.push(g);
      guardiansByToken.set(g.tagToken, list);
    }
  }

  const ordersByBuyerUid = new Map<string, TagOrder[]>();
  const ordersByToken = new Map<string, TagOrder[]>();
  for (const order of data.orders) {
    if (order.buyerUid) {
      const list = ordersByBuyerUid.get(order.buyerUid) || [];
      list.push(order);
      ordersByBuyerUid.set(order.buyerUid, list);
    }
    for (const tok of order.issuedTokens || []) {
      const list = ordersByToken.get(tok) || [];
      list.push(order);
      ordersByToken.set(tok, list);
    }
  }

  const alertsByToken = new Map<string, AlertSession[]>();
  const alertsByOwnerUid = new Map<string, AlertSession[]>();
  for (const alert of data.alerts) {
    if (alert.publicToken) {
      const list = alertsByToken.get(alert.publicToken) || [];
      list.push(alert);
      alertsByToken.set(alert.publicToken, list);
    }
    if (alert.ownerId) {
      const list = alertsByOwnerUid.get(alert.ownerId) || [];
      list.push(alert);
      alertsByOwnerUid.set(alert.ownerId, list);
    }
  }

  const reportsByToken = new Map<string, AbuseReport[]>();
  for (const rep of data.abuseReports) {
    if (rep.publicToken) {
      const list = reportsByToken.get(rep.publicToken) || [];
      list.push(rep);
      reportsByToken.set(rep.publicToken, list);
    }
  }

  // Merge user profiles + role assignments into unified SearchUserRecord entries
  const usersByEmail = new Map<string, SearchUserRecord>();
  const usersByUid = new Map<string, SearchUserRecord>();
  const assignmentByEmail = new Map<string, RoleAssignment>();
  for (const ra of data.roleAssignments) {
    const em = (ra.email || '').trim().toLowerCase();
    if (em) assignmentByEmail.set(em, ra);
  }

  const profileByEmail = new Map<string, UserProfile>();
  for (const prof of data.allUsers) {
    const em = (prof.email || '').trim().toLowerCase();
    if (em) profileByEmail.set(em, prof);
  }

  const allEmailKeys = new Set<string>([
    ...profileByEmail.keys(),
    ...assignmentByEmail.keys(),
  ]);
  for (const org of data.organisations) {
    for (const em of resolveOrgAdminEmails(org)) {
      allEmailKeys.add(em);
    }
  }

  for (const email of allEmailKeys) {
    const profile = profileByEmail.get(email);
    const assignment = assignmentByEmail.get(email);
    const ownerUid = profile?.uid || '';
    const ownedTags = ownerUid ? tagsByOwnerUid.get(ownerUid) || [] : [];
    const ownedGuardians = ownerUid ? guardiansByOwnerUid.get(ownerUid) || [] : [];
    const managedOrgIds = resolveUserManagedOrgIds(
      email,
      profile,
      assignment,
      data.organisations,
    );
    const superAdmin = isSuperAdminEmail(email);

    const personaTags: string[] = [];
    if (superAdmin) {
      personaTags.push('Super Admin');
    } else {
      const override = assignment?.personaOverride;
      const hasChild = ownedTags.some((t) => t.category === 'child');
      const isFamily =
        override === 'family_owner'
          ? true
          : override === 'single_owner'
            ? false
            : ownedTags.length >= 2 || hasChild || ownedGuardians.length > 0;
      personaTags.push(isFamily ? 'Family Owner' : 'Single Owner');

      const hasSociety = managedOrgIds.some((id) => orgsById.get(id)?.orgType === 'rwa');
      const hasSchool = managedOrgIds.some((id) => orgsById.get(id)?.orgType === 'school');
      if (hasSociety) personaTags.push('Society');
      if (hasSchool) personaTags.push('School');
      if (!hasSociety && !hasSchool && managedOrgIds.length > 0) personaTags.push('Partner Admin');
    }

    const record: SearchUserRecord = {
      email,
      emailKey: email,
      displayName: profile?.displayName || email.split('@')[0] || email,
      phone: profile?.phone || '',
      profile,
      assignment,
      managedOrgIds,
      personaTags,
      isSuperAdmin: superAdmin,
      ownerUid,
      tagCount: ownedTags.length,
      guardianCount: ownedGuardians.length,
    };
    usersByEmail.set(email, record);
    if (ownerUid) usersByUid.set(ownerUid, record);
  }

  const addItem = (item: SearchIndexItem) => {
    items.push(item);
    byKey.set(item.key, item);
  };

  // 1. Tags
  for (const tag of data.allPublicTags) {
    const pTag = privateByToken.get(tag.publicToken);
    const owner = tag.ownerId ? usersByUid.get(tag.ownerId) : undefined;
    const org = tag.orgId ? orgsById.get(tag.orgId) : undefined;
    const batch = tag.batchId ? batchesById.get(tag.batchId) : undefined;

    const fields: SearchableField[] = [];
    pushFields(
      fields,
      makeField('Tag Code', tag.tagCode, 1.35, { isIdentifier: true }),
      makeField('Token', tag.publicToken, 1.35, { isIdentifier: true }),
      makeField('Vehicle #', pTag?.fullPlateNumber, 1.3, { isIdentifier: true }),
      makeField('Plate Last 4', tag.vehiclePlateLast4, 1.0, { isIdentifier: true }),
      makeField('Scratch PIN', pTag?.activationPin, 1.15, { isIdentifier: true }),
      makeField('Title', tag.displayTitle, 0.95),
      makeField('Private Label', pTag?.privateLabel, 0.95),
      makeField('Unit Alias', pTag?.unitAlias, 0.9),
      makeField('Owner Phone', pTag?.ownerPhone, 1.0, { isIdentifier: true }),
      makeField('Status', tag.status.replace('_', ' '), 0.65),
      makeField('Category', tag.category, 0.65),
      makeField('Lost Note', tag.lostModeNote, 0.6),
      makeField('Owner Email', owner?.email, 0.85, { isLinked: true }),
      makeField('Owner Name', owner?.displayName, 0.75, { isLinked: true }),
      makeField('Org Name', org?.name, 0.7, { isLinked: true }),
      makeField('Batch Code', batch?.batchCode, 0.75, { isLinked: true }),
    );

    const plateHint = pTag?.fullPlateNumber || (tag.vehiclePlateLast4 ? `••${tag.vehiclePlateLast4}` : '');
    const subtitleParts = [
      plateHint || tag.displayTitle || (tag.category === 'child' ? 'Child Safety Tag' : 'Vehicle Tag'),
      owner?.email || org?.name || 'Unassigned',
    ];

    addItem({
      key: `tag:${tag.publicToken}`,
      kind: 'tag',
      title: tag.tagCode,
      subtitle: subtitleParts.filter(Boolean).join(' · '),
      meta: `${tag.publicToken}`,
      badge: tag.status.replace('_', ' '),
      fields,
      tag,
      privateTag: pTag,
    });
  }

  // 2. Users
  for (const userRec of usersByEmail.values()) {
    const ownedTags = userRec.ownerUid ? tagsByOwnerUid.get(userRec.ownerUid) || [] : [];
    const managedOrgs = userRec.managedOrgIds
      .map((id) => orgsById.get(id))
      .filter((o): o is Organisation => Boolean(o));

    const fields: SearchableField[] = [];
    pushFields(
      fields,
      makeField('Email', userRec.email, 1.35, { isIdentifier: true }),
      makeField('Name', userRec.displayName, 1.1),
      makeField('Phone', userRec.phone, 1.1, { isIdentifier: true }),
      makeField('UID', userRec.ownerUid, 0.9, { isIdentifier: true }),
      makeField('Persona', userRec.personaTags.join(' '), 0.8),
      makeField('Note', userRec.assignment?.note, 0.65),
    );
    for (const org of managedOrgs) {
      pushFields(fields, makeField('Managed Org', org.name, 0.75, { isLinked: true }));
    }
    for (const t of ownedTags.slice(0, 12)) {
      const pTag = privateByToken.get(t.publicToken);
      pushFields(
        fields,
        makeField('Linked Tag', t.tagCode, 0.75, { isLinked: true }),
        makeField('Linked Token', t.publicToken, 0.75, { isLinked: true }),
        makeField('Linked Vehicle #', pTag?.fullPlateNumber, 0.72, { isLinked: true }),
      );
    }

    addItem({
      key: `user:${userRec.email}`,
      kind: 'user',
      title: userRec.displayName,
      subtitle: userRec.email,
      meta: `${userRec.tagCount} tag${userRec.tagCount === 1 ? '' : 's'} · ${userRec.personaTags.join(' / ')}`,
      badge: userRec.personaTags[0],
      fields,
      userRecord: userRec,
    });
  }

  // 3. Organisations
  for (const org of data.organisations) {
    const adminEmails = resolveOrgAdminEmails(org);
    const orgTagCount = (tagsByOrgId.get(org.orgId) || []).length;
    const fields: SearchableField[] = [];
    pushFields(
      fields,
      makeField('Org Name', org.name, 1.25),
      makeField('Org ID', org.orgId, 1.3, { isIdentifier: true }),
      makeField('City', org.city, 0.85),
      makeField('Contact', org.contactName, 0.9),
      makeField('Org Type', formatOrgTypeLabel(org.orgType), 0.75),
      makeField('Plan', org.planTier.replace('_', ' '), 0.7),
      ...adminEmails.map((em) => makeField('Admin Email', em, 0.95, { isIdentifier: true, isLinked: true })),
    );

    addItem({
      key: `org:${org.orgId}`,
      kind: 'org',
      title: org.name,
      subtitle: `${formatOrgTypeLabel(org.orgType)} · ${org.city || 'No city'} · ${adminEmails[0] || 'No admin'}`,
      meta: `${org.orgId} · ${orgTagCount} tags`,
      badge: formatOrgTypeLabel(org.orgType),
      fields,
      org,
    });
  }

  // 4. Orders
  for (const order of data.orders) {
    const buyer = order.buyerUid ? usersByUid.get(order.buyerUid) : undefined;
    const fields: SearchableField[] = [];
    pushFields(
      fields,
      makeField('Order ID', order.orderId, 1.35, { isIdentifier: true }),
      makeField('Payment Ref', order.paymentRef, 1.3, { isIdentifier: true }),
      makeField('Buyer Name', order.buyerName, 1.0),
      makeField('Buyer Phone', order.buyerPhoneMasked, 0.95, { isIdentifier: true }),
      makeField('City', order.deliveryCity, 0.8),
      makeField('Pack', formatPackLabel(order.packType), 0.75),
      makeField('Status', order.status, 0.7),
      makeField('Method', order.paymentMethod, 0.65),
      makeField('Buyer Email', buyer?.email, 0.85, { isLinked: true }),
      ...(order.issuedTokens || []).map((tok) =>
        makeField('Issued Token', tok, 0.95, { isIdentifier: true, isLinked: true }),
      ),
    );

    addItem({
      key: `order:${order.orderId}`,
      kind: 'order',
      title: order.orderId,
      subtitle: `${order.buyerName} · ${formatPackLabel(order.packType)} · ₹${order.amountInr}`,
      meta: `${order.paymentRef || order.paymentMethod.toUpperCase()}`,
      badge: order.status,
      fields,
      order,
    });
  }

  // 5. Guardians
  for (const g of data.allGuardians) {
    const owner = g.ownerId ? usersByUid.get(g.ownerId) : undefined;
    const linkedTag = g.tagToken ? tagsByToken.get(g.tagToken) : undefined;
    const fields: SearchableField[] = [];
    pushFields(
      fields,
      makeField('Guardian Name', g.name, 1.2),
      makeField('Phone', g.maskedPhone, 1.0, { isIdentifier: true }),
      makeField('Phone Last 4', g.phoneLast4, 1.0, { isIdentifier: true }),
      makeField('Relationship', g.relationship, 0.85),
      makeField('Consent', g.consentStatus, 0.65),
      makeField('Tag Token', g.tagToken, 0.85, { isLinked: true }),
      makeField('Tag Code', linkedTag?.tagCode, 0.85, { isLinked: true }),
      makeField('Owner Email', owner?.email, 0.8, { isLinked: true }),
      makeField('Owner Name', owner?.displayName, 0.75, { isLinked: true }),
    );

    addItem({
      key: `guardian:${g.guardianId}`,
      kind: 'guardian',
      title: g.name,
      subtitle: `${g.relationship} · ${g.maskedPhone} · ${owner?.email || 'Owner'}`,
      meta: `Priority ${g.priority} · ${g.consentStatus}`,
      badge: g.consentStatus,
      fields,
      guardian: g,
    });
  }

  // 6. Alerts
  for (const alert of data.alerts) {
    const owner = alert.ownerId ? usersByUid.get(alert.ownerId) : undefined;
    const fields: SearchableField[] = [];
    pushFields(
      fields,
      makeField('Session ID', alert.sessionId, 1.3, { isIdentifier: true }),
      makeField('Tag Code', alert.tagCode, 1.15, { isIdentifier: true, isLinked: true }),
      makeField('Token', alert.publicToken, 1.1, { isIdentifier: true, isLinked: true }),
      makeField('Reason', alert.reason, 1.0),
      makeField('Finder Note', alert.finderNote, 0.85),
      makeField('Finder Phone', alert.finderPhoneMasked, 0.9, { isIdentifier: true }),
      makeField('Bridge #', alert.maskedBridgeNumber, 0.85, { isIdentifier: true }),
      makeField('Status', alert.status.replace(/_/g, ' '), 0.65),
      makeField('Channel', alert.channel.replace(/_/g, ' '), 0.65),
      makeField('Owner Email', owner?.email, 0.8, { isLinked: true }),
    );

    addItem({
      key: `alert:${alert.sessionId}`,
      kind: 'alert',
      title: `${alert.tagCode} · ${alert.reason || alert.channel.replace('_', ' ')}`,
      subtitle: `${alert.channel.replace('_', ' ')} · ${owner?.email || alert.publicToken}`,
      meta: alert.sessionId,
      badge: alert.status.replace(/_/g, ' '),
      fields,
      alert,
    });
  }

  // 7. Abuse Reports (grouped cleanly under Alerts tab)
  for (const rep of data.abuseReports) {
    const owner = rep.ownerId ? usersByUid.get(rep.ownerId) : undefined;
    const fields: SearchableField[] = [];
    pushFields(
      fields,
      makeField('Report ID', rep.reportId, 1.3, { isIdentifier: true }),
      makeField('Tag Code', rep.tagCode, 1.15, { isIdentifier: true, isLinked: true }),
      makeField('Token', rep.publicToken, 1.1, { isIdentifier: true, isLinked: true }),
      makeField('Session ID', rep.sessionId, 1.0, { isIdentifier: true }),
      makeField('Reason', rep.reason, 1.0),
      makeField('Notes', rep.notes, 0.8),
      makeField('Fingerprint', rep.finderFingerprint, 0.9, { isIdentifier: true }),
      makeField('Status', rep.status, 0.65),
      makeField('Owner Email', owner?.email, 0.75, { isLinked: true }),
    );

    addItem({
      key: `report:${rep.reportId}`,
      kind: 'report',
      title: `Report · ${rep.tagCode}`,
      subtitle: `${rep.reason} · ${rep.status}`,
      meta: rep.reportId,
      badge: 'Abuse Report',
      fields,
      report: rep,
    });
  }

  // 8. Batches
  for (const batch of data.batches) {
    const fields: SearchableField[] = [];
    pushFields(
      fields,
      makeField('Batch Code', batch.batchCode, 1.35, { isIdentifier: true }),
      makeField('Batch ID', batch.batchId, 1.2, { isIdentifier: true }),
      makeField('Org Name', batch.orgName, 1.05, { isLinked: true }),
      makeField('Org ID', batch.orgId, 0.95, { isIdentifier: true, isLinked: true }),
      makeField('Category', batch.category, 0.7),
    );

    addItem({
      key: `batch:${batch.batchId}`,
      kind: 'batch',
      title: batch.batchCode,
      subtitle: `${batch.orgName || 'Unassigned B2B'} · ${batch.quantity} ${batch.category} tags`,
      meta: batch.batchId,
      badge: batch.category,
      fields,
      batch,
    });
  }

  const counts: Record<SearchFilterTab, number> = {
    all: items.length,
    tag: data.allPublicTags.length,
    user: usersByEmail.size,
    org: data.organisations.length,
    order: data.orders.length,
    guardian: data.allGuardians.length,
    alert: data.alerts.length + data.abuseReports.length,
    batch: data.batches.length,
  };

  return {
    items,
    byKey,
    usersByUid,
    usersByEmail,
    orgsById,
    tagsByToken,
    privateByToken,
    batchesById,
    tagsByOwnerUid,
    guardiansByOwnerUid,
    guardiansByToken,
    ordersByBuyerUid,
    ordersByToken,
    alertsByToken,
    alertsByOwnerUid,
    reportsByToken,
    batchesByOrgId,
    tagsByOrgId,
    counts,
  };
}

function scoreSingleToken(
  item: SearchIndexItem,
  rawToken: string,
  compactToken: string,
): { score: number; matchedField: string; matchKind: SearchMatch['matchKind'] } | null {
  let bestScore = 0;
  let bestField = '';
  let bestKind: SearchMatch['matchKind'] = 'Match';

  for (const field of item.fields) {
    let base = 0;
    let kind: SearchMatch['matchKind'] = 'Match';

    if (compactToken && field.compact === compactToken) {
      base = field.isIdentifier ? 1100 : 760;
      kind = field.isLinked ? 'Linked' : 'Exact';
    } else if (field.lower === rawToken) {
      base = field.isIdentifier ? 1080 : 740;
      kind = field.isLinked ? 'Linked' : 'Exact';
    } else if (compactToken && field.compact.startsWith(compactToken)) {
      base = field.isIdentifier ? 780 : 540;
      kind = field.isLinked ? 'Linked' : 'Prefix';
    } else if (field.lower.startsWith(rawToken)) {
      base = field.isIdentifier ? 740 : 520;
      kind = field.isLinked ? 'Linked' : 'Prefix';
    } else if (field.lower.includes(` ${rawToken}`) || field.lower.includes(`-${rawToken}`)) {
      base = 460;
      kind = field.isLinked ? 'Linked' : 'Prefix';
    } else if (compactToken && field.compact.includes(compactToken)) {
      base = field.isLinked ? 210 : 320;
      kind = field.isLinked ? 'Linked' : 'Match';
    } else if (field.lower.includes(rawToken)) {
      base = field.isLinked ? 190 : 300;
      kind = field.isLinked ? 'Linked' : 'Match';
    }

    if (base > 0) {
      const weighted = Math.round(base * field.weight);
      if (weighted > bestScore) {
        bestScore = weighted;
        bestField = field.label;
        bestKind = kind;
      }
    }
  }

  if (bestScore === 0) return null;
  return { score: bestScore, matchedField: bestField, matchKind: bestKind };
}

export function searchLocalIndex(
  index: LocalSearchIndex,
  rawQuery: string,
  limitPerQuery = 120,
): SearchMatch[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [];

  const lowerQuery = trimmed.toLowerCase();
  const compactQuery = normalizeCompact(trimmed);
  const rawTokens = lowerQuery.split(/\s+/).filter(Boolean);

  const results: SearchMatch[] = [];

  for (const item of index.items) {
    // First check full phrase (catches multi-word plates like "KA 01 AB 1234")
    const fullHit = scoreSingleToken(item, lowerQuery, compactQuery);
    if (fullHit && fullHit.score >= 400) {
      results.push({
        item,
        score: fullHit.score + (rawTokens.length > 1 ? 60 : 0),
        matchedField: fullHit.matchedField,
        matchKind: fullHit.matchKind,
      });
      continue;
    }

    if (rawTokens.length === 1) {
      if (fullHit) {
        results.push({
          item,
          score: fullHit.score,
          matchedField: fullHit.matchedField,
          matchKind: fullHit.matchKind,
        });
      }
      continue;
    }

    // Multi-token AND match
    let total = 0;
    let bestHit: { score: number; matchedField: string; matchKind: SearchMatch['matchKind'] } | null = null;
    let allMatched = true;
    for (const tok of rawTokens) {
      const tokHit = scoreSingleToken(item, tok, normalizeCompact(tok));
      if (!tokHit) {
        allMatched = false;
        break;
      }
      total += tokHit.score;
      if (!bestHit || tokHit.score > bestHit.score) bestHit = tokHit;
    }

    if (allMatched && bestHit) {
      results.push({
        item,
        score: Math.round(total / rawTokens.length) + 40,
        matchedField: bestHit.matchedField,
        matchKind: bestHit.matchKind,
      });
    } else if (fullHit) {
      results.push({
        item,
        score: fullHit.score,
        matchedField: fullHit.matchedField,
        matchKind: fullHit.matchKind,
      });
    }
  }

  results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.item.title.localeCompare(b.item.title);
  });

  return results.slice(0, limitPerQuery);
}

export function loadRecentSearches(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export function saveRecentSearch(query: string): string[] {
  const clean = query.trim();
  if (clean.length < 2) return loadRecentSearches();
  const existing = loadRecentSearches().filter((q) => q.toLowerCase() !== clean.toLowerCase());
  const next = [clean, ...existing].slice(0, MAX_RECENT);
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function clearRecentSearches(): void {
  try {
    window.localStorage.removeItem(RECENT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function matchesFilterTab(kind: SearchRecordKind, tab: SearchFilterTab): boolean {
  if (tab === 'all') return true;
  if (tab === 'alert') return kind === 'alert' || kind === 'report';
  return kind === tab;
}
