import type { Timestamp } from 'firebase/firestore';

export type FinderLang = 'en' | 'hi';

export type AccountRole = 'owner' | 'org_admin' | 'super_admin';

export type TagCategory = 'vehicle' | 'child';

export type TagStatus =
  | 'unactivated'
  | 'active'
  | 'paused'
  | 'lost_mode'
  | 'grace'
  | 'expired'
  | 'revoked';

export type OrgType = 'rwa' | 'school' | 'dealer';

export type PlanTier = 'pilot' | 'society_annual' | 'school_campus' | 'dealer_pack';

export type GuardianConsentStatus = 'pending' | 'accepted' | 'revoked';

export type AlertChannel = 'message' | 'masked_call' | 'child_sos';

export type AlertSessionStatus =
  | 'whatsapp_sent'
  | 'sms_fallback_sent'
  | 'sos_dispatched'
  | 'owner_replied'
  | 'guardian_claimed'
  | 'resolved'
  | 'blocked';

export type CommChannel = 'otp' | 'whatsapp' | 'sms_fallback' | 'masked_call' | 'child_sos';

export type CommDeliveryState = 'sent' | 'delivered' | 'fallback_triggered' | 'connected';

export type AbuseReportStatus = 'open' | 'investigating' | 'resolved' | 'dismissed';

export type WorkspaceSurface = 'owner' | 'b2b' | 'admin' | 'finder';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  preferredLang: FinderLang;
  accountRole: AccountRole;
  orgId: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type PersonaOverride = 'auto' | 'single_owner' | 'family_owner';

export type PersonalPersona = 'single_owner' | 'family_owner';

export type PersonaTagKey = 'single_owner' | 'family_owner' | 'society' | 'school';

export interface Organisation {
  orgId: string;
  name: string;
  orgType: OrgType;
  city: string;
  contactName: string;
  adminUid: string;
  adminEmail?: string;
  adminEmails?: string[];
  planTier: PlanTier;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RoleAssignment {
  emailKey: string;
  email: string;
  accountRole: 'owner' | 'org_admin';
  orgId: string;
  managedOrgIds?: string[];
  personaOverride?: PersonaOverride;
  assignedByUid: string;
  note: string;
  updatedAt: Timestamp | null;
}

export interface TagBatch {
  batchId: string;
  batchCode: string;
  category: TagCategory;
  quantity: number;
  orgId: string;
  orgName: string;
  createdByUid: string;
  createdAt: Timestamp | null;
}

export interface PublicTag {
  publicToken: string;
  tagCode: string;
  category: TagCategory;
  status: TagStatus;
  ownerId: string;
  orgId: string;
  batchId: string;
  displayTitle: string;
  vehiclePlateLast4: string;
  lostModeNote: string;
  quietHoursActive: boolean;
  hasVerifiedGuardians: boolean;
  renewalExpiresAt: string;
  updatedAt: Timestamp | null;
}

export interface PrivateTag {
  publicToken: string;
  ownerId: string;
  orgId: string;
  activationPin: string;
  privateLabel: string;
  fullPlateNumber: string;
  ownerPhone: string;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  showPlateLast4: boolean;
  unitAlias: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface OrgRosterEntry {
  publicToken: string;
  tagCode: string;
  batchId: string;
  orgId: string;
  category: TagCategory;
  unitAlias: string;
  status: TagStatus;
  reminderSentCount: number;
  lastReminderAt: string;
  updatedAt: Timestamp | null;
}

export interface Guardian {
  guardianId: string;
  ownerId: string;
  tagToken: string;
  name: string;
  relationship: string;
  maskedPhone: string;
  phoneLast4: string;
  consentStatus: GuardianConsentStatus;
  priority: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AlertSession {
  sessionId: string;
  publicToken: string;
  tagCode: string;
  ownerId: string;
  category: TagCategory;
  channel: AlertChannel;
  lang: FinderLang;
  reason: string;
  finderNote: string;
  finderPhoneMasked: string;
  finderFingerprint: string;
  blockKey: string;
  maskedBridgeNumber: string;
  status: AlertSessionStatus;
  ownerQuickReply: string;
  claimedByGuardian: string;
  smsFallbackTriggered: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AlertPublicStatus {
  sessionId: string;
  ownerId: string;
  status: AlertSessionStatus;
  ownerQuickReply: string;
  claimedByLabel: string;
  smsFallbackTriggered: boolean;
  updatedAt: Timestamp | null;
}

export interface SimulatedComm {
  commId: string;
  ownerId: string;
  publicToken: string;
  sessionId: string;
  channel: CommChannel;
  recipientLabel: string;
  recipientMasked: string;
  summary: string;
  deliveryState: CommDeliveryState;
  createdAt: Timestamp | null;
}

export interface AbuseReport {
  reportId: string;
  ownerId: string;
  publicToken: string;
  tagCode: string;
  sessionId: string;
  finderFingerprint: string;
  reason: string;
  notes: string;
  status: AbuseReportStatus;
  adminAction: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface BlockRule {
  blockKey: string;
  scope: 'tag' | 'global';
  publicToken: string;
  finderFingerprint: string;
  ownerId: string;
  reason: string;
  active: boolean;
  createdAt: Timestamp | null;
}

export interface LocalSimEvent {
  id: string;
  channel: CommChannel;
  title: string;
  recipient: string;
  detail: string;
  otpCode?: string;
  timestamp: string;
}

export type TagPackType = 'vehicle_single' | 'child_single' | 'family_combo';

export type PaymentMethod = 'upi' | 'card' | 'netbanking';

export interface TagOrder {
  orderId: string;
  buyerUid: string;
  buyerName: string;
  buyerPhoneMasked: string;
  deliveryCity: string;
  packType: TagPackType;
  quantity: number;
  amountInr: number;
  paymentMethod: PaymentMethod;
  paymentRef: string;
  status: 'paid' | 'refunded';
  issuedTokens: string[];
  createdAt: Timestamp | null;
}

export interface IssuedPaidTagSummary {
  publicToken: string;
  tagCode: string;
  activationPin: string;
  category: TagCategory;
}

export interface PendingPublicPurchase {
  packType: TagPackType;
  buyerName: string;
  buyerPhone: string;
  deliveryCity: string;
  paymentMethod: PaymentMethod;
  paymentRef: string;
  amountInr: number;
}
