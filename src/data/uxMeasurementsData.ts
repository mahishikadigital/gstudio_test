export type PersonaId = 'user' | 'school' | 'partner' | 'admin';

export type ActionType = 'improve_now' | 'improve_next' | 'deprioritize';

export type ImpactLevel = 'high' | 'low';

export type EffortLevel = 'low' | 'high';

export type QuadrantId = 'quick_wins' | 'strategic_bets' | 'fill_ins' | 'deprioritize';

export type ChecklistStatus = 'planned' | 'in_progress' | 'done' | 'deferred';

export interface UxDimensionScore {
  id: 'speed' | 'clarity' | 'privacy' | 'control' | 'mobile';
  label: string;
  score: number; // 1 to 5
  note: string;
}

export interface PersonaProfile {
  id: PersonaId;
  label: string;
  shortLabel: string;
  subtitle: string;
  primaryRoutes: { label: string; to: string }[];
  dimensions: UxDimensionScore[];
  summary: string;
}

export interface ProConItem {
  id: string;
  kind: 'pro' | 'con';
  scope: PersonaId | 'all';
  title: string;
  detail: string;
  route?: string;
  routeLabel?: string;
}

export interface JourneyStep {
  id: string;
  persona: PersonaId;
  stageNumber: number;
  stage: string;
  ideal: string;
  currentGap: string;
  recommendedFix: string;
  route: string;
  routeLabel: string;
  severity: 'low' | 'medium' | 'high';
}

export interface UxMeasurementItem {
  id: string;
  title: string;
  summary: string;
  persona: PersonaId | 'all';
  actionType: ActionType;
  impact: ImpactLevel;
  effort: EffortLevel;
  quadrant: QuadrantId;
  defaultStatus: ChecklistStatus;
  route: string;
  routeLabel: string;
  preLaunchBlocker?: boolean;
  metricToWatch: string;
}

export const UX_MEASUREMENTS_STORAGE_KEY = 'qrscan_ux_measurements_status_v1';

export const QUADRANT_META: Record<
  QuadrantId,
  {
    id: QuadrantId;
    title: string;
    axisHint: string;
    guidance: string;
    tone: 'teal' | 'amber' | 'slate' | 'rose';
  }
> = {
  quick_wins: {
    id: 'quick_wins',
    title: 'Quick Wins',
    axisHint: 'High Impact · Low Effort',
    guidance: 'Ship first to boost trust, conversion, and daily usability right away.',
    tone: 'teal',
  },
  strategic_bets: {
    id: 'strategic_bets',
    title: 'Strategic Bets',
    axisHint: 'High Impact · High Effort',
    guidance: 'Core production infrastructure and B2B scale workflows for launch milestones.',
    tone: 'amber',
  },
  fill_ins: {
    id: 'fill_ins',
    title: 'Fill-Ins',
    axisHint: 'Low Impact · Low Effort',
    guidance: 'Helpful polish items to pick up once blockers and quick wins are complete.',
    tone: 'slate',
  },
  deprioritize: {
    id: 'deprioritize',
    title: 'Deprioritize / Defer',
    axisHint: 'Low Impact · High Effort',
    guidance: 'Explicitly keep out of MVP/v1 so launch focus stays on real delivery and trust.',
    tone: 'rose',
  },
};

export const ACTION_TYPE_LABELS: Record<ActionType, string> = {
  improve_now: 'Improve — Must Have',
  improve_next: 'Improve — Next',
  deprioritize: 'Deprioritize / Defer',
};

export const STATUS_LABELS: Record<ChecklistStatus, string> = {
  planned: 'Planned',
  in_progress: 'In Progress',
  done: 'Done',
  deferred: 'Deferred',
};

export const PERSONA_PROFILES: PersonaProfile[] = [
  {
    id: 'user',
    label: 'User (Finder & Owner)',
    shortLabel: 'User',
    subtitle: 'Public scanner, car owner, and parent managing family safety tags',
    summary:
      'Strong zero-login scan experience and privacy wall today; biggest remaining gaps are real OTP/WhatsApp delivery, removing temporary test checkout, and renewal nudges.',
    primaryRoutes: [
      { label: 'Public Landing', to: '/' },
      { label: 'Buy Tag', to: '/buy' },
      { label: 'Family Tags', to: '/owner/family-tags' },
      { label: 'Finder Studio', to: '/finder-studio' },
    ],
    dimensions: [
      {
        id: 'speed',
        label: 'Task Speed',
        score: 4,
        note: '3-way scanner hero and zero-login /t/:token load fast; real camera focus + live OTP latency still unverified.',
      },
      {
        id: 'clarity',
        label: 'Clarity & Copy',
        score: 4,
        note: 'Problem statement, bilingual EN/HI finder, and Poppins typography read clearly; delivery timelines need clearer post-payment confirmation.',
      },
      {
        id: 'privacy',
        label: 'Privacy Trust',
        score: 5,
        note: 'Strict zero-PII public split, child tag masking, 112/1098 helplines, and masked call UX set a strong trust bar.',
      },
      {
        id: 'control',
        label: 'Operational Control',
        score: 4,
        note: 'Owners can manage guardians, quiet hours, blocked devices, and PIN activation; missing self-serve renewal reminders and lost-tag replacement.',
      },
      {
        id: 'mobile',
        label: 'Mobile Readiness',
        score: 4,
        note: 'Large scanner hero and responsive drawer work well; needs PWA install prompt and offline emergency fallback shell.',
      },
    ],
  },
  {
    id: 'school',
    label: 'School (B2B Admin & Parents)',
    shortLabel: 'School',
    subtitle: 'School safety coordinators onboarding student bag tags at scale',
    summary:
      'Zero-PII database isolation makes school safety credible out of the box, but onboarding 500+ students manually needs CSV bulk import and printable parent activation slips.',
    primaryRoutes: [
      { label: 'B2B Overview', to: '/b2b/overview' },
      { label: 'Rollout Roster', to: '/b2b/roster' },
      { label: 'Assigned Batches', to: '/b2b/batches' },
    ],
    dimensions: [
      {
        id: 'speed',
        label: 'Task Speed',
        score: 3,
        note: 'Batch overview is crisp, yet schools still lack CSV alias upload and printable one-page parent handover sheets.',
      },
      {
        id: 'clarity',
        label: 'Clarity & Copy',
        score: 4,
        note: 'Privacy wall messaging reassures principals that child names and guardian phones stay invisible to school admins.',
      },
      {
        id: 'privacy',
        label: 'Privacy Trust',
        score: 5,
        note: 'Role isolation prevents school staff from seeing parent PII or cross-org rosters—enforced at Firestore rules level.',
      },
      {
        id: 'control',
        label: 'Operational Control',
        score: 3,
        note: 'Schools can track active vs. pending tags, but lack class/bus-route filters, parent reminder exports, and incident trend summaries.',
      },
      {
        id: 'mobile',
        label: 'Mobile Readiness',
        score: 3,
        note: 'Drawer navigation is responsive; wide roster tables need tighter mobile card summaries during gate pickup checks.',
      },
    ],
  },
  {
    id: 'partner',
    label: 'Leading Partners (RWAs & Dealers)',
    shortLabel: 'Partner',
    subtitle: 'Housing societies, gated communities, and auto dealerships distributing tags',
    summary:
      'Core batch and roster views translate nicely from schools to RWAs/dealers, yet partners need co-branded sticker kits, unit/plate lookup filters, and ROI metrics to renew annually.',
    primaryRoutes: [
      { label: 'B2B Overview', to: '/b2b/overview' },
      { label: 'Rollout Roster', to: '/b2b/roster' },
      { label: 'Assigned Batches', to: '/b2b/batches' },
    ],
    dimensions: [
      {
        id: 'speed',
        label: 'Task Speed',
        score: 3,
        note: 'No quick Tower/Flat or showroom VIN batch tagging during resident move-in or vehicle delivery.',
      },
      {
        id: 'clarity',
        label: 'Clarity & Copy',
        score: 3,
        note: 'B2B interface leans slightly school-centric; dealer and RWA copy needs tailored onboarding templates and commercial pricing tiers.',
      },
      {
        id: 'privacy',
        label: 'Privacy Trust',
        score: 5,
        note: 'Zero-PII architecture protects residents from guard-register leaks and spam calls.',
      },
      {
        id: 'control',
        label: 'Operational Control',
        score: 2,
        note: 'Missing partner-facing adoption rate ROI, monthly alert deflection stats, and bulk renewal invoicing workflow.',
      },
      {
        id: 'mobile',
        label: 'Mobile Readiness',
        score: 3,
        note: 'Functional on phones, though security guards and delivery reps need a faster single-screen scan-to-alert flow.',
      },
    ],
  },
  {
    id: 'admin',
    label: 'Super Admin',
    shortLabel: 'Super Admin',
    subtitle: 'Platform owner managing RBAC, orders, batches, B2B orgs, and abuse moderation',
    summary:
      'Strong role locking, batch generation, and hardened security rules exist today; operational bottlenecks are manual UTR approval, missing shipping/GST tracking, and no CI rules tests.',
    primaryRoutes: [
      { label: 'User & Role Access', to: '/admin/users' },
      { label: 'Orders & Payments', to: '/admin/orders' },
      { label: 'QR Batch Generator', to: '/admin/batches' },
      { label: 'B2B Partners', to: '/admin/organisations' },
      { label: 'Abuse Moderation', to: '/admin/abuse-queue' },
      { label: 'Support Tag Lookup', to: '/admin/tag-lookup' },
    ],
    dimensions: [
      {
        id: 'speed',
        label: 'Task Speed',
        score: 4,
        note: 'Dedicated sidebar consoles separate users, batches, orgs, orders, and abuse cleanly; manual UTR verification will not scale past dozens of orders/day.',
      },
      {
        id: 'clarity',
        label: 'Clarity & Copy',
        score: 4,
        note: 'Consistent breadcrumbs and role labels make operator context clear; orders need explicit fulfillment and refund state copy.',
      },
      {
        id: 'privacy',
        label: 'Privacy Trust',
        score: 4,
        note: 'Hardened Firestore rules and redacted prod error logs protect PII; upgrading from email allowlist to Firebase Custom Claims is the next hardening step.',
      },
      {
        id: 'control',
        label: 'Operational Control',
        score: 3,
        note: 'Full RBAC and abuse queues are live, but missing GST invoice generation, courier tracking IDs, and platform-wide KPI telemetry.',
      },
      {
        id: 'mobile',
        label: 'Mobile Readiness',
        score: 4,
        note: 'Responsive shell and drawer allow urgent abuse/order triage on mobile; dense admin tables still feel best on desktop.',
      },
    ],
  },
];

export const PROS_CONS_DATA: ProConItem[] = [
  // Product-wide Pros
  {
    id: 'pro-zero-login',
    kind: 'pro',
    scope: 'all',
    title: 'Zero-login scan in any phone browser',
    detail: 'Helpers scan a sticker and reach the owner immediately without installing an app or creating an account.',
    route: '/finder-studio',
    routeLabel: 'Finder Studio',
  },
  {
    id: 'pro-zero-pii',
    kind: 'pro',
    scope: 'all',
    title: 'Database-enforced Zero-PII & B2B privacy wall',
    detail: 'Public tags never leak phone numbers, home addresses, or child names; school/RWA admins cannot inspect guardian PII.',
    route: '/b2b/roster',
    routeLabel: 'Rollout Roster',
  },
  {
    id: 'pro-three-way',
    kind: 'pro',
    scope: 'user',
    title: '3-way scanner hero (QR, Token, Tag Code)',
    detail: 'Prominent 340px scanner entry handles scratched stickers, windshield glare, and typed Tag Codes effortlessly.',
    route: '/',
    routeLabel: 'Public Landing',
  },
  {
    id: 'pro-bilingual-sos',
    kind: 'pro',
    scope: 'user',
    title: 'Bilingual EN/HI finder with Child SOS & 112/1098',
    detail: 'Reduces panic friction in Indian street and school scenarios while keeping verified emergency helplines pinned.',
    route: '/finder-studio',
    routeLabel: 'Finder Studio',
  },
  {
    id: 'pro-owner-controls',
    kind: 'pro',
    scope: 'user',
    title: 'Strong owner control & anti-spam tools',
    detail: 'Multiple guardians, quiet hours, blocked devices, and PIN-based activation keep personal safety firmly in the family’s hands.',
    route: '/owner/guardians',
    routeLabel: 'Guardians',
  },
  {
    id: 'pro-school-trust',
    kind: 'pro',
    scope: 'school',
    title: 'Principal-ready child safety story',
    detail: 'Schools can roll out physical bag tags without taking on liability for exposed student identities or parent phone directories.',
    route: '/b2b/overview',
    routeLabel: 'B2B Overview',
  },
  {
    id: 'pro-partner-isolation',
    kind: 'pro',
    scope: 'partner',
    title: 'Clean multi-org tenant isolation',
    detail: 'Each housing society or dealer sees only its own assigned batches and activation progress—zero cross-partner leakage.',
    route: '/b2b/batches',
    routeLabel: 'Assigned Batches',
  },
  {
    id: 'pro-admin-rbac',
    kind: 'pro',
    scope: 'admin',
    title: 'Strict RBAC & hardened Firestore security rules',
    detail: 'Role locking, atomic tag creation checks, server-verified order totals, and live abuse moderation queue protect the platform.',
    route: '/admin/users',
    routeLabel: 'User & Role Access',
  },
  {
    id: 'pro-admin-batches',
    kind: 'pro',
    scope: 'admin',
    title: 'Fast QR batch generation & formula-safe CSV export',
    detail: 'Operators can mint print-ready batches and export spreadsheet files safely neutralized against formula injection.',
    route: '/admin/batches',
    routeLabel: 'QR Batch Generator',
  },

  // Product-wide & Persona Cons
  {
    id: 'con-simulated-comms',
    kind: 'con',
    scope: 'all',
    title: 'OTP, WhatsApp, SMS & masked calls are currently simulated',
    detail: 'Live pilots require verified server-side delivery via a real BSP/telephony provider so urgent alerts never silently stay inside a simulator.',
    route: '/finder-studio',
    routeLabel: 'Finder Studio',
  },
  {
    id: 'con-test-payment',
    kind: 'con',
    scope: 'user',
    title: 'Temporary ₹0/₹1 test payment tick mark is still active',
    detail: 'Helpful for MVP testing right now, but it MUST be removed before any public marketing push so orders cannot bypass pricing.',
    route: '/buy',
    routeLabel: 'Buy Tag',
  },
  {
    id: 'con-manual-utr',
    kind: 'con',
    scope: 'admin',
    title: 'Manual UTR verification does not scale',
    detail: 'Reviewing UPI references by hand creates activation delays and operator fatigue; automated Razorpay webhooks are needed for instant dispatch.',
    route: '/admin/orders',
    routeLabel: 'Orders & Payments',
  },
  {
    id: 'con-no-shipping',
    kind: 'con',
    scope: 'admin',
    title: 'No physical fulfillment, courier tracking, or GST invoices',
    detail: 'Buyers receive digital tokens right away, yet there is no order tracker for waterproof sticker shipping or B2B tax invoices.',
    route: '/admin/orders',
    routeLabel: 'Orders & Payments',
  },
  {
    id: 'con-no-bulk-csv',
    kind: 'con',
    scope: 'school',
    title: 'No bulk CSV import for unit/grade aliases',
    detail: 'Onboarding a 1,000-student school or 400-flat RWA manually is slow without spreadsheet upload and printable parent handover slips.',
    route: '/b2b/roster',
    routeLabel: 'Rollout Roster',
  },
  {
    id: 'con-partner-roi',
    kind: 'con',
    scope: 'partner',
    title: 'Partner console lacks adoption ROI & co-branding tools',
    detail: 'RWAs and auto dealers need renewal stats, alert resolution counts, and downloadable print kits tailored to flats/vehicles.',
    route: '/b2b/overview',
    routeLabel: 'B2B Overview',
  },
  {
    id: 'con-no-renewals',
    kind: 'con',
    scope: 'user',
    title: 'No automated expiry or 30-day grace reminders',
    detail: 'Owners can miss annual renewals until a tag nears deactivation, risking churn and silent emergencies.',
    route: '/owner/family-tags',
    routeLabel: 'Family Tags',
  },
  {
    id: 'con-email-rbac',
    kind: 'con',
    scope: 'admin',
    title: 'Bootstrap RBAC relies on email allowlist instead of Custom Claims',
    detail: 'Moving to Firebase Auth Custom Claims plus automated CI rules emulator tests will eliminate client/rules drift permanently.',
    route: '/admin/users',
    routeLabel: 'User & Role Access',
  },
  {
    id: 'con-no-pwa',
    kind: 'con',
    scope: 'user',
    title: 'No offline-capable PWA shell for low-signal basements',
    detail: 'Parking garages often have weak cellular coverage; caching the scanner shell and helpline card improves reliability.',
    route: '/',
    routeLabel: 'Public Landing',
  },
];

export const JOURNEY_STEPS: JourneyStep[] = [
  // USER
  {
    id: 'j-user-1',
    persona: 'user',
    stageNumber: 1,
    stage: 'Discover & Understand Problem',
    ideal: 'Immediately grasp why QR Scan beats leaving a phone number on a windshield or school bag.',
    currentGap: 'Strong hero story and imagery exist, but buyers still wonder how long physical sticker shipping takes after checkout.',
    recommendedFix: 'Add a compact SLA strip near the pricing cards showing instant digital QR + courier dispatch window.',
    route: '/',
    routeLabel: 'Public Landing',
    severity: 'low',
  },
  {
    id: 'j-user-2',
    persona: 'user',
    stageNumber: 2,
    stage: 'Purchase & Activate Tag',
    ideal: 'Pay via UPI/card in under 30 seconds, receive instant webhook confirmation, and activate with PIN.',
    currentGap: 'Temporary ₹0/₹1 test toggle is active and live UPI relies on manual UTR approval rather than automated gateway webhooks.',
    recommendedFix: 'Keep test toggle strictly for QA; integrate Razorpay payment + webhook verification before public launch.',
    route: '/buy',
    routeLabel: 'Buy Tag',
    severity: 'high',
  },
  {
    id: 'j-user-3',
    persona: 'user',
    stageNumber: 3,
    stage: 'Finder Scans in Real World',
    ideal: 'Zero-login bilingual page loads fast, verifies real OTP, and connects finder via WhatsApp/SMS/masked call.',
    currentGap: 'OTP, WhatsApp, SMS escalation, and masked calls run in a local simulator instead of live carrier gateways.',
    recommendedFix: 'Wire backend proxy endpoints for WhatsApp BSP, SMS fallback, and masked telephony while keeping 112/1098 static.',
    route: '/finder-studio',
    routeLabel: 'Finder Studio',
    severity: 'high',
  },
  {
    id: 'j-user-4',
    persona: 'user',
    stageNumber: 4,
    stage: 'Manage Guardians & Renewals',
    ideal: 'Track active tags, block prank devices, and renew effortlessly before the 30-day grace period ends.',
    currentGap: 'No proactive WhatsApp/email renewal nudges or one-click replacement flow for damaged stickers.',
    recommendedFix: 'Add renewal reminders at 30/7/1 days and a self-serve replacement tag button on Family Tags.',
    route: '/owner/family-tags',
    routeLabel: 'Family Tags',
    severity: 'medium',
  },

  // SCHOOL
  {
    id: 'j-school-1',
    persona: 'school',
    stageNumber: 1,
    stage: 'Sign Up & Receive Batch',
    ideal: 'Super Admin assigns a school admin email and provisions a numbered student bag-tag batch in minutes.',
    currentGap: 'Works cleanly for single test schools, yet lacks a downloadable onboarding checklist PDF for principals.',
    recommendedFix: 'Include a printable parent-consent & activation slip generator right inside Assigned Batches.',
    route: '/b2b/batches',
    routeLabel: 'Assigned Batches',
    severity: 'medium',
  },
  {
    id: 'j-school-2',
    persona: 'school',
    stageNumber: 2,
    stage: 'Bulk Tag Mapping (No PII)',
    ideal: 'Upload CSV mapping Tag Codes to non-PII labels like “Grade 4A · Bus 7” without typing row by row.',
    currentGap: 'Roster labels must be updated individually today, slowing down 500–2,000 student rollouts.',
    recommendedFix: 'Add safe CSV import with preview validation and automatic rejection of phone/email columns.',
    route: '/b2b/roster',
    routeLabel: 'Rollout Roster',
    severity: 'high',
  },
  {
    id: 'j-school-3',
    persona: 'school',
    stageNumber: 3,
    stage: 'Track Parent Activation Rate',
    ideal: 'Spot which classes or bus routes still have unactivated tags and send parents a reminder link.',
    currentGap: 'Overview counts active vs. unactivated tags overall, but cannot filter/export pending reminders by grade or route.',
    recommendedFix: 'Add group-level activation progress bars and a one-click pending Tag Code export for class teachers.',
    route: '/b2b/overview',
    routeLabel: 'B2B Overview',
    severity: 'medium',
  },

  // LEADING PARTNERS (RWAs & DEALERS)
  {
    id: 'j-partner-1',
    persona: 'partner',
    stageNumber: 1,
    stage: 'Resident / Customer Handover',
    ideal: 'RWA offices and car dealers hand over stickers pre-mapped to Tower/Flat or Vehicle Model during delivery.',
    currentGap: 'B2B terminology feels tailored to schools; partners lack quick flat/unit alias templates and delivery scripts.',
    recommendedFix: 'Add org-type copy switching (School vs. Housing Society vs. Auto Dealer) across B2B screens.',
    route: '/b2b/overview',
    routeLabel: 'B2B Overview',
    severity: 'medium',
  },
  {
    id: 'j-partner-2',
    persona: 'partner',
    stageNumber: 2,
    stage: 'Daily Parking & Gate Operations',
    ideal: 'Security guards scan a double-parked car in 5 seconds from a phone with zero friction.',
    currentGap: 'Basement garages suffer poor connectivity and wide roster tables require horizontal scrolling on phones.',
    recommendedFix: 'Add mobile-first card rows in the roster plus an offline-ready PWA scanner shell.',
    route: '/b2b/roster',
    routeLabel: 'Rollout Roster',
    severity: 'medium',
  },
  {
    id: 'j-partner-3',
    persona: 'partner',
    stageNumber: 3,
    stage: 'Annual Renewal & Partner ROI',
    ideal: 'Management committee sees total alerts resolved, spam prevented, and renewal quote in one summary.',
    currentGap: 'No ROI dashboard, co-branded sticker order button, or GST-ready bulk renewal invoice flow.',
    recommendedFix: 'Add an annual partner summary view with alert resolution KPIs and direct reorder request.',
    route: '/b2b/batches',
    routeLabel: 'Assigned Batches',
    severity: 'high',
  },

  // SUPER ADMIN
  {
    id: 'j-admin-1',
    persona: 'admin',
    stageNumber: 1,
    stage: 'Reconcile Orders & Dispatch',
    ideal: 'Paid orders auto-verify via webhook, generate GST invoice numbers, and track courier dispatch status.',
    currentGap: 'Manual UTR verification creates bottlenecks and there is no shipping address/AWB fulfillment state.',
    recommendedFix: 'Add webhook payment reconciliation and an order fulfillment pipeline (Paid → Packed → Shipped → Delivered).',
    route: '/admin/orders',
    routeLabel: 'Orders & Payments',
    severity: 'high',
  },
  {
    id: 'j-admin-2',
    persona: 'admin',
    stageNumber: 2,
    stage: 'Provision B2B Orgs & RBAC',
    ideal: 'Assign owner or B2B admin roles safely with Custom Claims and zero risk of client/rule mismatch.',
    currentGap: 'Role assignment works via Firestore documents, but bootstrap Super Admin still relies on email allowlist.',
    recommendedFix: 'Migrate privileged roles to Firebase Custom Claims and run Firestore rules emulator checks in CI.',
    route: '/admin/users',
    routeLabel: 'User & Role Access',
    severity: 'high',
  },
  {
    id: 'j-admin-3',
    persona: 'admin',
    stageNumber: 3,
    stage: 'Moderate Abuse & Support Tags',
    ideal: 'Respond quickly to prank reports, ban repeat devices, and inspect tag health without exposing private PII.',
    currentGap: 'Abuse queue and lookup work smoothly, but need one-click resolution templates and aggregate platform metrics.',
    recommendedFix: 'Add quick moderator reply notes and a single top-level KPI strip tracking open abuse SLA.',
    route: '/admin/abuse-queue',
    routeLabel: 'Abuse Moderation',
    severity: 'low',
  },
];

export const INITIAL_CHECKLIST_ITEMS: UxMeasurementItem[] = [
  // QUICK WINS (High Impact · Low Effort)
  {
    id: 'ux-remove-test-tick',
    title: 'Remove temporary ₹0/₹1 UPI test mode before public launch',
    summary: 'Keep active during internal QA only; remove cleanly and lock server-verified pack pricing once payment testing is signed off.',
    persona: 'user',
    actionType: 'improve_now',
    impact: 'high',
    effort: 'low',
    quadrant: 'quick_wins',
    defaultStatus: 'planned',
    route: '/buy',
    routeLabel: 'Buy Tag',
    preLaunchBlocker: true,
    metricToWatch: '0 underpriced/bypassed live orders',
  },
  {
    id: 'ux-b2b-org-copy',
    title: 'Tailor B2B labels for Schools, RWAs, and Auto Dealers',
    summary: 'Switch helper copy dynamically by organisation type (Grade/Bus vs. Tower/Flat vs. Vehicle/VIN) so partners feel immediately understood.',
    persona: 'partner',
    actionType: 'improve_now',
    impact: 'high',
    effort: 'low',
    quadrant: 'quick_wins',
    defaultStatus: 'planned',
    route: '/b2b/overview',
    routeLabel: 'B2B Overview',
    metricToWatch: 'Higher B2B onboarding completion rate',
  },
  {
    id: 'ux-parent-handover-slip',
    title: 'Printable parent & resident activation slip generator',
    summary: 'Generate a clean one-page PDF/print sheet per batch showing QR Tag Code, activation URL, and Zero-PII assurance for distribution day.',
    persona: 'school',
    actionType: 'improve_now',
    impact: 'high',
    effort: 'low',
    quadrant: 'quick_wins',
    defaultStatus: 'planned',
    route: '/b2b/batches',
    routeLabel: 'Assigned Batches',
    metricToWatch: 'Day-7 batch activation %',
  },
  {
    id: 'ux-checkout-sla-copy',
    title: 'Add clear digital-vs-physical delivery SLA on checkout',
    summary: 'Show buyers immediately that digital QR activation is ready right away while waterproof stickers ship in 3–5 business days.',
    persona: 'user',
    actionType: 'improve_now',
    impact: 'high',
    effort: 'low',
    quadrant: 'quick_wins',
    defaultStatus: 'planned',
    route: '/buy',
    routeLabel: 'Buy Tag',
    metricToWatch: 'Checkout-to-payment conversion %',
  },
  {
    id: 'ux-mobile-roster-cards',
    title: 'Mobile card layout for B2B rollout roster',
    summary: 'Prevent horizontal table scrolling on smartphones when school staff or society guards verify tag status outdoors.',
    persona: 'school',
    actionType: 'improve_now',
    impact: 'high',
    effort: 'low',
    quadrant: 'quick_wins',
    defaultStatus: 'planned',
    route: '/b2b/roster',
    routeLabel: 'Rollout Roster',
    metricToWatch: 'Mobile task completion time < 10s',
  },
  {
    id: 'ux-abuse-sla-notes',
    title: 'One-click moderation outcome notes & SLA counter',
    summary: 'Add preset resolution messages (Warned, Device Blocked, False Positive) and show oldest unresolved report age.',
    persona: 'admin',
    actionType: 'improve_now',
    impact: 'high',
    effort: 'low',
    quadrant: 'quick_wins',
    defaultStatus: 'planned',
    route: '/admin/abuse-queue',
    routeLabel: 'Abuse Moderation',
    metricToWatch: 'Median abuse resolution time < 4h',
  },

  // STRATEGIC BETS (High Impact · High Effort)
  {
    id: 'ux-live-comms-api',
    title: 'Replace simulated OTP, WhatsApp, SMS & masked calls with live APIs',
    summary: 'Wire server-side endpoints for real SMS OTP, WhatsApp Business alerts, 60-second SMS escalation, and masked voice bridge.',
    persona: 'user',
    actionType: 'improve_now',
    impact: 'high',
    effort: 'high',
    quadrant: 'strategic_bets',
    defaultStatus: 'planned',
    route: '/finder-studio',
    routeLabel: 'Finder Studio',
    preLaunchBlocker: true,
    metricToWatch: 'Alert delivery rate > 98.5%',
  },
  {
    id: 'ux-razorpay-webhooks',
    title: 'Automated Razorpay checkout & HMAC webhook verification',
    summary: 'Eliminate manual UTR checks so paid orders verify server-side and unlock activation PINs instantaneously.',
    persona: 'admin',
    actionType: 'improve_now',
    impact: 'high',
    effort: 'high',
    quadrant: 'strategic_bets',
    defaultStatus: 'planned',
    route: '/admin/orders',
    routeLabel: 'Orders & Payments',
    preLaunchBlocker: true,
    metricToWatch: 'Order-to-PIN time < 15s',
  },
  {
    id: 'ux-b2b-csv-import',
    title: 'Bulk CSV import for school & RWA non-PII unit aliases',
    summary: 'Let admins upload 500–5,000 Tag Code aliases at once with strict validation that automatically blocks phone/email/full-name columns.',
    persona: 'school',
    actionType: 'improve_next',
    impact: 'high',
    effort: 'high',
    quadrant: 'strategic_bets',
    defaultStatus: 'planned',
    route: '/b2b/roster',
    routeLabel: 'Rollout Roster',
    metricToWatch: 'Time to onboard 500 tags < 10 min',
  },
  {
    id: 'ux-fulfillment-gst',
    title: 'Sticker shipping tracker, courier AWB & GST invoice builder',
    summary: 'Track physical order lifecycle (Paid → Printed → Packed → Shipped → Delivered) and issue compliant GST invoices for B2B buyers.',
    persona: 'admin',
    actionType: 'improve_next',
    impact: 'high',
    effort: 'high',
    quadrant: 'strategic_bets',
    defaultStatus: 'planned',
    route: '/admin/orders',
    routeLabel: 'Orders & Payments',
    metricToWatch: 'Support tickets per 100 orders < 3',
  },
  {
    id: 'ux-partner-roi-dashboard',
    title: 'Partner ROI dashboard & annual bulk renewal quote flow',
    summary: 'Show societies and dealerships total scans, alerts safely resolved, spam blocked, and one-click annual reorder requests.',
    persona: 'partner',
    actionType: 'improve_next',
    impact: 'high',
    effort: 'high',
    quadrant: 'strategic_bets',
    defaultStatus: 'planned',
    route: '/b2b/overview',
    routeLabel: 'B2B Overview',
    metricToWatch: 'Annual B2B partner renewal > 85%',
  },
  {
    id: 'ux-custom-claims-ci',
    title: 'Firebase Auth Custom Claims & CI Firestore rules emulator tests',
    summary: 'Upgrade privileged RBAC from email allowlist to signed claims and block merges if any of the 16 adversarial security tests fail.',
    persona: 'admin',
    actionType: 'improve_next',
    impact: 'high',
    effort: 'high',
    quadrant: 'strategic_bets',
    defaultStatus: 'planned',
    route: '/admin/users',
    routeLabel: 'User & Role Access',
    metricToWatch: '100% pass rate on rules test suite',
  },
  {
    id: 'ux-renewal-nudges',
    title: 'Automated 30/7/1-day expiry nudges & lost-tag replacement flow',
    summary: 'Notify owners before the 30-day grace window closes and offer one-tap PIN reissue if a windshield sticker gets replaced.',
    persona: 'user',
    actionType: 'improve_next',
    impact: 'high',
    effort: 'high',
    quadrant: 'strategic_bets',
    defaultStatus: 'planned',
    route: '/owner/family-tags',
    routeLabel: 'Family Tags',
    metricToWatch: 'Consumer annual renewal rate %',
  },

  // FILL-INS (Low Impact · Low Effort)
  {
    id: 'ux-pwa-offline-shell',
    title: 'Installable PWA manifest & offline emergency helpline fallback',
    summary: 'Ensure finders in weak-signal basement parking lots still see the cached scanner UI and static 112/1098 numbers.',
    persona: 'user',
    actionType: 'improve_next',
    impact: 'low',
    effort: 'low',
    quadrant: 'fill_ins',
    defaultStatus: 'planned',
    route: '/',
    routeLabel: 'Public Landing',
    metricToWatch: 'Scan page load success on 3G',
  },
  {
    id: 'ux-group-filter-export',
    title: 'Filter pending unactivated tags by grade or tower for follow-ups',
    summary: 'Give coordinators a quick subset export to nudge specific classes or apartment wings during rollout week.',
    persona: 'school',
    actionType: 'improve_next',
    impact: 'low',
    effort: 'low',
    quadrant: 'fill_ins',
    defaultStatus: 'planned',
    route: '/b2b/roster',
    routeLabel: 'Rollout Roster',
    metricToWatch: 'Share of batches > 80% activated',
  },
  {
    id: 'ux-partner-sticker-spec',
    title: 'Self-serve co-branded sticker sizing & print spec sheet',
    summary: 'Publish downloadable dimensions and safe-zone guidelines so auto dealers and RWAs can preview logo placement.',
    persona: 'partner',
    actionType: 'improve_next',
    impact: 'low',
    effort: 'low',
    quadrant: 'fill_ins',
    defaultStatus: 'planned',
    route: '/b2b/batches',
    routeLabel: 'Assigned Batches',
    metricToWatch: 'Fewer artwork revision cycles',
  },
  {
    id: 'ux-admin-csv-audit',
    title: 'Timestamped export filenames & lookup shortcut hints',
    summary: 'Keep operator support lookup snappy with clear Tag Code prefix hints (QRS-V vs. QRS-C) and date-stamped audit exports.',
    persona: 'admin',
    actionType: 'improve_next',
    impact: 'low',
    effort: 'low',
    quadrant: 'fill_ins',
    defaultStatus: 'planned',
    route: '/admin/tag-lookup',
    routeLabel: 'Support Tag Lookup',
    metricToWatch: 'Average support lookup time',
  },

  // DEPRIORITIZE / DEFER (Low Impact · High Effort)
  {
    id: 'dep-native-apps',
    title: 'Native iOS and Android mobile apps',
    summary: 'Defeats the core zero-login browser scan advantage and multiplies engineering maintenance before web MVP proves retention.',
    persona: 'user',
    actionType: 'deprioritize',
    impact: 'low',
    effort: 'high',
    quadrant: 'deprioritize',
    defaultStatus: 'deferred',
    route: '/finder-studio',
    routeLabel: 'Finder Studio',
    metricToWatch: 'Revisit only after 50k+ active tags',
  },
  {
    id: 'dep-gps-beacons',
    title: 'Hardware GPS / Bluetooth live tracking beacons',
    summary: 'Completely different hardware supply chain, battery lifecycle, and regulatory privacy footprint than passive QR stickers.',
    persona: 'user',
    actionType: 'deprioritize',
    impact: 'low',
    effort: 'high',
    quadrant: 'deprioritize',
    defaultStatus: 'deferred',
    route: '/',
    routeLabel: 'Public Landing',
    metricToWatch: 'Out of scope for QR MVP',
  },
  {
    id: 'dep-social-feed',
    title: 'Public neighborhood forum or community feed',
    summary: 'Adds heavy moderation risk and distracts from fast, private, emergency-first contact resolution.',
    persona: 'partner',
    actionType: 'deprioritize',
    impact: 'low',
    effort: 'high',
    quadrant: 'deprioritize',
    defaultStatus: 'deferred',
    route: '/b2b/overview',
    routeLabel: 'B2B Overview',
    metricToWatch: 'Keep out of product roadmap',
  },
  {
    id: 'dep-whitelabel-domains',
    title: 'Custom white-label domains per school or RWA on Day 1',
    summary: 'Increases SSL/DNS support overhead and weakens finder recognition of a trusted verified QR Scan domain.',
    persona: 'school',
    actionType: 'deprioritize',
    impact: 'low',
    effort: 'high',
    quadrant: 'deprioritize',
    defaultStatus: 'deferred',
    route: '/admin/organisations',
    routeLabel: 'B2B Partners',
    metricToWatch: 'Revisit only for enterprise 10k+ deals',
  },
  {
    id: 'dep-multi-currency',
    title: 'Multi-currency international checkout & customs shipping',
    summary: 'Focus first on winning Indian schools, RWAs, and UPI flows before taking on cross-border taxes and fulfillment.',
    persona: 'admin',
    actionType: 'deprioritize',
    impact: 'low',
    effort: 'high',
    quadrant: 'deprioritize',
    defaultStatus: 'deferred',
    route: '/buy',
    routeLabel: 'Buy Tag',
    metricToWatch: 'Defer until domestic PMF is proven',
  },
  {
    id: 'dep-loyalty-gamification',
    title: 'Points, badges, and complex referral gamification',
    summary: 'Safety utilities earn word-of-mouth through reliability and trust—not streaks or virtual coins.',
    persona: 'partner',
    actionType: 'deprioritize',
    impact: 'low',
    effort: 'high',
    quadrant: 'deprioritize',
    defaultStatus: 'deferred',
    route: '/owner/family-tags',
    routeLabel: 'Family Tags',
    metricToWatch: 'Simple referral link later if needed',
  },
  {
    id: 'dep-ai-chatbot',
    title: 'Embedded AI chatbot assistant inside the scanner or admin',
    summary: 'In an emergency or parking alert, a stranger needs two clear buttons and 112/1098—not a conversational bot.',
    persona: 'all',
    actionType: 'deprioritize',
    impact: 'low',
    effort: 'high',
    quadrant: 'deprioritize',
    defaultStatus: 'deferred',
    route: '/finder-studio',
    routeLabel: 'Finder Studio',
    metricToWatch: 'Do not add unsolicited AI chat',
  },
];

export function computePersonaScore(persona: PersonaProfile): number {
  const total = persona.dimensions.reduce((sum, d) => sum + d.score, 0);
  const max = persona.dimensions.length * 5;
  return Math.round((total / max) * 100);
}
