# Design System & UX Specification — QR Scan

## 1. Visual Direction
QR Scan uses a **Calm Safety Utility** aesthetic—trustworthy, modern, and unmistakably legible in stressful outdoor moments (parking disputes, lost child assistance, dusk/bright sunlight scanning).

- **Tone**: Reassuring, high-contrast, privacy-first, Indian urban context (English + हिन्दी).
- **Surface Strategy**: Clean light canvas (`#f8fafc` / `#ffffff`) with disciplined deep-teal primary brand accents (`#0f766e` / `#115e59`) and semantic alert tones reserved strictly for urgency (Child SOS red, warning amber, verified emerald).

---

## 2. Typography

| Role | Font Family | Weights | Usage |
|---|---|---|---|
| **Display & Body UI** | **Poppins** | 400, 500, 600, 700, 800 | Applied globally across headings, nav, buttons, forms, landing storytelling, and dashboards (`--font-display`, `--font-sans`) |
| **Monospace / Codes** | **JetBrains Mono** | 400, 500, 600 | Used **only** for `tagCode` (`QRS-V4821`), `publicToken`, scratch PINs, UPI references, OTP digits, JSON payload previews, and `tabular-nums` counters |

*Loaded via Google Fonts in `index.html` and mapped inside `src/index.css` (`@import "tailwindcss";`).*

---

## 3. Accessible Color Tokens (WCAG AA `>= 4.5:1`)

| Semantic Token | Class / Hex | Contrast Role |
|---|---|---|
| Primary Brand Action | `bg-teal-700` (`#0f766e`), hover `bg-teal-800` (`#115e59`) | White text on teal buttons |
| Primary Brand Text | `text-teal-800` / `text-teal-950` | Links, active nav highlights, verified labels on light bg |
| Canvas / Card Surface | `bg-slate-50` (`#f8fafc`) / `bg-white` (`#ffffff`) | Base workspace & elevated bordered panels |
| Body Text (Primary) | `text-slate-900` (`#0f172a`) | Headings, key data values, input text |
| Body Text (Secondary) | `text-slate-600` (`#475569`) / `text-slate-700` (`#334155`) | Descriptions, helper copy, sidebar headings (no faint `slate-400` text) |
| Active / Verified Status | `text-emerald-800` (`#065f46`) | `TagStatusText`: Active, Resolved, Accepted |
| Pending / Grace / Warning | `text-amber-800` (`#92400e`) | Grace period, Pending consent, Investigating |
| Alert / SOS / Revoked | `text-red-700` (`#b91c1c`) | Child SOS, Lost Mode urgency, Revoked, Blocked, Open Abuse count |
| Neutral / Paused | `text-slate-700` (`#334155`) | Paused, Expired, Unactivated |
| Focus Ring | `:focus-visible` `2px solid #0f766e` (`outline-offset: 2px`) | Keyboard accessibility across all interactive controls |

---

## 4. Layout & Responsive Architecture

### 4.1 Public Storefront & Landing Page
- **Sticky Navigation Bar (`h-16`)**: Brand mark left, clean single-line section links center, and **two distinct auth buttons** right:
  - **Login** (secondary outlined) → routes user directly to their authorized dashboard
  - **Create Free Account** (primary `teal-700`) → creates owner account and directs to `/owner/buy-tag`
- **Hero Scanner Row (`StickyScannerBar variant="hero"`)**:
  - Height: `min-h-[320px] sm:min-h-[340px]` high-contrast stage right below the menu bar
  - Large input box (`h-16 sm:h-[72px]`, `text-lg sm:text-2xl`) so users clearly see every character on desktop and mobile
  - Primary actions (`min-h-[56px] sm:h-[72px]`): **Find Tag** and **Scan QR**
  - Live input auto-detection badge (QR Link vs Printed Tag Code vs Public Token)
  - 3 dedicated mode selectors (Camera/Image QR, Token, Tag Code)
- **Editorial Story Sections**: Real-world problem cards with bundled imagery (`hero_windshield_qr`, `story_parking_alert`, `story_child_backpack`, `story_society_rollout`), How It Works steps, B2B society/school privacy wall story, transparent pricing packs, and calm footer.
- **Compact Variant (`variant="compact"`)**: Reused on `/buy` so checkout stays prominent above the fold.

### 4.2 Authenticated Workspace Shell
- **Desktop (`>= 1024px`)**: Fixed `256px` (`w-64`) left sidebar + sticky `h-16` 2-level breadcrumb header (`Group / Page`) + `max-w-7xl` content frame.
- **Mobile & Tablet (`< 1024px`)**: Slide-in drawer (`max-w-[85vw]`) with backdrop blur, `44×44px` menu button, concise breadcrumb title, compact `Comms` toggle button.
- **Role-Isolated Navigation**: Sidebar dynamically displays **only** sections permitted for the user's role:
  - `super_admin` → Super Admin + B2B Societies & Schools + Owner Dashboard + Tools
  - `org_admin` → B2B Societies & Schools + Tools
  - `owner` → Owner Dashboard + Tools

### 4.3 Mobile Finder View (`/t/:publicToken`)
- Centered single-column mobile card (`max-w-md` / `390px` preview in QA Studio).
- Persistent EN/HI switcher at top.
- Vehicle view vs Child view distinction (Child view displays zero-PII reassurance banner + prominent **Child SOS** button + pinned **112** and **1098** direct dial links).
- Unactivated sticker auto-routes into PIN activation prompt.

---

## 5. Interaction, Motion & Feedback Rules
- **Motion Library**: `motion/react` used subtly for landing section reveals, accordions, and scanner mode feedback (always respecting reduced-motion ergonomics).
- **Touch Targets**: All buttons, nav links, icon toggles, and mobile drawer items target `>= 40–44px` height.
- **Loading States**: Skeleton pulse placeholders while role profile & initial Firestore datasets hydrate (`!profile || dataLoading`).
- **Toast Feedback**: Bottom-right crisp `slate-900` toast (`4.2s` auto-dismiss) for OTP fills, order confirmations, activations, and admin updates.
- **Error Handling**: Global React `ErrorBoundary` + inline accessible red alert panels with plain-language recovery guidance (e.g., popup blocked, unauthorized domain allowlist instructions, invalid scratch PIN, blocked device message).
- **No Horizontal Overflow**: `overflow-x-hidden` on `<body>`, responsive grids (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3`), and scrollable tables inside bordered wrappers.
