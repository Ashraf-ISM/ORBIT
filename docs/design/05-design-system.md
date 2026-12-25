# E. Design System Specification — "ORBIT Design Language"

Status: **Draft v0.1** · Implementation target: Tailwind CSS v4 `@theme` tokens + CSS variables, shadcn/ui primitives restyled with ORBIT tokens.

> Inspiration is the calm precision of premium OS interfaces; the identity is original. No Apple logos, SF Symbols, proprietary fonts or copied layouts.

## 1. Brand

| Element | Definition |
|---|---|
| Name | ORBIT (wordmark uppercase, letter-spacing +6%) |
| Mark | A thin ring with a single offset dot ("a body in orbit"); works at 16 px; monochrome + primary variants |
| Voice | Calm, precise, encouraging. Never shaming, never hype. Numbers before adjectives. |
| Personality words | Clarity · Trust · Intelligence · Simplicity · Precision |

Copy rules: sentence case for UI; verbs on buttons ("Add transaction", not "Submit"); errors say what happened + how to fix; AI content always labeled.

## 2. Color tokens

Defined in OKLCH for perceptual consistency. Semantic tokens are the **only** colors components may use; raw palette is internal.

### 2.1 Core palette (internal)
| Name | Hue | Use |
|---|---|---|
| `orbit` (primary) | Indigo-blue, h≈265 | Brand, primary actions, focus |
| `nebula` (secondary/accent) | Violet, h≈300 | AI surfaces, highlights |
| `neutral` | Cool gray, h≈260, low chroma | Surfaces, text, borders |
| `success` | Green h≈150 | Completion, income |
| `warning` | Amber h≈75 | Thresholds, overdue |
| `danger` | Red h≈25 | Destructive, over budget, errors |
| `info` | Cyan h≈220 | Neutral info |

### 2.2 Semantic tokens

| Token | Light | Dark | Notes |
|---|---|---|---|
| `--background` | oklch(0.985 0.002 260) | oklch(0.16 0.006 260) | App canvas |
| `--surface` | oklch(1 0 0) | oklch(0.205 0.008 260) | Cards |
| `--surface-raised` | oklch(1 0 0) | oklch(0.245 0.01 260) | Popovers, dialogs |
| `--surface-sunken` | oklch(0.965 0.003 260) | oklch(0.135 0.005 260) | Inputs, wells |
| `--border` | oklch(0.91 0.005 260) | oklch(0.30 0.01 260) | Hairlines |
| `--border-strong` | oklch(0.84 0.008 260) | oklch(0.40 0.012 260) | Inputs |
| `--text-primary` | oklch(0.21 0.01 260) | oklch(0.96 0.004 260) | ≥ 7:1 on surface |
| `--text-secondary` | oklch(0.45 0.012 260) | oklch(0.76 0.01 260) | ≥ 4.5:1 |
| `--text-tertiary` | oklch(0.56 0.01 260) | oklch(0.64 0.01 260) | ≥ 4.5:1 on surface; never on sunken for body text |
| `--primary` | oklch(0.52 0.19 265) | oklch(0.68 0.16 265) | |
| `--primary-foreground` | oklch(0.99 0 0) | oklch(0.16 0.02 265) | |
| `--primary-soft` | oklch(0.95 0.03 265) | oklch(0.28 0.06 265) | Selected rows, chips |
| `--accent-ai` | oklch(0.55 0.2 300) | oklch(0.72 0.15 300) | AI only |
| `--success` / `--warning` / `--danger` / `--info` | L≈0.55 C≈0.15 | L≈0.72 C≈0.14 | Each with `-soft` and `-foreground` |
| `--focus-ring` | `--primary` @ 3 px + 2 px offset | same | Never removed |
| `--money-income` | `--success` | | |
| `--money-expense` | `--text-primary` (not red) | | Spending isn't an error; red reserved for over-budget |

All pairs must pass WCAG AA contrast; verified by an automated token contrast test (Phase 1).

### 2.3 Chart palette
Eight categorical colors, chosen for color-vision-deficiency separation and identical lightness steps in both themes: `--chart-1` indigo · `--chart-2` teal · `--chart-3` amber · `--chart-4` rose · `--chart-5` violet · `--chart-6` lime · `--chart-7` sky · `--chart-8` slate. Charts never rely on color alone: labels, patterns or direct annotation are provided, and every chart has a data-table alternative ("View as table").

## 3. Typography

| Item | Value |
|---|---|
| Typeface | **Inter** (variable, via `next/font`, self-hosted, `display: swap`), fallback `system-ui` |
| Numerals | `font-variant-numeric: tabular-nums` for all money, tables, timers |
| Monospace | **JetBrains Mono** for code blocks in notes |
| Scale (rem) | `display` 2.25/1.1/650 · `h1` 1.75/1.2/650 · `h2` 1.375/1.3/600 · `h3` 1.125/1.4/600 · `body` 0.9375/1.55/400 · `body-sm` 0.8125/1.5/400 · `label` 0.8125/1.3/500 · `caption` 0.75/1.4/400 · `metric` 1.75/1.1/600 tabular |
| Rules | One h1 per page; ≤ 3 weights on a screen; line length ≤ 72ch for prose; min body 15 px on mobile |

## 4. Spacing, layout, radius, elevation

| Token group | Values |
|---|---|
| Spacing (4 px base) | `0.5`=2 · `1`=4 · `2`=8 · `3`=12 · `4`=16 · `5`=20 · `6`=24 · `8`=32 · `10`=40 · `12`=48 · `16`=64 |
| Page padding | mobile 16 · tablet 24 · desktop 32 |
| Card padding | 16 (compact) / 20 (default) / 24 (feature) |
| Grid | 12-column, 24 px gutter desktop; dashboard widget grid 1/2/3/4 columns at <768/768/1024/1440 |
| Breakpoints | `sm` 640 · `md` 768 · `lg` 1024 · `xl` 1280 · `2xl` 1536 |
| Radius | `xs` 4 · `sm` 6 · `md` 10 (inputs, buttons) · `lg` 14 (cards) · `xl` 20 (sheets, dialogs) · `full` |
| Shadows | `shadow-1` 0 1px 2px rgb(0 0 0 / .04) · `shadow-2` 0 2px 8px rgb(0 0 0 / .06) · `shadow-3` 0 8px 24px rgb(0 0 0 / .10). Dark mode uses border + lighter surface instead of heavier shadows. |
| Borders | 1 px `--border`; dividers inside cards use `--border` at 60% |
| Touch targets | ≥ 44 × 44 px on touch; ≥ 32 px desktop dense controls (with 24 px minimum target per WCAG 2.2 2.5.8) |
| Sidebar | 264 px expanded, 72 px collapsed |
| AI panel | 380–520 px resizable |

## 5. Motion

| Token | Value | Use |
|---|---|---|
| `--duration-fast` | 120 ms | Hover, press, toggles |
| `--duration-base` | 200 ms | Popovers, tabs, list insert |
| `--duration-slow` | 320 ms | Sheets, dialogs, page-level transitions |
| `--ease-standard` | cubic-bezier(0.2, 0, 0, 1) | Default |
| `--ease-emphasized` | cubic-bezier(0.3, 0, 0, 1.2) | Completion check, goal reached (subtle) |

Rules: animate opacity/transform only; no animation > 400 ms; `prefers-reduced-motion: reduce` → durations to 0 except essential progress indicators; no auto-playing decorative motion.

## 6. Iconography
Lucide React only, 1.5 px stroke, sizes 16/20/24. Icons accompany labels; icon-only buttons require `aria-label` and tooltip. Module icons: Dashboard `LayoutGrid`, Finance `Wallet`, Planner `CalendarCheck`, Growth `Sprout`, Vault `Library`, Career `Briefcase`, Journal `NotebookPen`, AI `Sparkles`, Analytics `ChartLine`, Settings `Settings`.

## 7. Component inventory

### 7.1 Primitives (shadcn/ui, restyled)
Button (primary/secondary/ghost/destructive/link; sm/md/lg; loading state), Input, Textarea, Select, Combobox, Checkbox, Radio, Switch, Slider, DatePicker (date-only) / DateTimePicker, Dialog, AlertDialog, Sheet, Drawer (mobile), Popover, Tooltip, DropdownMenu, ContextMenu, Command, Tabs, Accordion, Badge, Avatar, Progress, Skeleton, Toast (Sonner), Table, Form (RHF integration), Separator, ScrollArea, Calendar.

### 7.2 ORBIT composites (`src/components/shared`, `layout`, `charts`)
| Component | Responsibility |
|---|---|
| `AppShell` | Sidebar/bottom nav, top bar, AI panel slot, skip link, offline banner |
| `PageHeader` | Title, description, actions, breadcrumbs |
| `ModuleTabs` | Secondary navigation, URL-driven |
| `StatCard` | Label, metric, delta (with direction + text, not color only), sparkline |
| `MoneyText` | Formats `{amount: string, currency}` via `Intl.NumberFormat(locale, {style:'currency'})`; tabular; never accepts `number` |
| `DateText` / `RelativeDate` | Date-only vs instant aware, user tz |
| `EmptyState` | Icon, title, explanation, primary action |
| `ErrorState` | Message, retry, support reference id |
| `PermissionState` | Not found / no access / plan-locked (upgrade CTA) |
| `ConfirmDialog` | Destructive confirmation; optional type-to-confirm |
| `DataList` | Table ≥ 768 px, card list < 768 px; selection; keyboard nav; empty/loading built-in |
| `FilterBar` | URL-synced filters, chips, reset |
| `QuickAdd` | Command-palette launcher + mobile FAB; opens module forms |
| `WidgetGrid` / `Widget` | Dashboard layout, hide/reorder, per-widget suspense + error boundary |
| `ChartCard` | Title, period selector, chart, "View as table", empty state |
| `ProgressRing` / `ProgressBar` | With accessible text value |
| `HabitHeatmap` | Calendar grid with `aria-label` per cell |
| `MarkdownEditor` | Notes/journal editor (see D-013) |
| `AIPanel`, `AIMessage`, `AIPreviewCard`, `AIDisclaimer` | AI surfaces using `--accent-ai` |
| `UsageMeter` | Quota display (AI, storage) |

### 7.3 Component rules
- Components receive typed props; no data fetching inside primitives.
- Feature components live in `src/features/<module>/components`; promoted to `shared` only when used by ≥ 2 modules.
- Max ~200 lines per component file; split otherwise.

## 8. Required UX states (pattern library)

| State | Pattern |
|---|---|
| Loading | Skeleton matching final layout (no spinners for content); route-level `loading.tsx`; buttons show inline spinner + disabled |
| Empty | `EmptyState` with *why it's empty* and one primary action; filtered-empty variant "No results for these filters — Clear filters" |
| Error | Route `error.tsx` with retry; inline field errors; toasts only for transient failures |
| Success | Toast for create/update/delete with **Undo** where reversible (delete within 5 s uses deferred commit only for non-financial items; finance deletes use confirm dialog) |
| Validation | Inline under field, on blur + submit; summary at top for long forms; `aria-invalid` + `aria-describedby` |
| Destructive | `ConfirmDialog`; type-to-confirm for account deletion and bulk deletes > 20 items |
| Disabled | Visible reason via tooltip/help text |
| Permission denied | `PermissionState` (404-style for foreign IDs, upgrade card for plan-gated) |
| Offline | Persistent banner "You're offline — changes can't be saved" (or "will sync" where queueing exists) |

## 9. Accessibility checklist (WCAG 2.2 AA target)
- Semantic landmarks (`header`, `nav`, `main`, `aside`); skip-to-content link.
- Visible focus on every interactive element (2.4.7, 2.4.11 focus not obscured — sticky headers offset).
- Keyboard: all drag-and-drop has keyboard alternatives (2.5.7 dragging movements).
- Target size ≥ 24 px (2.5.8); consistent help location (3.2.6); no redundant entry in multi-step forms (3.3.7); accessible authentication — allow paste and password managers (3.3.8).
- Forms: visible labels, autocomplete attributes, error identification.
- Charts: text summary + table alternative.
- Color never sole carrier of meaning; contrast verified for tokens in both themes.
- Live regions for toasts and AI streaming (polite), not for every token.
- Respect reduced motion and text zoom to 200%.

## 10. Low-fidelity wireframes

These are structure references; high-fidelity interactive prototypes are built in Step 2 (Design).

### 10.1 Dashboard — desktop
```
┌──────────┬──────────────────────────────────────────────────────┬────────────┐
│ ◯ ORBIT  │ [⌘K Search…]                     (+)  🔔  ✦AI  (RA) │  ✦ ORBIT AI │
│          ├──────────────────────────────────────────────────────┤            │
│ ▣ Dash   │ Good evening, Riya            Fri, 25 Dec 2026  [⚙]  │ Ask about  │
│ ◫ Finance│ ┌─Net position──┐┌─Income vs exp─┐┌─Upcoming bills──┐│ your data… │
│ ✓ Planner│ │ ₹1,24,500 INR ││ ▇▇ ▅▅ (Dec)   ││ Rent  · 1 Jan   ││            │
│ ⚘ Growth │ │ +₹8,200 vs Nov││ In ₹85k Out ₹62k│ EMI   · 5 Jan   ││ [Suggested]│
│ ▤ Vault  │ └───────────────┘└───────────────┘└────────────────┘│ • Spending │
│ ⌂ Career │ ┌─Today (4)─────────────┐┌─Habits 3/5──┐┌─Goals────┐ │   this mo. │
│ ✎ Journal│ │ ○ Pay electricity bill │| ●●●○○       ││ ▓▓▓░ 62% │ │ • Plan my  │
│ ✦ AI     │ │ ○ DSA practice  ⏱      ││ Read  ✔     ││ ▓░░░ 20% │ │   week     │
│ ◔ Analyt.│ └────────────────────────┘└─────────────┘└──────────┘ │            │
│          │ ┌─Weekly insights───────────────────────────────────┐ │ [Message ▸]│
│ ⚙ Setting│ │ Food spend is 18% above your 3-month average (₹…) │ │ AI may be  │
│ «        │ └───────────────────────────────────────────────────┘ │ wrong.     │
└──────────┴──────────────────────────────────────────────────────┴────────────┘
```

### 10.2 Dashboard — mobile
```
┌──────────────────────────┐
│ ORBIT        🔍   🔔     │
│ Good evening, Riya       │
│ ┌──────────────────────┐ │
│ │ Net position ₹1,24,500│ │
│ └──────────────────────┘ │
│ ┌ Today (4) ───────────┐ │
│ │ ○ Pay electricity     │ │
│ └──────────────────────┘ │
│ ┌ Habits 3/5 ──────────┐ │
│ └──────────────────────┘ │
│                     (+)  │
├──────────────────────────┤
│ ⌂Home ◫Fin ✓Plan ✦AI ⋯More│
└──────────────────────────┘
```

### 10.3 Transactions — desktop
```
Finance  [Overview][Transactions][Accounts][Budgets][Savings][Loans][Analytics]
[Dec 2026 ▾] [All accounts ▾] [Category ▾] [Type ▾] [Search…]      [Import][+ Add]
Filtered: In ₹85,000.00 · Out ₹62,340.50 (INR)
┌─☐─┬─Date──────┬─Description───────┬─Category──┬─Account───┬────────Amount─┐
│ ☐ │ 24 Dec    │ Big Basket        │ Food      │ HDFC Sav. │   −₹1,240.00 │
│ ☐ │ 24 Dec    │ Transfer → Wallet │ Transfer  │ HDFC→Paytm│      ₹500.00 │
│ ☐ │ 01 Dec    │ Salary            │ Salary    │ HDFC Sav. │  +₹85,000.00 │
└───┴───────────┴───────────────────┴───────────┴───────────┴──────────────┘
                                                        [Load more]
```

### 10.4 AI transaction preview card
```
┌ ✦ Proposed transaction ─────────────────────┐
│ Expense   ₹450.00 INR                       │
│ Date      Fri, 25 Dec 2026 (today)          │
│ Category  Food ▾        Account  Cash ▾     │
│ Note      Groceries                          │
│ [Edit in form]          [Cancel] [Confirm ✓] │
└──────────────── Expires in 15 min ──────────┘
```
