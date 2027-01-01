# CashTrack Design System — V6.0

> 1 January 2027: the page, cards and menus are now three layers with one soft shadow, replacing the moulded grey
> (neumorphic) surface of V5. The green brand, the type and the component names are unchanged. The values live in
> `src/app/globals.css`; where anything below differs from that file, the file is right.

- **Layers:** tinted page `--background`, near-white cards `--card`, white menus `--popover`. Fields have a 3:1 outline.
- **Depth:** `--shadow-raised-sm` for buttons, `--shadow-raised` for cards, `--shadow-elevated` for menus, `--shadow-overlay` for dialogs.
- **Motion:** presses scale to 0.97; menus and dialogs open in 160 ms and close in 100 ms; the phone menu highlight slides in 280 ms. All of it stops with reduced motion.
- **Frame:** `AppShell` for owner and staff: a sidebar on a computer, a bottom bar with More on a phone.
- **Data:** screens load with `useLiveData`, which shows the last answer at once on a repeat visit and then refreshes.
- **Forms:** `Field` for a labelled control, `FormDialog` for a form in a dialog, `Notice` for something to know first.
- **Words:** say what the person does: count, close, reopen, fix, cancel. Not submit, verify, lock, reverse.

The V5 notes follow for history.

# V5.0 (Modern Neumorphism / Soft 3D UI)

## 1. Approved Visual Direction

CashTrack uses **Modern Neumorphism (Soft 3D UI)** on a unified neutral cool-grey surface (`#E8EBEF`) paired with a deep green primary brand accent (`#287653`). The interface feels like a single molded matte material where interactive controls emerge cleanly as raised elements and input wells are carved into the surface as recessed elements.

- **Primary Visual Reference**: `docs/references/neumorphism-reference.jpg`
- **Reference Principles Adopted**:
  - Soft cool light-grey background (`#E8EBEF`) shared by cards, sidebars, bottom bars, and secondary buttons
  - Consistent upper-left directional light source (`#FFFFFF` highlight, `#B8C0CC` lower-right shadow)
  - Raised primary green button with subtle inner top-left highlight and soft outer cast shadow
  - Raised secondary grey buttons, raised circular and square icon buttons, and raised search field
  - Recessed OFF toggle track vs green-filled ON toggle track with raised 3D circular thumb
  - Soft raised checkbox with crisp green checkmark
  - Subtle, clean typography and smooth rounded corners without heavy black drop shadows or flat generic borders

---

## 2. Colour Tokens (`src/app/globals.css`)

All colours are defined centrally as CSS custom properties in `:root` (dark mode is intentionally omitted in Phase 02). Contrast ratios against `#E8EBEF` were verified to meet WCAG AA (>= 4.5:1 for normal text).

| Semantic Token | CSS Variable | Hex Value | Usage |
|---|---|---|---|
| Background / Surface | `--background`, `--surface`, `--card` | `#E8EBEF` | Unified soft neutral material |
| Subtle Surface | `--surface-subtle` | `#E2E6EB` | Disabled or subtle recessed fills |
| Primary Text | `--foreground` | `#26332D` | Headings, primary copy, INR totals (~11.02:1 on `#E8EBEF`) |
| Secondary Text | `--foreground-secondary` | `#525D62` | Subtitles, descriptions, nav items (~5.66:1 on `#E8EBEF`) |
| Muted Text | `--muted-foreground` | `#586369` | Captions, placeholders, metadata (~5.16:1 on `#E8EBEF`) |
| Primary Green | `--primary` | `#287653` | Primary CTAs, active nav, ON toggle, selected checks (~5.52:1 w/ white) |
| Primary Hover | `--primary-hover` | `#216346` | Primary button hover state |
| Primary Active | `--primary-active` | `#1B533A` | Primary button pressed state |
| Primary Foreground | `--primary-foreground` | `#FFFFFF` | Text/icons on green primary surfaces |
| Success | `--success` | `#1F6D47` | Positive amounts, verified/locked status (~5.26:1 on `#E8EBEF`) |
| Expense / Destructive | `--destructive` | `#B64336` | Expenses, destructive actions, error states (~4.57:1 on `#E8EBEF`) |
| Warning | `--warning` | `#855312` | Submitted/provisional alerts (~5.41:1 on `#E8EBEF`) |
| Subtle Border | `--border` | `#D1D7DE` | Accessible boundaries and disabled borders |
| Focus Ring | `--ring` | `#287653` | Keyboard `:focus-visible` outlines |
| Light Shadow | `--shadow-light` | `#FFFFFF` | Upper-left highlight |
| Dark Shadow | `--shadow-dark` | `#B8C0CC` | Lower-right shadow |

---

## 3. Lighting Direction & Shadow Tokens

Light originates from the **upper-left** (`-X, -Y` highlights in `#FFFFFF`; `+X, +Y` shadows in `#B8C0CC`).

| Level | CSS Variable | Definition / Purpose |
|---|---|---|
| Standard Raised | `--shadow-raised` | `6px 6px 12px var(--shadow-dark), -6px -6px 12px var(--shadow-light)` — Cards, secondary buttons, icon buttons |
| Subtle Raised | `--shadow-raised-sm` | `3px 3px 7px var(--shadow-dark), -3px -3px 7px var(--shadow-light)` — Select triggers, avatars, small pills |
| Elevated | `--shadow-elevated` | `9px 9px 18px var(--shadow-dark), -9px -9px 18px var(--shadow-light)` — Login focal card, dialogs, sheets, popovers, toasts |
| Hover | `--shadow-hover` | `7px 7px 14px var(--shadow-dark), -7px -7px 14px var(--shadow-light)` — Interactive card/button hover lift |
| Recessed | `--shadow-recessed` | `inset 4px 4px 8px var(--shadow-dark), inset -4px -4px 8px var(--shadow-light)` — Text inputs, textareas, tabs track, grouped wells |
| Pressed | `--shadow-pressed` | `inset 3px 3px 6px var(--shadow-dark), inset -3px -3px 6px var(--shadow-light)` — Active depressed button state |
| Selected | `--shadow-selected` | `inset 3px 3px 6px rgba(173,182,196,0.92), inset -3px -3px 6px rgba(255,255,255,0.95)` paired with green border/icon |
| Primary Raised | `--shadow-primary-raised` | Neutral outer shadow + subtle white inner top-left highlight (no grey inset shadows on green) |
| Primary Pressed | `--shadow-primary-pressed` | Deep green inner shadow (`rgba(16,54,36,0.58)`) + soft green highlight |

**Shadow Hygiene Rules**:
- Never clip shadows with tight `overflow-hidden` wrappers around raised elements.
- Do not stack heavy raised cards inside raised cards; use recessed wells or subtle groove separators (`Separator`) inside cards.
- Use simple readable lists/tables with subtle dividers for dense transaction rows rather than per-row drop shadows.

---

## 4. Typography, Spacing & Corner Radii

- **Fonts**: `Geist` (`--font-geist-sans`) for UI/headings and `Geist Mono` (`--font-geist-mono`) for technical tokens.
- **Financial Values**: Always rendered with `.tabular-nums-inr` (`font-variant-numeric: tabular-nums`) and `en-IN` formatting via `formatINR()` (`₹500.00`, `₹12,500.00`, `₹1,25,000.00`).
- **Spacing Scale**: 4px base grid (`4px`, `8px`, `12px`, `16px`, `24px`, `32px`). Interactive primary targets maintain at least `44px` (`h-11` / `size-11`) height/tap size on mobile.
- **Corner Radii**:
  - Small controls (checkboxes, badges): `8px–10px` (`--radius-control: 0.5625rem`)
  - Standard buttons & inputs: `12px–14px` (`--radius-button` / `--radius-input: 0.75rem`)
  - Cards: `16px` (`--radius-card: 1rem`)
  - Dialogs & sheets: `20px` (`--radius-dialog: 1.25rem`)
  - Circular icon buttons & avatars: `9999px` (`rounded-full`)

---

## 5. Component Inventory & Interaction States

### Buttons (`src/components/ui/button.tsx`, `icon-button.tsx`)
- `primary` / `default`: Deep green raised CTA (`#287653`) with white text.
- `secondary`: Soft neutral grey raised button (`#E8EBEF`).
- `pressed`: Inset depressed tactile state.
- `selected`: Inset selected surface + `2px` green border + green text/icon (never color alone).
- `destructive`: Restrained `#B64336` raised action.
- `disabled`: Flat `--disabled-bg`, readable `--disabled-fg`, subtle border, no misleading raised shadow.
- `IconButton`: Supports `shape="square"` (`rounded-[14px]`) and `shape="circle"` (`rounded-full`), requiring `aria-label`.

### Form Controls (`src/components/ui/`)
- `Input` / `Textarea`: Recessed inset surfaces with crisp placeholder contrast, `aria-invalid` destructive ring, and visible keyboard focus ring.
- `SearchInput`: Soft raised container matching the reference search bar (with optional `elevation="recessed"`), leading `Search` icon, and clear button.
- `Select`: Raised Neumorphic trigger with elevated popover menu.
- `Switch`: Recessed neutral pill track when `OFF`, green recessed track when `ON`, and a 3D lit circular thumb (`--shadow-knob-thumb`).
- `Checkbox`: Soft raised square with green checkmark when checked.
- `RadioGroup`: Raised outer ring transitioning to recessed ring with inner green indicator dot.
- `Tabs`: Recessed segmented track with raised green-accented active tab.
- `Slider`: Included exclusively for `/dev/design-system` visual verification; omitted from real financial forms.

### Cards & Shared Components (`src/components/ui/card.tsx`, `src/components/shared/`)
- Card variants: `standard`, `elevated`, `recessed`, `interactive`, `alert` (`neutral`, `success`, `warning`, `destructive`, `info`).
- Shared components: `PageHeader`, `SectionHeader`, `AmountDisplay`, `StatusBadge`, `EmptyState`, `ErrorState`, `LoadingState`, `ConfirmActionDialog`, `AccessDenied`, `ResponsiveContainer`, `PhasePlaceholder`, `AuthGuard`.

---

## 6. Navigation & Shells

- **Admin Shell (`src/components/layouts/admin-shell.tsx`)**:
  - Desktop (`lg+`): Left soft neutral `#E8EBEF` sidebar separated by subtle depth (no dark-green sidebar). Primary items: `Home`, `History`, `Reports`, `Staff`, `Settings`; operations group: `Daily Closing`, `Notifications`.
  - Mobile (`< lg`): Compact top header with slide-over `Sheet` drawer + 5-item bottom navigation bar with safe-area padding.
- **Staff Shell (`src/components/layouts/staff-shell.tsx`)**:
  - Mobile-first compact header displaying current staff identity and assigned department.
  - Bottom navigation (`Home`, `Today`, `Closing`, `Profile`) on mobile (`< md`) with safe-area padding; clean horizontal nav on desktop (`md+`).
  - Zero admin navigation, historical reports, or handover controls exposed.

---

## 7. Accessibility & Responsive Rules

- All body/supporting/status text meets WCAG AA contrast on `#E8EBEF`.
- Interactive boundaries pair shadows with subtle translucent white/grey borders (`border-white/55` or `border-[var(--border)]`) so controls remain clearly perceptible on low-contrast displays.
- Selected states always combine colour with shape/icon/border/weight changes.
- `@media (prefers-reduced-motion: reduce)` disables transitions and pulse animations.
- Verified structurally for responsive widths `320px`, `375px`, `390px`, `430px`, `768px`, `1024px`, and `1440px` without fixed screen widths or horizontal overflow (`overflow-x-hidden` guard on `body` + fluid responsive containers).

---

## 8. Design System Preview

Run the development server (`npm run dev`) and open:

- `http://localhost:3000/dev/design-system`

The `/dev/design-system` route is intentionally excluded from Admin/Staff navigation and returns `404` (`notFound()`) outside `NODE_ENV === "development"`.

## Phase 12.5

Retain the raised and inset surfaces. Use darker semantic colors, visible input edges and keyboard focus, 44px common action targets and at least 16px mobile inputs. Allow headers to wrap and dialogs to scroll within the dynamic viewport. Respect safe areas and reduced motion. Use pressed buttons for filters and tabs for actual panels. Check labelled targets separately on touch hardware. [Measurements](qa/phase-12/codex/12.5/MEASUREMENTS.md) cover Chrome only.

## UI refresh, 28 December 2026

- **Rule of depth:** raised means press it (buttons, dropdowns, tiles, cards). Pressed in means type or tick it (inputs, search, checkboxes, tab tracks). Field edges are soft; the green focus ring and red error ring are the only strong outlines.
- **Shared controls, never browser defaults:** `Select`, `DatePicker`, `FilePicker`, `AmountInput`, `PasswordInput`, `ChoiceGroup`, `Checkbox`. Forms use `noValidate` with inline messages.
- **Shared layout:** `CashEquation` (opening + cash in - expenses - handover), `FilterPanel`, `FormActions`, `PageSkeleton`.
- **Feedback:** every save and failure raises a toast (`useErrorToast` for failures). Removing, deactivating or discarding asks first through `ConfirmActionDialog`.
- **Colour:** red is for expenses, errors and destructive actions. A handover is a transfer, so it stays neutral. Text is 12px or larger in sentence case.
- **Charts:** Recharts, with `ChartTooltip` and `ChartSwatch`. `--chart-cash-in` and `--chart-expense` mean money in and out; `--chart-1` to `--chart-6` tell categories apart, and any further category uses `--chart-other`. The figures must also be readable without the chart.
- Browsers do not allow a custom dialog when a tab is closed, so the native unsaved-changes prompt remains there.
