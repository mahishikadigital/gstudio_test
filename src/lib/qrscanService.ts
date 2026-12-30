import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AbuseReport,
  AbuseReportStatus,
  AlertPublicStatus,
  AlertSession,
  BlockRule,
  CommChannel,
  CommDeliveryState,
  FinderLang,
  Guardian,
  GuardianConsentStatus,
  IssuedPaidTagSummary,
  Organisation,
  OrgRosterEntry,
  OrgType,
  PaymentMethod,
  PersonaOverride,
  PlanTier,
  PrivateTag,
  PublicTag,
  RoleAssignment,
  SimulatedComm,
  TagBatch,
  TagCategory,
  TagOrder,
  TagPackType,
  TagStatus,
  UserProfile,
} from '../types/qrscan';

export const ADMIN_EMAIL = 'mahishika.digital@gmail.com';
export const DEFAULT_B2B_SCHOOL_EMAIL = 'pintu.collegedunia@gmail.com';
export const DEFAULT_B2B_SCHOOL_ORG_ID = 'org_nps_indiranagar';
export const DEFAULT_OWNER_EMAIL = 'designerpin2@gmail.com';

export function emailToKey(email: string): string {
  const cleaned = email.trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  return cleaned.slice(0, 120) || 'user_email';
}

const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function clampStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function sanitizeId(raw: string, maxLen = 64): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '');
  return cleaned.slice(0, maxLen) || `id_${Date.now()}`;
}

export function generatePublicToken(length = 12): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = 'qr';
  for (let i = 0; i < length; i++) {
    out += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
  }
  return out;
}

export function generatePin(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(100000 + (bytes[0] % 900000));
}

export function generateTagCode(category: TagCategory, digits = 4): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  const min = digits === 5 ? 10000 : 1000;
  const span = digits === 5 ? 90000 : 9000;
  const num = min + (bytes[0] % span);
  return category === 'vehicle' ? `QRS-V${num}` : `QRS-C${num}`;
}

async function allocateUniqueTagCode(
  category: TagCategory,
  reserved: Set<string>,
): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = generateTagCode(category, attempt < 5 ? 4 : 5);
    if (reserved.has(candidate)) continue;
    try {
      const existing = await getDoc(doc(db, 'tagCodes', candidate));
      if (!existing.exists()) {
        reserved.add(candidate);
        return candidate;
      }
    } catch {
      reserved.add(candidate);
      return candidate;
    }
  }
  const fallback = generateTagCode(category, 5);
  reserved.add(fallback);
  return fallback;
}

export function generateMaskedBridgeNumber(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  const tail = String(1000 + (bytes[0] % 9000));
  return `+91 80 4719 ${tail}`;
}

export function maskPhoneNumber(raw: string): { masked: string; last4: string } {
  const digits = raw.replace(/\D/g, '');
  const last4 = digits.slice(-4).padStart(4, '0');
  return {
    masked: `+91 ••••• ${last4}`,
    last4,
  };
}

export function deriveMobileFingerprint(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '').slice(-10);
  if (!digits) return getOrCreateFinderFingerprint();
  let hash = 2166136261;
  for (let i = 0; i < digits.length; i++) {
    hash ^= digits.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).padStart(8, '0');
  return `mob_${digits.slice(-4)}_${hex.slice(0, 6)}`;
}

export function isSuperAdminEmail(email?: string | null): boolean {
  return (email ?? '').toLowerCase() === ADMIN_EMAIL;
}

export function getOrCreateFinderFingerprint(): string {
  const key = 'qrscan_finder_fp_v1';
  try {
    const existing = sessionStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9_\-]{6,40}$/.test(existing)) return existing;
    const bytes = new Uint8Array(4);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const fp = `fnd_${hex}`;
    sessionStorage.setItem(key, fp);
    return fp;
  } catch {
    return 'fnd_demo8821';
  }
}

export function setCustomFinderFingerprint(fp: string): string {
  const clean = sanitizeId(fp, 32);
  try {
    sessionStorage.setItem('qrscan_finder_fp_v1', clean);
  } catch {
    // ignore storage restrictions
  }
  return clean;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

// =============================================================================
// USER PROFILE & BOOTSTRAP SEEDING
// =============================================================================

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const normalizedEmail = (user.email || '').trim().toLowerCase();
  const superAdmin = isSuperAdminEmail(normalizedEmail);

  try {
    // Check if Super Admin created an explicit roleAssignment for this email
    let assignedRole: 'owner' | 'org_admin' | null = null;
    let assignedOrgId = '';

    // Run user profile getDoc and roleAssignment lookup in parallel for non-admins
    const [snap, raSnap] = await Promise.all([
      getDoc(ref),
      !superAdmin && normalizedEmail
        ? getDocs(
            query(collection(db, 'roleAssignments'), where('email', '==', normalizedEmail), limit(1)),
          ).catch(() => null)
        : Promise.resolve(null),
    ]);

    if (raSnap && !raSnap.empty) {
      const ra = raSnap.docs[0].data() as RoleAssignment;
      const multiOrgs = Array.isArray(ra.managedOrgIds)
        ? ra.managedOrgIds.filter(Boolean)
        : ra.orgId
          ? [ra.orgId]
          : [];
      assignedRole = multiOrgs.length > 0 || ra.accountRole === 'org_admin' ? 'org_admin' : 'owner';
      assignedOrgId = assignedRole === 'org_admin' ? multiOrgs[0] || ra.orgId || '' : '';
    }

    // Built-in default B2B School account if not explicitly overridden by Super Admin
    if (!superAdmin && assignedRole === null && normalizedEmail === DEFAULT_B2B_SCHOOL_EMAIL) {
      assignedRole = 'org_admin';
      assignedOrgId = DEFAULT_B2B_SCHOOL_ORG_ID;
    }

    const desiredRole = superAdmin ? ('super_admin' as const) : assignedRole || ('owner' as const);
    const desiredOrgId = superAdmin ? 'org_prestige_rwa' : desiredRole === 'org_admin' ? assignedOrgId : '';

    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      // Keep role in sync with authoritative Super Admin / B2B assignment
      if (
        (superAdmin && existing.accountRole !== 'super_admin') ||
        (!superAdmin &&
          desiredRole === 'org_admin' &&
          (existing.accountRole !== 'org_admin' || existing.orgId !== desiredOrgId))
      ) {
        try {
          await updateDoc(ref, {
            accountRole: desiredRole,
            orgId: desiredOrgId,
            updatedAt: serverTimestamp(),
          });
          const refreshed = await getDoc(ref);
          return refreshed.data() as UserProfile;
        } catch {
          return { ...existing, accountRole: desiredRole, orgId: desiredOrgId };
        }
      }
      // If Super Admin explicitly changed a roleAssignment to 'owner', reflect it
      if (!superAdmin && assignedRole === 'owner' && existing.accountRole !== 'owner') {
        return { ...existing, accountRole: 'owner', orgId: '' };
      }
      return existing;
    }

    const profilePayload = {
      uid: user.uid,
      displayName: clampStr(user.displayName || normalizedEmail.split('@')[0] || 'Family Member', 80),
      email: clampStr(normalizedEmail || 'owner@example.com', 120),
      phone: '+91 98450 22190',
      preferredLang: 'en' as FinderLang,
      accountRole: desiredRole,
      orgId: desiredOrgId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profilePayload);
    const fresh = await getDoc(ref);
    return fresh.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileSettings(
  uid: string,
  updates: { displayName: string; phone: string; preferredLang: FinderLang },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampStr(updates.displayName, 80),
      phone: clampStr(updates.phone, 24),
      preferredLang: updates.preferredLang,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

const defaultBindingsDoneSet = new Set<string>();
const starterSeedCheckedSet = new Set<string>();

function hasLocalFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function setLocalFlag(key: string): void {
  try {
    window.localStorage.setItem(key, '1');
  } catch {
    // ignore storage quota errors
  }
}

export async function ensureDefaultRoleBindings(adminUid: string): Promise<void> {
  const flagKey = `qrscan_default_bindings_v1_${adminUid}`;
  if (defaultBindingsDoneSet.has(adminUid) || hasLocalFlag(flagKey)) return;

  const ts = serverTimestamp();
  try {
    const defaults: {
      email: string;
      accountRole: 'owner' | 'org_admin';
      orgId: string;
      managedOrgIds: string[];
      personaOverride: PersonaOverride;
      note: string;
    }[] = [
      {
        email: DEFAULT_B2B_SCHOOL_EMAIL,
        accountRole: 'org_admin',
        orgId: DEFAULT_B2B_SCHOOL_ORG_ID,
        managedOrgIds: [DEFAULT_B2B_SCHOOL_ORG_ID],
        personaOverride: 'auto',
        note: 'B2B School Access (NPS Indiranagar)',
      },
      {
        email: DEFAULT_OWNER_EMAIL,
        accountRole: 'owner',
        orgId: '',
        managedOrgIds: [],
        personaOverride: 'auto',
        note: 'Single Family Owner Account',
      },
    ];

    const npsRef = doc(db, 'organisations', DEFAULT_B2B_SCHOOL_ORG_ID);
    // Run all 3 existence checks in parallel instead of sequentially
    const [npsSnap, ...raSnaps] = await Promise.all([
      getDoc(npsRef),
      ...defaults.map((def) => getDoc(doc(db, 'roleAssignments', emailToKey(def.email)))),
    ]);

    const writes: Promise<unknown>[] = [];
    if (npsSnap.exists()) {
      const npsData = npsSnap.data() as Organisation;
      const existingEmails = Array.isArray(npsData.adminEmails)
        ? npsData.adminEmails.map((e) => e.trim().toLowerCase()).filter(Boolean)
        : [];
      if (!npsData.adminEmail || !existingEmails.includes(DEFAULT_B2B_SCHOOL_EMAIL)) {
        const merged = Array.from(
          new Set(
            [
              ...existingEmails,
              (npsData.adminEmail || DEFAULT_B2B_SCHOOL_EMAIL).trim().toLowerCase(),
            ].filter(Boolean),
          ),
        ).slice(0, 25);
        writes.push(
          updateDoc(npsRef, {
            adminEmail: npsData.adminEmail || DEFAULT_B2B_SCHOOL_EMAIL,
            adminEmails: merged,
            updatedAt: ts,
          }),
        );
      }
    }

    defaults.forEach((def, idx) => {
      if (!raSnaps[idx].exists()) {
        const key = emailToKey(def.email);
        writes.push(
          setDoc(doc(db, 'roleAssignments', key), {
            emailKey: key,
            email: def.email,
            accountRole: def.accountRole,
            orgId: def.orgId,
            managedOrgIds: def.managedOrgIds,
            personaOverride: def.personaOverride,
            assignedByUid: adminUid,
            note: def.note,
            updatedAt: ts,
          }),
        );
      }
    });

    if (writes.length > 0) await Promise.all(writes);
    defaultBindingsDoneSet.add(adminUid);
    setLocalFlag(flagKey);
  } catch {
    // Non-blocking best-effort default binding
  }
}

export async function seedStarterWorkspaceIfEmpty(user: User): Promise<void> {
  const uid = user.uid;
  const admin = isSuperAdminEmail(user.email);
  // Seed demo starter tags/organisations strictly once for the Super Admin account
  // so regular Owner / B2B sign-ups start clean with zero tagCode collisions.
  if (!admin) return;
  const flagKey = `qrscan_seeded_v1_${uid}`;
  if (starterSeedCheckedSet.has(uid) || hasLocalFlag(flagKey)) return;
  try {
    const existingTags = await getDocs(
      query(collection(db, 'publicTags'), where('ownerId', '==', uid), limit(1)),
    );
    if (!existingTags.empty) {
      starterSeedCheckedSet.add(uid);
      setLocalFlag(flagKey);
      return;
    }

    const batch = writeBatch(db);
    const ts = serverTimestamp();

    const carToken = generatePublicToken(10);
    const childToken = generatePublicToken(10);
    const scooterToken = generatePublicToken(10);

    // 1. Active Vehicle Tag (Silver Honda City)
    batch.set(doc(db, 'publicTags', carToken), {
      publicToken: carToken,
      tagCode: 'QRS-V4821',
      category: 'vehicle',
      status: 'active',
      ownerId: uid,
      orgId: admin ? 'org_prestige_rwa' : '',
      batchId: admin ? 'batch_rwa_blr_01' : 'd2c_direct',
      displayTitle: 'Silver Sedan',
      vehiclePlateLast4: '4821',
      lostModeNote: '',
      quietHoursActive: false,
      hasVerifiedGuardians: true,
      renewalExpiresAt: addDaysIso(290),
      updatedAt: ts,
    });
    batch.set(doc(db, 'tagPrivate', carToken), {
      publicToken: carToken,
      ownerId: uid,
      orgId: admin ? 'org_prestige_rwa' : '',
      activationPin: '619402',
      privateLabel: 'Honda City — Office Commute',
      fullPlateNumber: 'KA 01 MJ 4821',
      ownerPhone: '+91 98450 22190',
      quietHoursEnabled: true,
      quietHoursStart: '22:30',
      quietHoursEnd: '06:30',
      showPlateLast4: true,
      unitAlias: admin ? 'Tower B · Flat 402' : '',
      createdAt: ts,
      updatedAt: ts,
    });

    // 2. Active Child Safety Tag (Strict Zero-PII on publicTags!)
    batch.set(doc(db, 'publicTags', childToken), {
      publicToken: childToken,
      tagCode: 'QRS-C7314',
      category: 'child',
      status: 'active',
      ownerId: uid,
      orgId: admin ? 'org_nps_indiranagar' : '',
      batchId: admin ? 'batch_sch_blr_02' : 'd2c_direct',
      displayTitle: 'Verified Child Safety Tag',
      vehiclePlateLast4: '',
      lostModeNote: 'Allergic to peanuts · Speaks English and Hindi',
      quietHoursActive: false,
      hasVerifiedGuardians: true,
      renewalExpiresAt: addDaysIso(24),
      updatedAt: ts,
    });
    batch.set(doc(db, 'tagPrivate', childToken), {
      publicToken: childToken,
      ownerId: uid,
      orgId: admin ? 'org_nps_indiranagar' : '',
      activationPin: '842015',
      privateLabel: 'Aarav — School Backpack Tag',
      fullPlateNumber: '',
      ownerPhone: '+91 98450 22190',
      quietHoursEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      showPlateLast4: false,
      unitAlias: admin ? 'Grade 4B · Bus Route 04' : '',
      createdAt: ts,
      updatedAt: ts,
    });

    // 3. Grace-period Two-Wheeler Tag
    batch.set(doc(db, 'publicTags', scooterToken), {
      publicToken: scooterToken,
      tagCode: 'QRS-V1905',
      category: 'vehicle',
      status: 'grace',
      ownerId: uid,
      orgId: admin ? 'org_prestige_rwa' : '',
      batchId: admin ? 'batch_rwa_blr_01' : 'd2c_direct',
      displayTitle: 'Matte Grey Scooter',
      vehiclePlateLast4: '1905',
      lostModeNote: '',
      quietHoursActive: false,
      hasVerifiedGuardians: true,
      renewalExpiresAt: addDaysIso(-5),
      updatedAt: ts,
    });
    batch.set(doc(db, 'tagPrivate', scooterToken), {
      publicToken: scooterToken,
      ownerId: uid,
      orgId: admin ? 'org_prestige_rwa' : '',
      activationPin: '337190',
      privateLabel: 'Ather 450X — Local Errands',
      fullPlateNumber: 'KA 03 KN 1905',
      ownerPhone: '+91 98450 22190',
      quietHoursEnabled: true,
      quietHoursStart: '23:00',
      quietHoursEnd: '06:00',
      showPlateLast4: true,
      unitAlias: admin ? 'Tower B · Slot P2-19' : '',
      createdAt: ts,
      updatedAt: ts,
    });

    // Zero-PII Tag Code exact-lookup indexes for seeded tags
    batch.set(doc(db, 'tagCodes', 'QRS-V4821'), {
      tagCode: 'QRS-V4821',
      publicToken: carToken,
      ownerId: uid,
      updatedAt: ts,
    });
    batch.set(doc(db, 'tagCodes', 'QRS-C7314'), {
      tagCode: 'QRS-C7314',
      publicToken: childToken,
      ownerId: uid,
      updatedAt: ts,
    });
    batch.set(doc(db, 'tagCodes', 'QRS-V1905'), {
      tagCode: 'QRS-V1905',
      publicToken: scooterToken,
      ownerId: uid,
      updatedAt: ts,
    });

    // 4. Guardians (2 accepted, 1 pending consent)
    const g1 = sanitizeId(`grd_${uid.slice(0, 6)}_1`);
    const g2 = sanitizeId(`grd_${uid.slice(0, 6)}_2`);
    const g3 = sanitizeId(`grd_${uid.slice(0, 6)}_3`);
    batch.set(doc(db, 'guardians', g1), {
      guardianId: g1,
      ownerId: uid,
      tagToken: '',
      name: 'Priya Sharma',
      relationship: 'Mother',
      maskedPhone: '+91 ••••• 8821',
      phoneLast4: '8821',
      consentStatus: 'accepted',
      priority: 1,
      createdAt: ts,
      updatedAt: ts,
    });
    batch.set(doc(db, 'guardians', g2), {
      guardianId: g2,
      ownerId: uid,
      tagToken: '',
      name: 'Rohan Sharma',
      relationship: 'Father',
      maskedPhone: '+91 ••••• 2190',
      phoneLast4: '2190',
      consentStatus: 'accepted',
      priority: 2,
      createdAt: ts,
      updatedAt: ts,
    });
    batch.set(doc(db, 'guardians', g3), {
      guardianId: g3,
      ownerId: uid,
      tagToken: childToken,
      name: 'Meera Iyer',
      relationship: 'Grandmother',
      maskedPhone: '+91 ••••• 4412',
      phoneLast4: '4412',
      consentStatus: 'pending',
      priority: 3,
      createdAt: ts,
      updatedAt: ts,
    });

    // 5. If Super Admin, also seed B2B Organisations, Batches, Unactivated Stickers & Moderation Queue
    if (admin) {
      batch.set(doc(db, 'organisations', 'org_prestige_rwa'), {
        orgId: 'org_prestige_rwa',
        name: 'Prestige Lakeside Habitat RWA',
        orgType: 'rwa',
        city: 'Bengaluru',
        contactName: 'Col. Rajesh Menon (Secretary)',
        adminUid: uid,
        adminEmail: '',
        planTier: 'society_annual',
        createdAt: ts,
        updatedAt: ts,
      });

      batch.set(doc(db, 'organisations', 'org_nps_indiranagar'), {
        orgId: 'org_nps_indiranagar',
        name: 'National Public School, Indiranagar',
        orgType: 'school',
        city: 'Bengaluru',
        contactName: 'Anitha Krishnan (Transport Lead)',
        adminUid: uid,
        adminEmail: DEFAULT_B2B_SCHOOL_EMAIL,
        planTier: 'school_campus',
        createdAt: ts,
        updatedAt: ts,
      });

      batch.set(doc(db, 'tagBatches', 'batch_rwa_blr_01'), {
        batchId: 'batch_rwa_blr_01',
        batchCode: 'RWA-BLR-042',
        category: 'vehicle',
        quantity: 4,
        orgId: 'org_prestige_rwa',
        orgName: 'Prestige Lakeside Habitat RWA',
        createdByUid: uid,
        createdAt: ts,
      });

      batch.set(doc(db, 'tagBatches', 'batch_sch_blr_02'), {
        batchId: 'batch_sch_blr_02',
        batchCode: 'SCH-BLR-109',
        category: 'child',
        quantity: 2,
        orgId: 'org_nps_indiranagar',
        orgName: 'National Public School, Indiranagar',
        createdByUid: uid,
        createdAt: ts,
      });

      // Unactivated RWA Vehicle Tag (ready to test 2-min activation with scratch PIN 482910!)
      const unactVehToken = generatePublicToken(10);
      batch.set(doc(db, 'publicTags', unactVehToken), {
        publicToken: unactVehToken,
        tagCode: 'QRS-V9012',
        category: 'vehicle',
        status: 'unactivated',
        ownerId: '',
        orgId: 'org_prestige_rwa',
        batchId: 'batch_rwa_blr_01',
        displayTitle: 'Unactivated Vehicle Tag',
        vehiclePlateLast4: '',
        lostModeNote: '',
        quietHoursActive: false,
        hasVerifiedGuardians: false,
        renewalExpiresAt: addDaysIso(365),
        updatedAt: ts,
      });
      batch.set(doc(db, 'tagPrivate', unactVehToken), {
        publicToken: unactVehToken,
        ownerId: '',
        orgId: 'org_prestige_rwa',
        activationPin: '482910',
        privateLabel: 'Unclaimed Sticker',
        fullPlateNumber: '',
        ownerPhone: '',
        quietHoursEnabled: false,
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
        showPlateLast4: true,
        unitAlias: 'Tower A · Flat 804',
        createdAt: ts,
        updatedAt: ts,
      });

      // Unactivated School Child Tag (PIN 551029)
      const unactChildToken = generatePublicToken(10);
      batch.set(doc(db, 'publicTags', unactChildToken), {
        publicToken: unactChildToken,
        tagCode: 'QRS-C5510',
        category: 'child',
        status: 'unactivated',
        ownerId: '',
        orgId: 'org_nps_indiranagar',
        batchId: 'batch_sch_blr_02',
        displayTitle: 'Verified Child Safety Tag',
        vehiclePlateLast4: '',
        lostModeNote: '',
        quietHoursActive: false,
        hasVerifiedGuardians: false,
        renewalExpiresAt: addDaysIso(365),
        updatedAt: ts,
      });
      batch.set(doc(db, 'tagPrivate', unactChildToken), {
        publicToken: unactChildToken,
        ownerId: '',
        orgId: 'org_nps_indiranagar',
        activationPin: '551029',
        privateLabel: 'Unclaimed School Tag',
        fullPlateNumber: '',
        ownerPhone: '',
        quietHoursEnabled: false,
        quietHoursStart: '22:00',
        quietHoursEnd: '07:00',
        showPlateLast4: false,
        unitAlias: 'Grade 3A · Bus Route 02',
        createdAt: ts,
        updatedAt: ts,
      });

      batch.set(doc(db, 'tagCodes', 'QRS-V9012'), {
        tagCode: 'QRS-V9012',
        publicToken: unactVehToken,
        ownerId: '',
        updatedAt: ts,
      });
      batch.set(doc(db, 'tagCodes', 'QRS-C5510'), {
        tagCode: 'QRS-C5510',
        publicToken: unactChildToken,
        ownerId: '',
        updatedAt: ts,
      });

      // Anonymized B2B Roster entries (Zero PII!)
      batch.set(doc(db, 'orgRoster', carToken), {
        publicToken: carToken,
        tagCode: 'QRS-V4821',
        batchId: 'batch_rwa_blr_01',
        orgId: 'org_prestige_rwa',
        category: 'vehicle',
        unitAlias: 'Tower B · Flat 402',
        status: 'active',
        reminderSentCount: 0,
        lastReminderAt: '',
        updatedAt: ts,
      });
      batch.set(doc(db, 'orgRoster', scooterToken), {
        publicToken: scooterToken,
        tagCode: 'QRS-V1905',
        batchId: 'batch_rwa_blr_01',
        orgId: 'org_prestige_rwa',
        category: 'vehicle',
        unitAlias: 'Tower B · Slot P2-19',
        status: 'grace',
        reminderSentCount: 1,
        lastReminderAt: addDaysIso(-3),
        updatedAt: ts,
      });
      batch.set(doc(db, 'orgRoster', unactVehToken), {
        publicToken: unactVehToken,
        tagCode: 'QRS-V9012',
        batchId: 'batch_rwa_blr_01',
        orgId: 'org_prestige_rwa',
        category: 'vehicle',
        unitAlias: 'Tower A · Flat 804',
        status: 'unactivated',
        reminderSentCount: 1,
        lastReminderAt: addDaysIso(-2),
        updatedAt: ts,
      });
      batch.set(doc(db, 'orgRoster', childToken), {
        publicToken: childToken,
        tagCode: 'QRS-C7314',
        batchId: 'batch_sch_blr_02',
        orgId: 'org_nps_indiranagar',
        category: 'child',
        unitAlias: 'Grade 4B · Bus Route 04',
        status: 'active',
        reminderSentCount: 0,
        lastReminderAt: '',
        updatedAt: ts,
      });
      batch.set(doc(db, 'orgRoster', unactChildToken), {
        publicToken: unactChildToken,
        tagCode: 'QRS-C5510',
        batchId: 'batch_sch_blr_02',
        orgId: 'org_nps_indiranagar',
        category: 'child',
        unitAlias: 'Grade 3A · Bus Route 02',
        status: 'unactivated',
        reminderSentCount: 0,
        lastReminderAt: '',
        updatedAt: ts,
      });

      // Sample Open Abuse Report for Admin Moderation Queue
      const repId = 'rep_demo_01';
      batch.set(doc(db, 'abuseReports', repId), {
        reportId: repId,
        ownerId: uid,
        publicToken: carToken,
        tagCode: 'QRS-V4821',
        sessionId: 'ses_prior_901',
        finderFingerprint: 'fnd_spam4410',
        reason: 'Repeated non-emergency pings',
        notes: 'Multiple late-night scan messages sent while vehicle was parked legally inside society slot.',
        status: 'open',
        adminAction: '',
        createdAt: ts,
        updatedAt: ts,
      });
    }

    await batch.commit();
    starterSeedCheckedSet.add(uid);
    setLocalFlag(flagKey);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedStarterWorkspace');
  }
}

// =============================================================================
// PUBLIC FINDER OPERATIONS (Zero Auth Required, Strict PII Isolation)
// =============================================================================

export async function fetchPublicTagByToken(publicToken: string): Promise<PublicTag | null> {
  const cleanToken = sanitizeId(publicToken, 40);
  if (cleanToken.length < 6) return null;
  const path = `publicTags/${cleanToken}`;
  try {
    const snap = await getDoc(doc(db, 'publicTags', cleanToken));
    return snap.exists() ? (snap.data() as PublicTag) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function normalizeTagCodeInput(raw: string): string {
  const upper = raw.trim().toUpperCase().replace(/\s+/g, '');
  // Convert QRSV4821 -> QRS-V4821 automatically
  const compactMatch = upper.match(/^QRS([VC][0-9A-Z]{3,16})$/);
  if (compactMatch) return `QRS-${compactMatch[1]}`;
  return upper.replace(/[^A-Z0-9_\-]/g, '').slice(0, 24);
}

export async function fetchPublicTagByCode(tagCodeRaw: string): Promise<PublicTag | null> {
  const normalized = normalizeTagCodeInput(tagCodeRaw);
  if (normalized.length < 4) return null;
  try {
    const lookupSnap = await getDoc(doc(db, 'tagCodes', normalized));
    if (!lookupSnap.exists()) return null;
    const data = lookupSnap.data() as { publicToken?: string };
    if (!data.publicToken) return null;
    return await fetchPublicTagByToken(data.publicToken);
  } catch {
    return null;
  }
}

export async function resolveTagFromScannerInput(
  rawInput: string,
): Promise<{ tag: PublicTag; matchedBy: 'qr_url' | 'token' | 'tag_code' } | null> {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Way 1: Scanned / pasted QR scan URL (/t/<token> or ?scan=<token>)
  const pathMatch = trimmed.match(/\/t\/([a-zA-Z0-9_\-]{6,40})/);
  const queryMatch = trimmed.match(/[?&]scan=([a-zA-Z0-9_\-]{6,40})/);
  const extractedToken = pathMatch?.[1] || queryMatch?.[1];
  if (extractedToken) {
    const byUrl = await fetchPublicTagByToken(extractedToken);
    if (byUrl) return { tag: byUrl, matchedBy: 'qr_url' };
  }

  // Way 3 check early if input looks like a Tag Code (e.g. QRS-V4821 / QRSV4821)
  const normalizedCode = normalizeTagCodeInput(trimmed);
  if (normalizedCode.startsWith('QRS-')) {
    const byCode = await fetchPublicTagByCode(normalizedCode);
    if (byCode) return { tag: byCode, matchedBy: 'tag_code' };
  }

  // Way 2: Direct Public Token lookup
  const cleanToken = trimmed.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 40);
  if (cleanToken.length >= 6) {
    const byToken = await fetchPublicTagByToken(cleanToken);
    if (byToken) return { tag: byToken, matchedBy: 'token' };
  }

  // Fallback Tag Code lookup for custom codes without QRS- prefix
  if (normalizedCode.length >= 4) {
    const byCodeFallback = await fetchPublicTagByCode(normalizedCode);
    if (byCodeFallback) return { tag: byCodeFallback, matchedBy: 'tag_code' };
  }

  return null;
}

const TAG_CODE_INDEX_CACHE_KEY = 'qrscan_tagcode_indexed_v1';
let indexedTagCodesCache: Set<string> | null = null;

function getIndexedTagCodesCache(): Set<string> {
  if (indexedTagCodesCache) return indexedTagCodesCache;
  try {
    const raw = window.localStorage.getItem(TAG_CODE_INDEX_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        indexedTagCodesCache = new Set(parsed.filter((s): s is string => typeof s === 'string'));
        return indexedTagCodesCache;
      }
    }
  } catch {
    // ignore
  }
  indexedTagCodesCache = new Set<string>();
  return indexedTagCodesCache;
}

function persistIndexedTagCodesCache(cache: Set<string>): void {
  try {
    const trimmed = Array.from(cache).slice(-500);
    window.localStorage.setItem(TAG_CODE_INDEX_CACHE_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage quota errors
  }
}

export async function backfillTagCodeIndexes(tags: PublicTag[]): Promise<void> {
  if (tags.length === 0) return;
  const cache = getIndexedTagCodesCache();
  const candidates = tags
    .slice(0, 20)
    .map((tag) => ({ tag, code: normalizeTagCodeInput(tag.tagCode) }))
    .filter(({ code }) => code.length >= 4 && !cache.has(code));

  if (candidates.length === 0) return;

  const ts = serverTimestamp();
  const batch = writeBatch(db);
  let pendingWrites = 0;

  // Check only uncached tag codes in parallel
  const results = await Promise.allSettled(
    candidates.map(async ({ tag, code }) => {
      const existingSnap = await getDoc(doc(db, 'tagCodes', code));
      return { tag, code, exists: existingSnap.exists() };
    }),
  );

  const newlyConfirmed: string[] = [];
  for (const res of results) {
    if (res.status !== 'fulfilled') continue;
    const { tag, code, exists } = res.value;
    if (exists) {
      newlyConfirmed.push(code);
    } else {
      batch.set(doc(db, 'tagCodes', code), {
        tagCode: code,
        publicToken: tag.publicToken,
        ownerId: tag.ownerId || '',
        updatedAt: ts,
      });
      newlyConfirmed.push(code);
      pendingWrites++;
    }
  }

  if (pendingWrites > 0) {
    try {
      await batch.commit();
      newlyConfirmed.forEach((c) => cache.add(c));
      persistIndexedTagCodesCache(cache);
    } catch {
      // Non-blocking best-effort backfill
    }
  } else if (newlyConfirmed.length > 0) {
    newlyConfirmed.forEach((c) => cache.add(c));
    persistIndexedTagCodesCache(cache);
  }
}

export async function fetchAlertPublicStatus(sessionId: string): Promise<AlertPublicStatus | null> {
  const cleanId = sanitizeId(sessionId, 64);
  const path = `alertStatus/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'alertStatus', cleanId));
    return snap.exists() ? (snap.data() as AlertPublicStatus) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function dispatchFinderAlert(params: {
  tag: PublicTag;
  channel: 'message' | 'masked_call' | 'child_sos';
  lang: FinderLang;
  reason: string;
  finderNote: string;
  finderPhoneRaw?: string;
  finderFingerprint: string;
  maskedBridgeNumber?: string;
}): Promise<{ sessionId: string; status: AlertSession['status']; bridgeNumber: string }> {
  const sessionId = sanitizeId(`ses_${generatePublicToken(8)}`, 64);
  const commId = sanitizeId(`com_${generatePublicToken(8)}`, 64);
  const fp = sanitizeId(params.finderFingerprint, 64);
  const blockKey = `${params.tag.publicToken}_${fp}`;
  const phoneInfo = params.finderPhoneRaw ? maskPhoneNumber(params.finderPhoneRaw) : { masked: 'Not shared', last4: '' };
  const initialStatus = params.channel === 'child_sos' ? 'sos_dispatched' : 'whatsapp_sent';
  const bridgeNumber = params.maskedBridgeNumber || (params.channel === 'masked_call' ? generateMaskedBridgeNumber() : '');

  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.set(doc(db, 'alertSessions', sessionId), {
    sessionId,
    publicToken: params.tag.publicToken,
    tagCode: params.tag.tagCode,
    ownerId: params.tag.ownerId,
    category: params.tag.category,
    channel: params.channel,
    lang: params.lang,
    reason: clampStr(params.reason, 80),
    finderNote: clampStr(params.finderNote || '', 240),
    finderPhoneMasked: clampStr(phoneInfo.masked, 24),
    finderFingerprint: fp,
    blockKey,
    maskedBridgeNumber: clampStr(bridgeNumber, 24),
    status: initialStatus,
    ownerQuickReply: '',
    claimedByGuardian: '',
    smsFallbackTriggered: false,
    createdAt: ts,
    updatedAt: ts,
  });

  batch.set(doc(db, 'alertStatus', sessionId), {
    sessionId,
    ownerId: params.tag.ownerId,
    status: initialStatus,
    ownerQuickReply: '',
    claimedByLabel: '',
    smsFallbackTriggered: false,
    updatedAt: ts,
  });

  const commChannel: CommChannel =
    params.channel === 'child_sos'
      ? 'child_sos'
      : params.channel === 'masked_call'
        ? 'masked_call'
        : 'whatsapp';

  const deliveryState: CommDeliveryState =
    params.channel === 'masked_call' ? 'connected' : 'delivered';

  const summaryText =
    params.channel === 'child_sos'
      ? `PRIORITY CHILD SOS fanned out to all verified guardians (${params.tag.tagCode}). ${params.finderNote || 'Finder waiting at scan location.'}`
      : params.channel === 'masked_call'
        ? `OTP-verified masked bridge ${bridgeNumber} connected for ${params.tag.tagCode} (${params.reason}).`
        : `WhatsApp template alert sent for ${params.tag.tagCode}: "${params.reason}". 60s SMS fallback timer armed.`;

  batch.set(doc(db, 'simulatedComms', commId), {
    commId,
    ownerId: params.tag.ownerId,
    publicToken: params.tag.publicToken,
    sessionId,
    channel: commChannel,
    recipientLabel: params.channel === 'child_sos' ? 'All Verified Guardians (Fan-out)' : 'Tag Owner (WhatsApp Primary)',
    recipientMasked: '+91 ••••• 2190',
    summary: clampStr(summaryText, 240),
    deliveryState,
    createdAt: ts,
  });

  try {
    await batch.commit();
    return { sessionId, status: initialStatus, bridgeNumber };
  } catch (error) {
    // Surface clear blocked error if Firestore rejected due to blockRules
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission')) {
      throw new Error('BLOCKED_OR_INACTIVE');
    }
    handleFirestoreError(error, OperationType.WRITE, `alertSessions/${sessionId}`);
  }
}

export async function logSimulatedOtp(params: {
  tag: PublicTag;
  finderPhoneRaw: string;
  otpCode: string;
  purpose?: string;
}): Promise<void> {
  const commId = sanitizeId(`otp_${generatePublicToken(8)}`, 64);
  const { masked } = maskPhoneNumber(params.finderPhoneRaw);
  const label = params.purpose || 'authentic contact request';
  try {
    await setDoc(doc(db, 'simulatedComms', commId), {
      commId,
      ownerId: params.tag.ownerId,
      publicToken: params.tag.publicToken,
      sessionId: '',
      channel: 'otp',
      recipientLabel: 'Finder Mobile (OTP Verification)',
      recipientMasked: masked,
      summary: `6-digit OTP ${params.otpCode} issued to verify ${label} on ${params.tag.tagCode} (5 min TTL).`,
      deliveryState: 'sent',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal for unauthenticated OTP simulation if tag has no owner
  }
}

export async function triggerSmsFallbackEscalation(params: {
  sessionId: string;
  tag: PublicTag;
}): Promise<void> {
  const commId = sanitizeId(`sms_${generatePublicToken(8)}`, 64);
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.update(doc(db, 'alertSessions', params.sessionId), {
    status: 'sms_fallback_sent',
    smsFallbackTriggered: true,
    updatedAt: ts,
  });

  batch.update(doc(db, 'alertStatus', params.sessionId), {
    status: 'sms_fallback_sent',
    smsFallbackTriggered: true,
    updatedAt: ts,
  });

  batch.set(doc(db, 'simulatedComms', commId), {
    commId,
    ownerId: params.tag.ownerId,
    publicToken: params.tag.publicToken,
    sessionId: params.sessionId,
    channel: 'sms_fallback',
    recipientLabel: 'Tag Owner (DLT SMS Fallback)',
    recipientMasked: '+91 ••••• 2190',
    summary: `WhatsApp unacknowledged after 60s for ${params.tag.tagCode}. Priority SMS fallback dispatched automatically.`,
    deliveryState: 'fallback_triggered',
    createdAt: ts,
  });

  try {
    await batch.commit();
  } catch {
    // May already have been replied to by owner; safe to ignore race
  }
}

// =============================================================================
// OWNER DASHBOARD OPERATIONS (Authenticated & Strictly Scoped)
// =============================================================================

export async function activateUnclaimedTag(params: {
  uid: string;
  publicToken: string;
  activationPin: string;
  orgId: string;
  category: TagCategory;
  privateLabel: string;
  displayTitle: string;
  fullPlateNumber: string;
  showPlateLast4: boolean;
  ownerPhone: string;
}): Promise<void> {
  const token = sanitizeId(params.publicToken, 40);
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  const last4 =
    params.category === 'vehicle' && params.showPlateLast4
      ? params.fullPlateNumber.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase()
      : '';

  // Child tags strictly enforce zero-PII public title!
  const safePublicTitle =
    params.category === 'child'
      ? 'Verified Child Safety Tag'
      : clampStr(params.displayTitle || 'Registered Vehicle', 80);

  batch.update(doc(db, 'tagPrivate', token), {
    ownerId: params.uid,
    activationPin: clampStr(params.activationPin, 12),
    privateLabel: clampStr(params.privateLabel || safePublicTitle, 80),
    fullPlateNumber: params.category === 'vehicle' ? clampStr(params.fullPlateNumber, 24) : '',
    ownerPhone: clampStr(params.ownerPhone || '+91 98450 22190', 24),
    quietHoursEnabled: params.category === 'vehicle',
    quietHoursStart: '22:30',
    quietHoursEnd: '06:30',
    showPlateLast4: params.category === 'vehicle' ? params.showPlateLast4 : false,
    updatedAt: ts,
  });

  batch.update(doc(db, 'publicTags', token), {
    ownerId: params.uid,
    status: 'active',
    displayTitle: safePublicTitle,
    vehiclePlateLast4: last4,
    quietHoursActive: false,
    hasVerifiedGuardians: true,
    renewalExpiresAt: addDaysIso(365),
    updatedAt: ts,
  });

  if (params.orgId) {
    batch.update(doc(db, 'orgRoster', token), {
      status: 'active',
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission')) {
      throw new Error('INVALID_PIN_OR_ALREADY_CLAIMED');
    }
    handleFirestoreError(error, OperationType.UPDATE, `publicTags/${token}`);
  }
}

export async function updateTagConfiguration(params: {
  publicTag: PublicTag;
  privateTag: PrivateTag;
  status: TagStatus;
  displayTitle: string;
  privateLabel: string;
  fullPlateNumber: string;
  showPlateLast4: boolean;
  lostModeNote: string;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  quietHoursActive: boolean;
  ownerPhone: string;
}): Promise<void> {
  const token = params.publicTag.publicToken;
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  const last4 =
    params.publicTag.category === 'vehicle' && params.showPlateLast4
      ? params.fullPlateNumber.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase()
      : '';

  const safeTitle =
    params.publicTag.category === 'child'
      ? 'Verified Child Safety Tag'
      : clampStr(params.displayTitle || params.publicTag.displayTitle, 80);

  batch.update(doc(db, 'publicTags', token), {
    status: params.status,
    displayTitle: safeTitle,
    vehiclePlateLast4: last4,
    lostModeNote: clampStr(params.lostModeNote, 180),
    quietHoursActive: params.publicTag.category === 'child' ? false : params.quietHoursActive,
    updatedAt: ts,
  });

  batch.update(doc(db, 'tagPrivate', token), {
    privateLabel: clampStr(params.privateLabel || safeTitle, 80),
    fullPlateNumber: params.publicTag.category === 'vehicle' ? clampStr(params.fullPlateNumber, 24) : '',
    ownerPhone: clampStr(params.ownerPhone, 24),
    quietHoursEnabled: params.quietHoursEnabled,
    quietHoursStart: clampStr(params.quietHoursStart, 8),
    quietHoursEnd: clampStr(params.quietHoursEnd, 8),
    showPlateLast4: params.publicTag.category === 'vehicle' ? params.showPlateLast4 : false,
    updatedAt: ts,
  });

  if (params.publicTag.orgId) {
    batch.update(doc(db, 'orgRoster', token), {
      status: params.status,
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicTags/${token}`);
  }
}

export async function renewTagSubscription(tag: PublicTag): Promise<void> {
  const batch = writeBatch(db);
  const ts = serverTimestamp();
  const nextExpiry = addDaysIso(365);

  batch.update(doc(db, 'publicTags', tag.publicToken), {
    status: 'active',
    renewalExpiresAt: nextExpiry,
    updatedAt: ts,
  });

  if (tag.orgId) {
    batch.update(doc(db, 'orgRoster', tag.publicToken), {
      status: 'active',
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicTags/${tag.publicToken}`);
  }
}

export async function addFamilyGuardian(params: {
  ownerId: string;
  tagToken: string;
  name: string;
  relationship: string;
  phoneRaw: string;
  priority: number;
}): Promise<void> {
  const guardianId = sanitizeId(`grd_${generatePublicToken(8)}`, 64);
  const { masked, last4 } = maskPhoneNumber(params.phoneRaw);
  const ts = serverTimestamp();
  try {
    await setDoc(doc(db, 'guardians', guardianId), {
      guardianId,
      ownerId: params.ownerId,
      tagToken: clampStr(params.tagToken, 40),
      name: clampStr(params.name, 60),
      relationship: clampStr(params.relationship, 40),
      maskedPhone: masked,
      phoneLast4: last4,
      consentStatus: 'pending' as GuardianConsentStatus,
      priority: Math.max(1, Math.min(4, params.priority)),
      createdAt: ts,
      updatedAt: ts,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `guardians/${guardianId}`);
  }
}

export async function setGuardianConsentStatus(
  guardianId: string,
  consentStatus: GuardianConsentStatus,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'guardians', guardianId), {
      consentStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `guardians/${guardianId}`);
  }
}

export async function removeFamilyGuardian(guardianId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'guardians', guardianId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `guardians/${guardianId}`);
  }
}

export async function sendOwnerQuickReply(session: AlertSession, replyText: string): Promise<void> {
  const cleanReply = clampStr(replyText, 160);
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.update(doc(db, 'alertSessions', session.sessionId), {
    status: 'owner_replied',
    ownerQuickReply: cleanReply,
    updatedAt: ts,
  });

  batch.update(doc(db, 'alertStatus', session.sessionId), {
    status: 'owner_replied',
    ownerQuickReply: cleanReply,
    updatedAt: ts,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `alertSessions/${session.sessionId}`);
  }
}

export async function claimChildSosSession(
  session: AlertSession,
  guardianLabel: string,
): Promise<void> {
  const label = clampStr(guardianLabel, 60);
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.update(doc(db, 'alertSessions', session.sessionId), {
    status: 'guardian_claimed',
    claimedByGuardian: label,
    ownerQuickReply: `${label} is on the way and coordinating now.`,
    updatedAt: ts,
  });

  batch.update(doc(db, 'alertStatus', session.sessionId), {
    status: 'guardian_claimed',
    claimedByLabel: label,
    ownerQuickReply: `${label} is on the way and coordinating now.`,
    updatedAt: ts,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `alertSessions/${session.sessionId}`);
  }
}

export async function resolveAlertSession(session: AlertSession): Promise<void> {
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.update(doc(db, 'alertSessions', session.sessionId), {
    status: 'resolved',
    updatedAt: ts,
  });

  batch.update(doc(db, 'alertStatus', session.sessionId), {
    status: 'resolved',
    updatedAt: ts,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `alertSessions/${session.sessionId}`);
  }
}

export async function blockFinderAndReportAbuse(params: {
  session: AlertSession;
  reason: string;
  notes: string;
}): Promise<void> {
  const { session } = params;
  const blockKey = `${session.publicToken}_${session.finderFingerprint}`;
  const reportId = sanitizeId(`rep_${generatePublicToken(8)}`, 64);
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.set(doc(db, 'blockRules', blockKey), {
    blockKey,
    scope: 'tag',
    publicToken: session.publicToken,
    finderFingerprint: session.finderFingerprint,
    ownerId: session.ownerId,
    reason: clampStr(params.reason, 120),
    active: true,
    createdAt: ts,
  });

  batch.set(doc(db, 'abuseReports', reportId), {
    reportId,
    ownerId: session.ownerId,
    publicToken: session.publicToken,
    tagCode: session.tagCode,
    sessionId: session.sessionId,
    finderFingerprint: session.finderFingerprint,
    reason: clampStr(params.reason, 80),
    notes: clampStr(params.notes, 300),
    status: 'open',
    adminAction: '',
    createdAt: ts,
    updatedAt: ts,
  });

  batch.update(doc(db, 'alertSessions', session.sessionId), {
    status: 'blocked',
    updatedAt: ts,
  });

  batch.update(doc(db, 'alertStatus', session.sessionId), {
    status: 'blocked',
    updatedAt: ts,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `blockRules/${blockKey}`);
  }
}

// =============================================================================
// B2B ORG ADMIN & SUPER ADMIN OPERATIONS
// =============================================================================

export async function createPartnerOrganisation(params: {
  name: string;
  orgType: OrgType;
  city: string;
  contactName: string;
  adminUid: string;
  adminEmail?: string;
  planTier: PlanTier;
}): Promise<string> {
  const orgId = sanitizeId(`org_${generatePublicToken(6).toLowerCase()}`, 64);
  const ts = serverTimestamp();
  const normalizedAdminEmail = clampStr((params.adminEmail || '').trim().toLowerCase(), 120);
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'organisations', orgId), {
      orgId,
      name: clampStr(params.name, 100),
      orgType: params.orgType,
      city: clampStr(params.city, 60),
      contactName: clampStr(params.contactName, 80),
      adminUid: params.adminUid,
      adminEmail: normalizedAdminEmail,
      adminEmails: normalizedAdminEmail ? [normalizedAdminEmail] : [],
      planTier: params.planTier,
      createdAt: ts,
      updatedAt: ts,
    });
    if (normalizedAdminEmail && !isSuperAdminEmail(normalizedAdminEmail)) {
      const key = emailToKey(normalizedAdminEmail);
      const raRef = doc(db, 'roleAssignments', key);
      const existingRa = await getDoc(raRef);
      const prevOrgs = existingRa.exists()
        ? resolveOrgsFromAssignment(existingRa.data() as RoleAssignment)
        : [];
      const nextOrgs = Array.from(new Set([...prevOrgs, orgId])).slice(0, 20);
      const prevOverride: PersonaOverride = existingRa.exists()
        ? ((existingRa.data() as RoleAssignment).personaOverride || 'auto')
        : 'auto';
      batch.set(raRef, {
        emailKey: key,
        email: normalizedAdminEmail,
        accountRole: 'org_admin',
        orgId: nextOrgs[0] || orgId,
        managedOrgIds: nextOrgs,
        personaOverride: prevOverride,
        assignedByUid: params.adminUid,
        note: clampStr(`Assigned B2B admin for ${params.name}`, 160),
        updatedAt: ts,
      });
    }
    await batch.commit();
    return orgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `organisations/${orgId}`);
  }
}

export async function fetchAllUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs
      .map((d) => d.data() as UserProfile)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchRoleAssignments(): Promise<RoleAssignment[]> {
  try {
    const snap = await getDocs(query(collection(db, 'roleAssignments'), limit(100)));
    return snap.docs
      .map((d) => d.data() as RoleAssignment)
      .sort((a, b) => (b.updatedAt?.toMillis() ?? 0) - (a.updatedAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'roleAssignments');
  }
}

function resolveOrgsFromAssignment(ra: Partial<RoleAssignment> | undefined): string[] {
  if (!ra) return [];
  const raw: string[] = [];
  if (Array.isArray(ra.managedOrgIds)) {
    for (const id of ra.managedOrgIds) {
      if (typeof id === 'string' && id.trim()) raw.push(id.trim());
    }
  }
  if (ra.orgId && ra.orgId.trim()) raw.push(ra.orgId.trim());
  return Array.from(new Set(raw)).slice(0, 20);
}

export function resolveOrgAdminEmails(org: Organisation): string[] {
  const raw: string[] = [];
  if (Array.isArray(org.adminEmails)) {
    for (const em of org.adminEmails) {
      if (typeof em === 'string' && em.trim()) raw.push(em.trim().toLowerCase());
    }
  }
  if (org.adminEmail && org.adminEmail.trim()) {
    raw.push(org.adminEmail.trim().toLowerCase());
  }
  return Array.from(new Set(raw)).slice(0, 25);
}

export function resolveUserManagedOrgIds(
  email: string,
  profile: UserProfile | undefined,
  assignment: RoleAssignment | undefined,
  organisations: Organisation[],
): string[] {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || isSuperAdminEmail(cleanEmail)) return [];
  const ids = new Set<string>();
  const validOrgIds = new Set(organisations.map((o) => o.orgId));

  // If explicit roleAssignment exists with managedOrgIds array, treat it as source of truth
  // together with any organisations explicitly listing this user's email.
  if (assignment) {
    for (const id of resolveOrgsFromAssignment(assignment)) {
      if (validOrgIds.size === 0 || validOrgIds.has(id)) ids.add(id);
    }
  } else if (profile?.accountRole === 'org_admin' && profile.orgId) {
    if (validOrgIds.size === 0 || validOrgIds.has(profile.orgId)) ids.add(profile.orgId);
  }

  for (const org of organisations) {
    const emails = resolveOrgAdminEmails(org);
    if (emails.includes(cleanEmail)) {
      ids.add(org.orgId);
    } else if (profile?.uid && org.adminUid === profile.uid && !isSuperAdminEmail(cleanEmail)) {
      // Only honor adminUid match when email isn't explicitly removed via roleAssignment
      if (!assignment || assignment.accountRole === 'org_admin') {
        ids.add(org.orgId);
      }
    }
  }

  return Array.from(ids).slice(0, 20);
}

export async function fetchUserRoleAssignmentByEmail(
  email: string,
): Promise<RoleAssignment | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  try {
    const snap = await getDocs(
      query(collection(db, 'roleAssignments'), where('email', '==', normalized), limit(1)),
    );
    if (snap.empty) return null;
    return snap.docs[0].data() as RoleAssignment;
  } catch {
    return null;
  }
}

export async function updateUserPersonaAndB2bAccess(params: {
  adminUid: string;
  targetEmail: string;
  targetUid?: string;
  managedOrgIds: string[];
  personaOverride: PersonaOverride;
  note?: string;
  allOrganisations: Organisation[];
  previousOrgIds?: string[];
}): Promise<void> {
  const email = clampStr(params.targetEmail.trim().toLowerCase(), 120);
  if (!email || !email.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  if (isSuperAdminEmail(email)) {
    throw new Error('Super Admin role is permanently locked to mahishika.digital@gmail.com.');
  }

  const emailKey = emailToKey(email);
  const validOrgIds = new Set(params.allOrganisations.map((o) => o.orgId));
  const nextOrgIds = Array.from(
    new Set(params.managedOrgIds.map((id) => id.trim()).filter((id) => id && validOrgIds.has(id))),
  ).slice(0, 20);
  const prevOrgIdSet = new Set(
    (params.previousOrgIds || []).map((id) => id.trim()).filter((id) => id && validOrgIds.has(id)),
  );
  const nextOrgIdSet = new Set(nextOrgIds);

  const nextAccountRole: 'owner' | 'org_admin' = nextOrgIds.length > 0 ? 'org_admin' : 'owner';
  const primaryOrgId = nextOrgIds[0] || '';
  const ts = serverTimestamp();
  const batch = writeBatch(db);

  batch.set(doc(db, 'roleAssignments', emailKey), {
    emailKey,
    email,
    accountRole: nextAccountRole,
    orgId: primaryOrgId,
    managedOrgIds: nextOrgIds,
    personaOverride: params.personaOverride,
    assignedByUid: params.adminUid,
    note: clampStr(
      params.note ??
        (nextOrgIds.length > 0
          ? `Personal access locked · B2B Admin (${nextOrgIds.length} org${nextOrgIds.length === 1 ? '' : 's'})`
          : 'Personal Owner / Family Access (Locked)'),
      160,
    ),
    updatedAt: ts,
  });

  if (params.targetUid) {
    batch.update(doc(db, 'users', params.targetUid), {
      accountRole: nextAccountRole,
      orgId: primaryOrgId,
      updatedAt: ts,
    });
  }

  // Sync adminEmails + legacy adminEmail on every affected organisation
  for (const org of params.allOrganisations) {
    const existingEmails = resolveOrgAdminEmails(org);
    const shouldBeAdmin = nextOrgIdSet.has(org.orgId);
    const wasAdmin = existingEmails.includes(email) || prevOrgIdSet.has(org.orgId);

    if (shouldBeAdmin && !existingEmails.includes(email)) {
      const updatedEmails = Array.from(new Set([...existingEmails, email])).slice(0, 25);
      const nextPrimaryEmail = org.adminEmail?.trim() ? org.adminEmail.trim().toLowerCase() : email;
      batch.update(doc(db, 'organisations', org.orgId), {
        adminEmail: clampStr(nextPrimaryEmail, 120),
        adminEmails: updatedEmails,
        ...(!org.adminEmail?.trim() && params.targetUid ? { adminUid: params.targetUid } : {}),
        updatedAt: ts,
      });
    } else if (!shouldBeAdmin && (wasAdmin || (params.targetUid && org.adminUid === params.targetUid))) {
      const remainingEmails = existingEmails.filter((em) => em !== email);
      const legacyMatches =
        org.adminEmail?.trim().toLowerCase() === email ||
        Boolean(params.targetUid && org.adminUid === params.targetUid);
      const nextPrimaryEmail = legacyMatches
        ? remainingEmails[0] || ''
        : (org.adminEmail || '').trim().toLowerCase();
      batch.update(doc(db, 'organisations', org.orgId), {
        adminEmail: clampStr(nextPrimaryEmail, 120),
        adminEmails: remainingEmails,
        ...(legacyMatches ? { adminUid: params.adminUid } : {}),
        updatedAt: ts,
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `roleAssignments/${emailKey}`);
  }
}

export async function assignUserRoleByAdmin(params: {
  adminUid: string;
  targetEmail: string;
  targetUid?: string;
  accountRole: 'owner' | 'org_admin';
  orgId: string;
  note?: string;
  previousOrgId?: string;
}): Promise<void> {
  const email = clampStr(params.targetEmail.trim().toLowerCase(), 120);
  if (!email || !email.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  if (isSuperAdminEmail(email)) {
    throw new Error('Super Admin role is permanently locked to mahishika.digital@gmail.com.');
  }
  const emailKey = emailToKey(email);
  const nextOrgId = params.accountRole === 'org_admin' ? clampStr(params.orgId, 64) : '';
  const ts = serverTimestamp();
  const batch = writeBatch(db);

  batch.set(doc(db, 'roleAssignments', emailKey), {
    emailKey,
    email,
    accountRole: params.accountRole,
    orgId: nextOrgId,
    managedOrgIds: nextOrgId ? [nextOrgId] : [],
    personaOverride: 'auto',
    assignedByUid: params.adminUid,
    note: clampStr(
      params.note ||
        (params.accountRole === 'org_admin' ? 'Assigned B2B Partner Admin' : 'Single Owner Access'),
      160,
    ),
    updatedAt: ts,
  });

  if (params.targetUid) {
    batch.update(doc(db, 'users', params.targetUid), {
      accountRole: params.accountRole,
      orgId: nextOrgId,
      updatedAt: ts,
    });
  }

  if (params.accountRole === 'org_admin' && nextOrgId) {
    let nextEmails = [email];
    try {
      const orgSnap = await getDoc(doc(db, 'organisations', nextOrgId));
      if (orgSnap.exists()) {
        nextEmails = Array.from(
          new Set([...resolveOrgAdminEmails(orgSnap.data() as Organisation), email]),
        ).slice(0, 25);
      }
    } catch {
      // Fall back to single email array
    }
    batch.update(doc(db, 'organisations', nextOrgId), {
      adminEmail: email,
      adminEmails: nextEmails,
      ...(params.targetUid ? { adminUid: params.targetUid } : {}),
      updatedAt: ts,
    });
  }

  // Always revoke stale org access when moving a user from Org A -> Org B OR Org A -> Owner
  if (params.previousOrgId && params.previousOrgId !== nextOrgId) {
    try {
      const prevSnap = await getDoc(doc(db, 'organisations', params.previousOrgId));
      if (prevSnap.exists()) {
        const prevOrg = prevSnap.data() as Organisation;
        const remaining = resolveOrgAdminEmails(prevOrg).filter((em) => em !== email);
        if (
          prevOrg.adminEmail?.toLowerCase() === email ||
          remaining.length !== resolveOrgAdminEmails(prevOrg).length ||
          (params.targetUid && prevOrg.adminUid === params.targetUid)
        ) {
          batch.update(doc(db, 'organisations', params.previousOrgId), {
            adminEmail: remaining[0] || '',
            adminEmails: remaining,
            adminUid: params.adminUid,
            updatedAt: ts,
          });
        }
      }
    } catch {
      // Ignore optional previous org cleanup errors
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `roleAssignments/${emailKey}`);
  }
}

export async function deleteRoleAssignmentByAdmin(
  emailKey: string,
  targetEmail?: string,
  organisations?: Organisation[],
  adminUid?: string,
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'roleAssignments', sanitizeId(emailKey, 128)));
    if (targetEmail && organisations && organisations.length > 0) {
      const cleanEmail = targetEmail.trim().toLowerCase();
      const ts = serverTimestamp();
      for (const org of organisations) {
        const existingEmails = resolveOrgAdminEmails(org);
        if (existingEmails.includes(cleanEmail) || org.adminEmail?.toLowerCase() === cleanEmail) {
          const remaining = existingEmails.filter((em) => em !== cleanEmail);
          batch.update(doc(db, 'organisations', org.orgId), {
            adminEmail: remaining[0] || '',
            adminEmails: remaining,
            ...(org.adminEmail?.toLowerCase() === cleanEmail && adminUid ? { adminUid } : {}),
            updatedAt: ts,
          });
        }
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `roleAssignments/${emailKey}`);
  }
}

export interface GeneratedTagExportRow {
  tagCode: string;
  publicToken: string;
  activationPin: string;
  category: TagCategory;
  unitAlias: string;
}

export async function generateNonSequentialTagBatch(params: {
  createdByUid: string;
  category: TagCategory;
  quantity: number;
  orgId: string;
  orgName: string;
  aliasPrefix: string;
}): Promise<{ batchCode: string; rows: GeneratedTagExportRow[] }> {
  const qty = Math.max(1, Math.min(25, Math.floor(params.quantity)));
  const batchId = sanitizeId(`batch_${generatePublicToken(6).toLowerCase()}`, 64);
  const batchRand = new Uint32Array(1);
  crypto.getRandomValues(batchRand);
  const batchCode = `${params.category === 'vehicle' ? 'VEH' : 'CHD'}-${new Date().getFullYear()}-${String(
    100 + (batchRand[0] % 900),
  )}`;

  const batch = writeBatch(db);
  const ts = serverTimestamp();
  const rows: GeneratedTagExportRow[] = [];

  batch.set(doc(db, 'tagBatches', batchId), {
    batchId,
    batchCode,
    category: params.category,
    quantity: qty,
    orgId: clampStr(params.orgId, 64),
    orgName: clampStr(params.orgName || 'Direct Retail D2C', 100),
    createdByUid: params.createdByUid,
    createdAt: ts,
  });

  const reservedCodes = new Set<string>();
  for (let i = 1; i <= qty; i++) {
    const publicToken = generatePublicToken(10);
    const tagCode = await allocateUniqueTagCode(params.category, reservedCodes);
    const activationPin = generatePin();
    const unitAlias = params.orgId
      ? clampStr(`${params.aliasPrefix || (params.category === 'vehicle' ? 'Unit' : 'Student')} ${String(i).padStart(2, '0')}`, 60)
      : '';

    batch.set(doc(db, 'publicTags', publicToken), {
      publicToken,
      tagCode,
      category: params.category,
      status: 'unactivated',
      ownerId: '',
      orgId: clampStr(params.orgId, 64),
      batchId,
      displayTitle: params.category === 'child' ? 'Verified Child Safety Tag' : 'Unactivated Vehicle Tag',
      vehiclePlateLast4: '',
      lostModeNote: '',
      quietHoursActive: false,
      hasVerifiedGuardians: false,
      renewalExpiresAt: addDaysIso(365),
      updatedAt: ts,
    });

    batch.set(doc(db, 'tagPrivate', publicToken), {
      publicToken,
      ownerId: '',
      orgId: clampStr(params.orgId, 64),
      activationPin,
      privateLabel: 'Unclaimed Sticker',
      fullPlateNumber: '',
      ownerPhone: '',
      quietHoursEnabled: false,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      showPlateLast4: params.category === 'vehicle',
      unitAlias,
      createdAt: ts,
      updatedAt: ts,
    });

    batch.set(doc(db, 'tagCodes', tagCode), {
      tagCode,
      publicToken,
      ownerId: '',
      updatedAt: ts,
    });

    if (params.orgId) {
      batch.set(doc(db, 'orgRoster', publicToken), {
        publicToken,
        tagCode,
        batchId,
        orgId: clampStr(params.orgId, 64),
        category: params.category,
        unitAlias,
        status: 'unactivated',
        reminderSentCount: 0,
        lastReminderAt: '',
        updatedAt: ts,
      });
    }

    rows.push({ tagCode, publicToken, activationPin, category: params.category, unitAlias });
  }

  try {
    await batch.commit();
    return { batchCode, rows };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tagBatches/${batchId}`);
  }
}

export async function updateOrgRosterUnitAlias(
  publicToken: string,
  unitAlias: string,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'orgRoster', publicToken), {
      unitAlias: clampStr(unitAlias, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orgRoster/${publicToken}`);
  }
}

export async function recordOrgDistributionReminder(entry: OrgRosterEntry): Promise<void> {
  try {
    await updateDoc(doc(db, 'orgRoster', entry.publicToken), {
      reminderSentCount: Math.min(100, (entry.reminderSentCount || 0) + 1),
      lastReminderAt: new Date().toISOString().slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orgRoster/${entry.publicToken}`);
  }
}

export async function moderateAbuseReport(params: {
  report: AbuseReport;
  status: AbuseReportStatus;
  adminAction: string;
  applyGlobalBlock: boolean;
  adminUid: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.update(doc(db, 'abuseReports', params.report.reportId), {
    status: params.status,
    adminAction: clampStr(params.adminAction, 160),
    updatedAt: ts,
  });

  if (params.applyGlobalBlock) {
    const globalKey = `global_${params.report.finderFingerprint}`;
    batch.set(doc(db, 'blockRules', globalKey), {
      blockKey: globalKey,
      scope: 'global',
      publicToken: '',
      finderFingerprint: params.report.finderFingerprint,
      ownerId: params.adminUid,
      reason: clampStr(`Global ban: ${params.report.reason}`, 120),
      active: true,
      createdAt: ts,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `abuseReports/${params.report.reportId}`);
  }
}

export async function adminUpdateTagStatus(
  tag: PublicTag,
  nextStatus: TagStatus,
): Promise<void> {
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.update(doc(db, 'publicTags', tag.publicToken), {
    status: nextStatus,
    updatedAt: ts,
  });

  if (tag.orgId) {
    batch.update(doc(db, 'orgRoster', tag.publicToken), {
      status: nextStatus,
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicTags/${tag.publicToken}`);
  }
}

export async function removeBlockRule(blockKey: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'blockRules', blockKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `blockRules/${blockKey}`);
  }
}

// =============================================================================
// SCOPED READ QUERIES (Always Auth-Gated & Bounded)
// =============================================================================

export async function fetchOwnerTags(uid: string): Promise<{
  publicTags: PublicTag[];
  privateMap: Record<string, PrivateTag>;
}> {
  try {
    const [pubSnap, privSnap] = await Promise.all([
      getDocs(query(collection(db, 'publicTags'), where('ownerId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'tagPrivate'), where('ownerId', '==', uid), limit(50))),
    ]);
    const publicTags = pubSnap.docs.map((d) => d.data() as PublicTag);
    const privateMap: Record<string, PrivateTag> = {};
    privSnap.docs.forEach((d) => {
      const data = d.data() as PrivateTag;
      privateMap[data.publicToken] = data;
    });
    return { publicTags, privateMap };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicTags');
  }
}

export async function fetchAllAdminTags(): Promise<{
  publicTags: PublicTag[];
  privateMap: Record<string, PrivateTag>;
}> {
  try {
    const [pubSnap, privSnap] = await Promise.all([
      getDocs(query(collection(db, 'publicTags'), limit(100))),
      getDocs(query(collection(db, 'tagPrivate'), limit(100))),
    ]);
    const publicTags = pubSnap.docs.map((d) => d.data() as PublicTag);
    const privateMap: Record<string, PrivateTag> = {};
    privSnap.docs.forEach((d) => {
      const data = d.data() as PrivateTag;
      privateMap[data.publicToken] = data;
    });
    return { publicTags, privateMap };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicTags');
  }
}

export async function fetchOrgPublicTags(orgId: string): Promise<PublicTag[]> {
  if (!orgId) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'publicTags'), where('orgId', '==', orgId), limit(50)),
    );
    return snap.docs.map((d) => d.data() as PublicTag);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicTags');
  }
}

export async function fetchOwnerGuardians(uid: string): Promise<Guardian[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'guardians'), where('ownerId', '==', uid), limit(20)),
    );
    return snap.docs
      .map((d) => d.data() as Guardian)
      .sort((a, b) => a.priority - b.priority);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'guardians');
  }
}

export async function fetchAllGuardiansForAdmin(): Promise<Guardian[]> {
  try {
    const snap = await getDocs(query(collection(db, 'guardians'), limit(500)));
    return snap.docs.map((d) => d.data() as Guardian);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'guardians');
  }
}

export async function fetchAlertSessions(uid: string, isAdmin: boolean): Promise<AlertSession[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'alertSessions'), orderBy('createdAt', 'desc'), limit(50))
      : query(collection(db, 'alertSessions'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AlertSession)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'alertSessions');
  }
}

export async function fetchSimulatedComms(uid: string, isAdmin: boolean): Promise<SimulatedComm[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'simulatedComms'), orderBy('createdAt', 'desc'), limit(40))
      : query(collection(db, 'simulatedComms'), where('ownerId', '==', uid), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as SimulatedComm)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'simulatedComms');
  }
}

export async function fetchOrganisations(
  uid: string,
  isAdmin: boolean,
  userEmail?: string | null,
  assignedOrgId?: string,
  assignedOrgIds?: string[],
): Promise<Organisation[]> {
  try {
    if (isAdmin) {
      const snap = await getDocs(query(collection(db, 'organisations'), limit(50)));
      return snap.docs.map((d) => d.data() as Organisation);
    }

    const byId = new Map<string, Organisation>();
    const normalizedEmail = (userEmail || '').trim().toLowerCase();

    const queries = [
      getDocs(query(collection(db, 'organisations'), where('adminUid', '==', uid), limit(20))),
    ];
    if (normalizedEmail) {
      queries.push(
        getDocs(
          query(collection(db, 'organisations'), where('adminEmail', '==', normalizedEmail), limit(20)),
        ),
        getDocs(
          query(
            collection(db, 'organisations'),
            where('adminEmails', 'array-contains', normalizedEmail),
            limit(20),
          ),
        ),
      );
    }

    const results = await Promise.allSettled(queries);
    for (const res of results) {
      if (res.status === 'fulfilled') {
        res.value.docs.forEach((d) => {
          const org = d.data() as Organisation;
          byId.set(org.orgId, org);
        });
      }
    }

    const candidateIds = Array.from(
      new Set([assignedOrgId, ...(assignedOrgIds || [])].filter((id): id is string => Boolean(id))),
    );
    await Promise.allSettled(
      candidateIds
        .filter((id) => !byId.has(id))
        .map(async (id) => {
          const directSnap = await getDoc(doc(db, 'organisations', id));
          if (directSnap.exists()) {
            const org = directSnap.data() as Organisation;
            byId.set(org.orgId, org);
          }
        }),
    );

    return Array.from(byId.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'organisations');
  }
}

export async function fetchTagBatches(orgId?: string, isAdmin?: boolean): Promise<TagBatch[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'tagBatches'), limit(50))
      : query(collection(db, 'tagBatches'), where('orgId', '==', orgId || ''), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as TagBatch)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tagBatches');
  }
}

export async function fetchOrgRoster(orgId: string, isAdmin: boolean): Promise<OrgRosterEntry[]> {
  try {
    const q = isAdmin && !orgId
      ? query(collection(db, 'orgRoster'), limit(100))
      : query(collection(db, 'orgRoster'), where('orgId', '==', orgId), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as OrgRosterEntry);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orgRoster');
  }
}

export async function fetchAbuseReports(uid: string, isAdmin: boolean): Promise<AbuseReport[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'abuseReports'), limit(50))
      : query(collection(db, 'abuseReports'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as AbuseReport)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'abuseReports');
  }
}

export async function fetchBlockRules(uid: string, isAdmin: boolean): Promise<BlockRule[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'blockRules'), limit(50))
      : query(collection(db, 'blockRules'), where('ownerId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as BlockRule);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'blockRules');
  }
}

export const TAG_PACK_CATALOG: Record<
  TagPackType,
  {
    id: TagPackType;
    name: string;
    priceInr: number;
    categories: TagCategory[];
    summary: string;
    highlights: string[];
  }
> = {
  vehicle_single: {
    id: 'vehicle_single',
    name: 'Vehicle Safety Tag',
    priceInr: 299,
    categories: ['vehicle'],
    summary: 'For cars, SUVs & two-wheelers · 1-year active plan',
    highlights: [
      'Weatherproof windshield QR sticker',
      'Instant WhatsApp alerts + 60s SMS fallback',
      'OTP-verified masked call bridge',
    ],
  },
  child_single: {
    id: 'child_single',
    name: 'Child Safety Tag',
    priceInr: 349,
    categories: ['child'],
    summary: 'For school bags & ID lanyards · 1-year active plan',
    highlights: [
      'Strict zero-PII scan screen (no name/photo/school)',
      'Simultaneous SOS fan-out to 4 guardians',
      'Always-pinned 112 & 1098 Indian helplines',
    ],
  },
  family_combo: {
    id: 'family_combo',
    name: 'Family Safety Combo',
    priceInr: 549,
    categories: ['vehicle', 'child'],
    summary: '1 Vehicle Tag + 1 Child Tag · Save ₹99',
    highlights: [
      'Covers both family vehicle and school backpack',
      'Unified Family Account & Guardian roster',
      'Both tags issued ready for 2-minute activation',
    ],
  },
};

export async function purchasePaidTagPack(params: {
  uid: string;
  buyerName: string;
  buyerPhoneRaw: string;
  deliveryCity: string;
  packType: TagPackType;
  paymentMethod: PaymentMethod;
  paymentRef?: string;
  amountOverrideInr?: number;
}): Promise<{
  orderId: string;
  paymentRef: string;
  amountInr: number;
  issuedTags: IssuedPaidTagSummary[];
}> {
  const pack = TAG_PACK_CATALOG[params.packType];
  const chargedAmount =
    typeof params.amountOverrideInr === 'number' &&
    Number.isFinite(params.amountOverrideInr) &&
    params.amountOverrideInr >= 0 &&
    params.amountOverrideInr <= 10000
      ? Math.round(params.amountOverrideInr)
      : pack.priceInr;
  const orderId = sanitizeId(`ord_${generatePublicToken(8).toLowerCase()}`, 64);
  const payRand = new Uint32Array(1);
  crypto.getRandomValues(payRand);
  const paymentRef = clampStr(
    params.paymentRef || `PAY-${100000 + (payRand[0] % 900000)}`,
    40,
  );
  const { masked: phoneMasked } = maskPhoneNumber(params.buyerPhoneRaw);
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  const issuedTags: IssuedPaidTagSummary[] = [];
  const reservedCodes = new Set<string>();

  for (const cat of pack.categories) {
    const publicToken = generatePublicToken(10);
    const tagCode = await allocateUniqueTagCode(cat, reservedCodes);
    const activationPin = generatePin();

    batch.set(doc(db, 'publicTags', publicToken), {
      publicToken,
      tagCode,
      category: cat,
      status: 'unactivated',
      ownerId: params.uid,
      orgId: '',
      batchId: orderId,
      displayTitle: cat === 'child' ? 'Verified Child Safety Tag' : 'Unactivated Vehicle Tag',
      vehiclePlateLast4: '',
      lostModeNote: '',
      quietHoursActive: false,
      hasVerifiedGuardians: false,
      renewalExpiresAt: addDaysIso(365),
      updatedAt: ts,
    });

    batch.set(doc(db, 'tagPrivate', publicToken), {
      publicToken,
      ownerId: params.uid,
      orgId: '',
      activationPin,
      privateLabel: cat === 'child' ? 'Paid Child Tag (Pending Activation)' : 'Paid Vehicle Tag (Pending Activation)',
      fullPlateNumber: '',
      ownerPhone: clampStr(params.buyerPhoneRaw || '+91 98450 22190', 24),
      quietHoursEnabled: cat === 'vehicle',
      quietHoursStart: '22:30',
      quietHoursEnd: '06:30',
      showPlateLast4: cat === 'vehicle',
      unitAlias: '',
      createdAt: ts,
      updatedAt: ts,
    });

    batch.set(doc(db, 'tagCodes', tagCode), {
      tagCode,
      publicToken,
      ownerId: params.uid,
      updatedAt: ts,
    });

    issuedTags.push({ publicToken, tagCode, activationPin, category: cat });
  }

  batch.set(doc(db, 'orders', orderId), {
    orderId,
    buyerUid: params.uid,
    buyerName: clampStr(params.buyerName || 'QR Scan Customer', 80),
    buyerPhoneMasked: phoneMasked,
    deliveryCity: clampStr(params.deliveryCity || 'Bengaluru', 60),
    packType: params.packType,
    quantity: pack.categories.length,
    amountInr: chargedAmount,
    paymentMethod: params.paymentMethod,
    paymentRef,
    status: 'paid',
    issuedTokens: issuedTags.map((t) => t.publicToken),
    createdAt: ts,
  });

  try {
    await batch.commit();
    return {
      orderId,
      paymentRef,
      amountInr: chargedAmount,
      issuedTags,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `orders/${orderId}`);
  }
}

export async function fetchOrders(uid: string, isAdmin: boolean): Promise<TagOrder[]> {
  try {
    const q = isAdmin
      ? query(collection(db, 'orders'), limit(60))
      : query(collection(db, 'orders'), where('buyerUid', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as TagOrder)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}

export function downloadCsvFile(filename: string, headers: string[], rows: string[][]): void {
  const escape = (cell: string) => {
    const raw = String(cell ?? '');
    // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// =============================================================================
// SUPPORT TAG LOOKUP: SERVER-BACKED PAGINATION, COUNTS, EXPORT & BULK ACTIONS
// =============================================================================

export type TagLookupSortField =
  | 'updatedAt'
  | 'tagCode'
  | 'status'
  | 'renewalExpiresAt'
  | 'category'
  | 'orgId';

export type TagLookupSortDir = 'asc' | 'desc';
export type TagLookupSourceFilter = 'all' | 'retail' | 'b2b';
export type TagLookupExpiryFilter = 'all' | 'expiring_30d' | 'overdue' | 'grace_or_expired';
export type TagBulkAction = 'renew_1y' | 'extend_grace_30d' | 'pause' | 'revoke' | 'restore';

export interface TagLookupFilters {
  searchQuery?: string;
  status?: TagStatus | 'all';
  category?: TagCategory | 'all';
  source?: TagLookupSourceFilter;
  orgId?: string;
  batchId?: string;
  expiry?: TagLookupExpiryFilter;
  sortField?: TagLookupSortField;
  sortDir?: TagLookupSortDir;
}

export interface TagLookupCounts {
  total: number;
  active: number;
  lostMode: number;
  unactivated: number;
  paused: number;
  grace: number;
  expired: number;
  revoked: number;
}

export interface TagLookupSearchContext {
  ownerSearchByUid?: Record<string, string>;
  orgNameById?: Record<string, string>;
  batchCodeById?: Record<string, string>;
}

export interface PaginatedTagLookupResult {
  tags: PublicTag[];
  privateMap: Record<string, PrivateTag>;
  lastDoc: QueryDocumentSnapshot<DocumentData> | null;
  hasMore: boolean;
  usedFallback: boolean;
  exactMatch: boolean;
}

export function getExpiryDaysDelta(isoDate?: string): number | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return null;
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function extendDateFromBaseIso(baseIso: string | undefined, days: number): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let anchor = today;
  if (baseIso && /^\d{4}-\d{2}-\d{2}/.test(baseIso)) {
    const parsed = new Date(`${baseIso.slice(0, 10)}T00:00:00`);
    if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > today.getTime()) {
      anchor = parsed;
    }
  }
  const next = new Date(anchor.getTime());
  next.setDate(next.getDate() + days);
  return next.toISOString().slice(0, 10);
}

export async function fetchTagLookupCounts(): Promise<TagLookupCounts> {
  const colRef = collection(db, 'publicTags');
  try {
    const [
      totalSnap,
      activeSnap,
      lostSnap,
      unactSnap,
      pausedSnap,
      graceSnap,
      expiredSnap,
      revokedSnap,
    ] = await Promise.all([
      getCountFromServer(colRef),
      getCountFromServer(query(colRef, where('status', '==', 'active'))),
      getCountFromServer(query(colRef, where('status', '==', 'lost_mode'))),
      getCountFromServer(query(colRef, where('status', '==', 'unactivated'))),
      getCountFromServer(query(colRef, where('status', '==', 'paused'))),
      getCountFromServer(query(colRef, where('status', '==', 'grace'))),
      getCountFromServer(query(colRef, where('status', '==', 'expired'))),
      getCountFromServer(query(colRef, where('status', '==', 'revoked'))),
    ]);
    return {
      total: totalSnap.data().count,
      active: activeSnap.data().count,
      lostMode: lostSnap.data().count,
      unactivated: unactSnap.data().count,
      paused: pausedSnap.data().count,
      grace: graceSnap.data().count,
      expired: expiredSnap.data().count,
      revoked: revokedSnap.data().count,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicTags');
  }
}

export async function fetchSinglePrivateTag(publicToken: string): Promise<PrivateTag | null> {
  const clean = sanitizeId(publicToken, 40);
  if (!clean) return null;
  try {
    const snap = await getDoc(doc(db, 'tagPrivate', clean));
    return snap.exists() ? (snap.data() as PrivateTag) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `tagPrivate/${clean}`);
  }
}

export async function fetchPrivateTagsForTokens(
  tokens: string[],
): Promise<Record<string, PrivateTag>> {
  const unique = Array.from(new Set(tokens.filter((t) => Boolean(t))));
  const result: Record<string, PrivateTag> = {};
  if (unique.length === 0) return result;

  const CHUNK_SIZE = 30;
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += CHUNK_SIZE) {
    chunks.push(unique.slice(i, i + CHUNK_SIZE));
  }

  try {
    const snaps = await Promise.all(
      chunks.map((chunk) =>
        getDocs(query(collection(db, 'tagPrivate'), where(documentId(), 'in', chunk))),
      ),
    );
    snaps.forEach((snap) => {
      snap.docs.forEach((d) => {
        const data = d.data() as PrivateTag;
        result[data.publicToken || d.id] = data;
      });
    });
    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tagPrivate');
  }
}

function tagMatchesFilters(
  tag: PublicTag,
  priv: PrivateTag | undefined,
  filters: TagLookupFilters,
  ctx?: TagLookupSearchContext,
): boolean {
  if (filters.status && filters.status !== 'all' && tag.status !== filters.status) return false;
  if (filters.category && filters.category !== 'all' && tag.category !== filters.category) {
    return false;
  }
  if (filters.source === 'retail' && Boolean(tag.orgId)) return false;
  if (filters.source === 'b2b' && !tag.orgId) return false;
  if (filters.orgId && filters.orgId !== 'all' && tag.orgId !== filters.orgId) return false;
  if (filters.batchId && filters.batchId !== 'all' && tag.batchId !== filters.batchId) {
    return false;
  }

  if (filters.expiry && filters.expiry !== 'all') {
    const delta = getExpiryDaysDelta(tag.renewalExpiresAt);
    if (filters.expiry === 'expiring_30d') {
      if (delta === null || delta < 0 || delta > 30) return false;
    } else if (filters.expiry === 'overdue') {
      if (delta === null || delta >= 0) return false;
    } else if (filters.expiry === 'grace_or_expired') {
      if (tag.status !== 'grace' && tag.status !== 'expired') return false;
    }
  }

  const rawQ = (filters.searchQuery || '').trim().toLowerCase();
  if (rawQ) {
    const ownerText = (tag.ownerId && ctx?.ownerSearchByUid?.[tag.ownerId]) || '';
    const orgText = (tag.orgId && ctx?.orgNameById?.[tag.orgId]) || '';
    const batchText = (tag.batchId && ctx?.batchCodeById?.[tag.batchId]) || '';
    const haystack = [
      tag.tagCode,
      tag.publicToken,
      tag.displayTitle,
      tag.status,
      tag.category,
      tag.batchId,
      tag.orgId,
      tag.vehiclePlateLast4,
      ownerText,
      orgText,
      batchText,
      priv?.privateLabel || '',
      priv?.fullPlateNumber || '',
      priv?.unitAlias || '',
    ]
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(rawQ)) return false;
  }

  return true;
}

function comparePublicTags(
  a: PublicTag,
  b: PublicTag,
  sortField: TagLookupSortField,
  sortDir: TagLookupSortDir,
): number {
  const dir = sortDir === 'asc' ? 1 : -1;
  if (sortField === 'updatedAt') {
    const am = a.updatedAt?.toMillis() ?? 0;
    const bm = b.updatedAt?.toMillis() ?? 0;
    if (am !== bm) return (am - bm) * dir;
  } else {
    const av = String(a[sortField] ?? '').toLowerCase();
    const bv = String(b[sortField] ?? '').toLowerCase();
    if (av !== bv) return av.localeCompare(bv) * dir;
  }
  return a.publicToken.localeCompare(b.publicToken) * dir;
}

function isMissingIndexError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return msg.includes('requires an index') || msg.includes('failed-precondition') || msg.includes('index');
}

export async function fetchPaginatedPublicTags(params: {
  pageSize: number;
  filters: TagLookupFilters;
  cursorDoc?: QueryDocumentSnapshot<DocumentData> | null;
  searchContext?: TagLookupSearchContext;
}): Promise<PaginatedTagLookupResult> {
  const pageSize = Math.max(1, Math.min(100, Math.floor(params.pageSize)));
  const filters = params.filters;
  const sortField: TagLookupSortField = filters.sortField || 'updatedAt';
  const sortDir: TagLookupSortDir = filters.sortDir || 'desc';
  const rawSearch = (filters.searchQuery || '').trim();

  // Fast exact-lookup path for Tag Code (QRS-...) or direct Public Token on first page
  if (rawSearch && !params.cursorDoc) {
    const normalizedCode = normalizeTagCodeInput(rawSearch);
    const looksExactCode = /^QRS-[VC][0-9A-Z]{3,16}$/.test(normalizedCode);
    const looksExactToken = /^[a-zA-Z0-9_\-]{8,40}$/.test(rawSearch) && !rawSearch.includes(' ');

    if (looksExactCode) {
      const exactByCode = await fetchPublicTagByCode(normalizedCode);
      if (exactByCode) {
        const privMap = await fetchPrivateTagsForTokens([exactByCode.publicToken]);
        const matched = tagMatchesFilters(
          exactByCode,
          privMap[exactByCode.publicToken],
          { ...filters, searchQuery: '' },
          params.searchContext,
        );
        return {
          tags: matched ? [exactByCode] : [],
          privateMap: privMap,
          lastDoc: null,
          hasMore: false,
          usedFallback: false,
          exactMatch: true,
        };
      }
    } else if (looksExactToken && rawSearch.startsWith('qr')) {
      const exactByToken = await fetchPublicTagByToken(rawSearch);
      if (exactByToken) {
        const privMap = await fetchPrivateTagsForTokens([exactByToken.publicToken]);
        const matched = tagMatchesFilters(
          exactByToken,
          privMap[exactByToken.publicToken],
          { ...filters, searchQuery: '' },
          params.searchContext,
        );
        return {
          tags: matched ? [exactByToken] : [],
          privateMap: privMap,
          lastDoc: null,
          hasMore: false,
          usedFallback: false,
          exactMatch: true,
        };
      }
    }
  }

  const hasClientOnlyFilters =
    Boolean(rawSearch) ||
    filters.source === 'b2b' ||
    (filters.expiry && filters.expiry !== 'all');

  const equalityConstraints: QueryConstraint[] = [];
  if (filters.status && filters.status !== 'all') {
    equalityConstraints.push(where('status', '==', filters.status));
  }
  if (filters.category && filters.category !== 'all') {
    equalityConstraints.push(where('category', '==', filters.category));
  }
  if (filters.source === 'retail') {
    equalityConstraints.push(where('orgId', '==', ''));
  }
  if (filters.orgId && filters.orgId !== 'all') {
    equalityConstraints.push(where('orgId', '==', filters.orgId));
  }
  if (filters.batchId && filters.batchId !== 'all') {
    equalityConstraints.push(where('batchId', '==', filters.batchId));
  }

  // Primary pure Firestore cursor query when no client-only filter is active
  if (!hasClientOnlyFilters) {
    try {
      const constraints: QueryConstraint[] = [
        ...equalityConstraints,
        orderBy(sortField, sortDir),
        orderBy(documentId(), sortDir),
      ];
      if (params.cursorDoc) constraints.push(startAfter(params.cursorDoc));
      constraints.push(limit(pageSize + 1));

      const snap = await getDocs(query(collection(db, 'publicTags'), ...constraints));
      const hasMore = snap.docs.length > pageSize;
      const sliceDocs = hasMore ? snap.docs.slice(0, pageSize) : snap.docs;
      const tags = sliceDocs.map((d) => d.data() as PublicTag);
      const privateMap = await fetchPrivateTagsForTokens(tags.map((t) => t.publicToken));

      return {
        tags,
        privateMap,
        lastDoc: sliceDocs.length > 0 ? sliceDocs[sliceDocs.length - 1] : null,
        hasMore,
        usedFallback: false,
        exactMatch: false,
      };
    } catch (error) {
      if (!isMissingIndexError(error)) {
        handleFirestoreError(error, OperationType.LIST, 'publicTags');
      }
      // Fall through cleanly to single-field indexed cursor scan
    }
  }

  // Graceful fallback / multi-filter bounded cursor scan (uses always-indexed documentId order)
  const MAX_SCAN_DOCS = 500;
  const BATCH_FETCH = Math.min(100, Math.max(pageSize * 2, 50));
  const collectedTags: PublicTag[] = [];
  const collectedPrivateMap: Record<string, PrivateTag> = {};
  let scanCursor: QueryDocumentSnapshot<DocumentData> | null = params.cursorDoc || null;
  let lastMatchedDoc: QueryDocumentSnapshot<DocumentData> | null = null;
  let scannedTotal = 0;
  let reachedCollectionEnd = false;
  let hasMoreMatches = false;

  try {
    while (collectedTags.length < pageSize + 1 && scannedTotal < MAX_SCAN_DOCS && !reachedCollectionEnd) {
      const scanConstraints: QueryConstraint[] = [orderBy(documentId(), 'asc')];
      if (scanCursor) scanConstraints.push(startAfter(scanCursor));
      scanConstraints.push(limit(BATCH_FETCH));

      const snap = await getDocs(query(collection(db, 'publicTags'), ...scanConstraints));
      if (snap.empty) {
        reachedCollectionEnd = true;
        break;
      }

      scannedTotal += snap.docs.length;
      const batchTags = snap.docs.map((d) => d.data() as PublicTag);
      const batchPriv = rawSearch
        ? await fetchPrivateTagsForTokens(batchTags.map((t) => t.publicToken))
        : {};

      for (let i = 0; i < snap.docs.length; i++) {
        const docSnap = snap.docs[i];
        const tag = batchTags[i];
        scanCursor = docSnap;
        if (tagMatchesFilters(tag, batchPriv[tag.publicToken], filters, params.searchContext)) {
          if (collectedTags.length < pageSize) {
            collectedTags.push(tag);
            lastMatchedDoc = docSnap;
            if (batchPriv[tag.publicToken]) {
              collectedPrivateMap[tag.publicToken] = batchPriv[tag.publicToken];
            }
          } else {
            hasMoreMatches = true;
            break;
          }
        }
      }

      if (snap.docs.length < BATCH_FETCH) {
        reachedCollectionEnd = true;
      }
      if (hasMoreMatches) break;
    }

    // Fetch missing private docs for matched rows if search wasn't active
    const missingPrivTokens = collectedTags
      .map((t) => t.publicToken)
      .filter((tok) => !collectedPrivateMap[tok]);
    if (missingPrivTokens.length > 0) {
      const extraPriv = await fetchPrivateTagsForTokens(missingPrivTokens);
      Object.assign(collectedPrivateMap, extraPriv);
    }

    collectedTags.sort((a, b) => comparePublicTags(a, b, sortField, sortDir));

    return {
      tags: collectedTags,
      privateMap: collectedPrivateMap,
      lastDoc: lastMatchedDoc,
      hasMore: hasMoreMatches || (!reachedCollectionEnd && scannedTotal >= MAX_SCAN_DOCS),
      usedFallback: true,
      exactMatch: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicTags');
  }
}

export async function fetchAllMatchingTagsForExport(params: {
  filters: TagLookupFilters;
  searchContext?: TagLookupSearchContext;
  maxRows?: number;
  onProgress?: (count: number) => void;
  shouldCancel?: () => boolean;
}): Promise<{
  tags: PublicTag[];
  privateMap: Record<string, PrivateTag>;
  truncated: boolean;
  cancelled: boolean;
}> {
  const maxRows = params.maxRows ?? 2000;
  const allTags: PublicTag[] = [];
  const allPrivateMap: Record<string, PrivateTag> = {};
  let cursor: QueryDocumentSnapshot<DocumentData> | null = null;
  let hasMore = true;
  let truncated = false;
  let cancelled = false;

  while (hasMore) {
    if (params.shouldCancel?.()) {
      cancelled = true;
      break;
    }
    const remaining = maxRows - allTags.length;
    if (remaining <= 0) {
      truncated = true;
      break;
    }
    const page = await fetchPaginatedPublicTags({
      pageSize: Math.min(100, remaining),
      filters: params.filters,
      cursorDoc: cursor,
      searchContext: params.searchContext,
    });
    allTags.push(...page.tags);
    Object.assign(allPrivateMap, page.privateMap);
    params.onProgress?.(allTags.length);

    cursor = page.lastDoc;
    hasMore = page.hasMore && Boolean(page.lastDoc) && page.tags.length > 0;
    if (hasMore && allTags.length >= maxRows) {
      truncated = true;
      break;
    }
  }

  return { tags: allTags, privateMap: allPrivateMap, truncated, cancelled };
}

export async function adminRenewTagOneYear(tag: PublicTag): Promise<string> {
  const nextExpiry = extendDateFromBaseIso(tag.renewalExpiresAt, 365);
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.update(doc(db, 'publicTags', tag.publicToken), {
    status: 'active',
    renewalExpiresAt: nextExpiry,
    updatedAt: ts,
  });

  if (tag.orgId) {
    batch.update(doc(db, 'orgRoster', tag.publicToken), {
      status: 'active',
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
    return nextExpiry;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicTags/${tag.publicToken}`);
  }
}

export async function adminExtendGrace30Days(tag: PublicTag): Promise<string> {
  const nextExpiry = extendDateFromBaseIso(tag.renewalExpiresAt, 30);
  const nextStatus: TagStatus =
    tag.status === 'expired' || tag.status === 'grace' ? 'grace' : tag.status;
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  batch.update(doc(db, 'publicTags', tag.publicToken), {
    status: nextStatus,
    renewalExpiresAt: nextExpiry,
    updatedAt: ts,
  });

  if (tag.orgId) {
    batch.update(doc(db, 'orgRoster', tag.publicToken), {
      status: nextStatus,
      updatedAt: ts,
    });
  }

  try {
    await batch.commit();
    return nextExpiry;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicTags/${tag.publicToken}`);
  }
}

export async function adminBulkUpdateTags(params: {
  tags: PublicTag[];
  action: TagBulkAction;
}): Promise<{ updated: number; failed: number; errors: string[] }> {
  const { tags, action } = params;
  if (tags.length === 0) return { updated: 0, failed: 0, errors: [] };

  // Max 2 writes per org-linked tag -> chunk at <= 80 tags (<= 160 writes per batch)
  const CHUNK_SIZE = 80;
  let updated = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let i = 0; i < tags.length; i += CHUNK_SIZE) {
    const chunk = tags.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    const ts = serverTimestamp();

    for (const tag of chunk) {
      let nextStatus: TagStatus = tag.status;
      const pubUpdate: Record<string, unknown> = { updatedAt: ts };

      if (action === 'renew_1y') {
        nextStatus = 'active';
        pubUpdate.status = 'active';
        pubUpdate.renewalExpiresAt = extendDateFromBaseIso(tag.renewalExpiresAt, 365);
      } else if (action === 'extend_grace_30d') {
        nextStatus = tag.status === 'expired' || tag.status === 'grace' ? 'grace' : tag.status;
        pubUpdate.status = nextStatus;
        pubUpdate.renewalExpiresAt = extendDateFromBaseIso(tag.renewalExpiresAt, 30);
      } else if (action === 'pause') {
        nextStatus = 'paused';
        pubUpdate.status = 'paused';
      } else if (action === 'revoke') {
        nextStatus = 'revoked';
        pubUpdate.status = 'revoked';
      } else if (action === 'restore') {
        nextStatus = tag.ownerId ? 'active' : 'unactivated';
        pubUpdate.status = nextStatus;
      }

      batch.update(doc(db, 'publicTags', tag.publicToken), pubUpdate);
      if (tag.orgId) {
        batch.update(doc(db, 'orgRoster', tag.publicToken), {
          status: nextStatus,
          updatedAt: ts,
        });
      }
    }

    try {
      await batch.commit();
      updated += chunk.length;
    } catch (error) {
      failed += chunk.length;
      errors.push(error instanceof Error ? error.message : 'Batch update failed.');
    }
  }

  return { updated, failed, errors };
}

