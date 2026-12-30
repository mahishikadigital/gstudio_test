import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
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

export function generateTagCode(category: TagCategory): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  const num = 1000 + (bytes[0] % 9000);
  return category === 'vehicle' ? `QRS-V${num}` : `QRS-C${num}`;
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

    if (!superAdmin && normalizedEmail) {
      try {
        const raSnap = await getDocs(
          query(collection(db, 'roleAssignments'), where('email', '==', normalizedEmail), limit(1)),
        );
        if (!raSnap.empty) {
          const ra = raSnap.docs[0].data() as RoleAssignment;
          assignedRole = ra.accountRole;
          assignedOrgId = ra.accountRole === 'org_admin' ? ra.orgId || '' : '';
        }
      } catch {
        // Non-fatal if no assignment exists yet
      }

      // Built-in default B2B School account if not explicitly overridden by Super Admin
      if (assignedRole === null && normalizedEmail === DEFAULT_B2B_SCHOOL_EMAIL) {
        assignedRole = 'org_admin';
        assignedOrgId = DEFAULT_B2B_SCHOOL_ORG_ID;
      }
    }

    const desiredRole = superAdmin ? ('super_admin' as const) : assignedRole || ('owner' as const);
    const desiredOrgId = superAdmin ? 'org_prestige_rwa' : desiredRole === 'org_admin' ? assignedOrgId : '';

    const snap = await getDoc(ref);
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

export async function ensureDefaultRoleBindings(adminUid: string): Promise<void> {
  const ts = serverTimestamp();
  try {
    // 1. Ensure NPS Indiranagar school has pintu.collegedunia@gmail.com bound as B2B adminEmail
    const npsRef = doc(db, 'organisations', DEFAULT_B2B_SCHOOL_ORG_ID);
    const npsSnap = await getDoc(npsRef);
    if (npsSnap.exists()) {
      const npsData = npsSnap.data() as Organisation;
      if (!npsData.adminEmail) {
        await updateDoc(npsRef, {
          adminEmail: DEFAULT_B2B_SCHOOL_EMAIL,
          updatedAt: ts,
        });
      }
    }

    // 2. Ensure default role assignment records exist so Super Admin sees & can edit them
    const defaults: {
      email: string;
      accountRole: 'owner' | 'org_admin';
      orgId: string;
      note: string;
    }[] = [
      {
        email: DEFAULT_B2B_SCHOOL_EMAIL,
        accountRole: 'org_admin',
        orgId: DEFAULT_B2B_SCHOOL_ORG_ID,
        note: 'B2B School Access (NPS Indiranagar)',
      },
      {
        email: DEFAULT_OWNER_EMAIL,
        accountRole: 'owner',
        orgId: '',
        note: 'Single Family Owner Account',
      },
    ];

    for (const def of defaults) {
      const key = emailToKey(def.email);
      const raRef = doc(db, 'roleAssignments', key);
      const raSnap = await getDoc(raRef);
      if (!raSnap.exists()) {
        await setDoc(raRef, {
          emailKey: key,
          email: def.email,
          accountRole: def.accountRole,
          orgId: def.orgId,
          assignedByUid: adminUid,
          note: def.note,
          updatedAt: ts,
        });
      }
    }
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
  try {
    const existingTags = await getDocs(
      query(collection(db, 'publicTags'), where('ownerId', '==', uid), limit(1)),
    );
    if (!existingTags.empty) return;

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

export async function backfillTagCodeIndexes(tags: PublicTag[]): Promise<void> {
  if (tags.length === 0) return;
  const ts = serverTimestamp();
  const batch = writeBatch(db);
  let pendingWrites = 0;

  for (const tag of tags.slice(0, 20)) {
    const code = normalizeTagCodeInput(tag.tagCode);
    if (code.length < 4) continue;
    try {
      const existingSnap = await getDoc(doc(db, 'tagCodes', code));
      if (!existingSnap.exists()) {
        batch.set(doc(db, 'tagCodes', code), {
          tagCode: code,
          publicToken: tag.publicToken,
          ownerId: tag.ownerId || '',
          updatedAt: ts,
        });
        pendingWrites++;
      }
    } catch {
      // Skip non-fatal index check errors
    }
  }

  if (pendingWrites > 0) {
    try {
      await batch.commit();
    } catch {
      // Non-blocking best-effort backfill
    }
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

export async function createPersonalTag(params: {
  uid: string;
  category: TagCategory;
  privateLabel: string;
  displayTitle: string;
  fullPlateNumber: string;
  showPlateLast4: boolean;
  ownerPhone: string;
}): Promise<string> {
  const token = generatePublicToken(10);
  const tagCode = generateTagCode(params.category);
  const pin = generatePin();
  const batch = writeBatch(db);
  const ts = serverTimestamp();

  const last4 =
    params.category === 'vehicle' && params.showPlateLast4
      ? params.fullPlateNumber.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase()
      : '';

  const safePublicTitle =
    params.category === 'child'
      ? 'Verified Child Safety Tag'
      : clampStr(params.displayTitle || 'Registered Vehicle', 80);

  batch.set(doc(db, 'publicTags', token), {
    publicToken: token,
    tagCode,
    category: params.category,
    status: 'active',
    ownerId: params.uid,
    orgId: '',
    batchId: 'd2c_direct',
    displayTitle: safePublicTitle,
    vehiclePlateLast4: last4,
    lostModeNote: '',
    quietHoursActive: false,
    hasVerifiedGuardians: true,
    renewalExpiresAt: addDaysIso(365),
    updatedAt: ts,
  });

  batch.set(doc(db, 'tagPrivate', token), {
    publicToken: token,
    ownerId: params.uid,
    orgId: '',
    activationPin: pin,
    privateLabel: clampStr(params.privateLabel || safePublicTitle, 80),
    fullPlateNumber: params.category === 'vehicle' ? clampStr(params.fullPlateNumber, 24) : '',
    ownerPhone: clampStr(params.ownerPhone || '+91 98450 22190', 24),
    quietHoursEnabled: params.category === 'vehicle',
    quietHoursStart: '22:30',
    quietHoursEnd: '06:30',
    showPlateLast4: params.category === 'vehicle' ? params.showPlateLast4 : false,
    unitAlias: '',
    createdAt: ts,
    updatedAt: ts,
  });

  try {
    await batch.commit();
    return token;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `publicTags/${token}`);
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
      planTier: params.planTier,
      createdAt: ts,
      updatedAt: ts,
    });
    if (normalizedAdminEmail && !isSuperAdminEmail(normalizedAdminEmail)) {
      const key = emailToKey(normalizedAdminEmail);
      batch.set(doc(db, 'roleAssignments', key), {
        emailKey: key,
        email: normalizedAdminEmail,
        accountRole: 'org_admin',
        orgId,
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
    batch.update(doc(db, 'organisations', nextOrgId), {
      adminEmail: email,
      ...(params.targetUid ? { adminUid: params.targetUid } : {}),
      updatedAt: ts,
    });
  } else if (params.previousOrgId) {
    try {
      const prevSnap = await getDoc(doc(db, 'organisations', params.previousOrgId));
      if (prevSnap.exists()) {
        const prevOrg = prevSnap.data() as Organisation;
        if (prevOrg.adminEmail?.toLowerCase() === email || prevOrg.adminUid === params.targetUid) {
          batch.update(doc(db, 'organisations', params.previousOrgId), {
            adminEmail: '',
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

export async function deleteRoleAssignmentByAdmin(emailKey: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'roleAssignments', sanitizeId(emailKey, 128)));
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

  for (let i = 1; i <= qty; i++) {
    const publicToken = generatePublicToken(10);
    const tagCode = generateTagCode(params.category);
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

    if (assignedOrgId && !byId.has(assignedOrgId)) {
      try {
        const directSnap = await getDoc(doc(db, 'organisations', assignedOrgId));
        if (directSnap.exists()) {
          const org = directSnap.data() as Organisation;
          byId.set(org.orgId, org);
        }
      } catch {
        // Ignore if user is not authorized for that orgId
      }
    }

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

  for (const cat of pack.categories) {
    const publicToken = generatePublicToken(10);
    const tagCode = generateTagCode(cat);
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
