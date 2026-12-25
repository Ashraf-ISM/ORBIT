# D. Information Architecture & Route Map

Status: **Draft v0.1**

## 1. Navigation model

| Level | Desktop (≥ 1024 px) | Mobile / tablet (< 1024 px) |
|---|---|---|
| Primary | Collapsible left sidebar: Dashboard, Finance, Planner, Growth, Vault, Career, Journal, AI, Analytics | Bottom nav (5): **Home**, **Finance**, **Planner**, **AI**, **More** (sheet with Growth, Vault, Career, Journal, Analytics, Settings) |
| Secondary | Module sub-nav as horizontal tabs under page header | Same tabs, horizontally scrollable |
| Global | Top bar: search (⌘/Ctrl K), quick-add (+), notifications, AI panel toggle, profile menu | Top bar: title, search icon, notifications; quick-add FAB above bottom nav |
| Contextual | Right AI panel (resizable, closable, remembers state) | AI opens as full-screen route `/ai` |

## 2. Sitemap

```mermaid
flowchart TD
  ROOT["/"] --> PUB[Public]
  ROOT --> AUTH[Auth]
  ROOT --> WS[Workspace - protected]
  PUB --> P1["/ (landing)"] & P2["/pricing"] & P3["/privacy"] & P4["/terms"] & P5["/refund-policy"] & P6["/contact"] & P7["/offline"]
  AUTH --> A1["/login"] & A2["/signup"] & A3["/forgot-password"] & A4["/reset-password"] & A5["/verify-email"] & A6["/auth/confirm"] & A7["/auth/callback"]
  WS --> D["/dashboard"]
  WS --> N["/notifications"]
  WS --> F["/finance"] --> F1["/transactions"] & F2["/accounts"] & F3["/budgets"] & F4["/savings"] & F5["/loans"] & F6["/categories"] & F7["/import"] & F8["/analytics"] & F9["/recurring"]
  WS --> PL["/planner"] --> PL1["/upcoming"] & PL2["/tasks"] & PL3["/board"] & PL4["/calendar"] & PL5["/focus"] & PL6["/review"]
  WS --> G["/growth"] --> G1["/habits"] & G2["/goals"] & G3["/analytics"]
  WS --> V["/vault"] --> V1["/notes"] & V2["/documents"]
  WS --> C["/career"] --> C1["/skills"] & C2["/projects"] & C3["/certifications"] & C4["/interviews"]
  WS --> J["/journal"] --> J1["/calendar"]
  WS --> AI["/ai"]
  WS --> AN["/analytics"]
  WS --> S["/settings"] --> S1["/profile"] & S2["/appearance"] & S3["/notifications"] & S4["/privacy"] & S5["/security"] & S6["/billing"] & S7["/data"]
  WS --> O["/onboarding"]
```

## 3. Route table

All workspace routes live in `src/app/(workspace)/…`, require an authenticated, email-verified session, and render inside the App Shell. `[id]` params are UUIDs validated with Zod; unknown/foreign IDs render **404** (never reveal existence of other users' records).

| Route | Purpose | Key data | Phase |
|---|---|---|---|
| `/` | Marketing landing (public) | — | 1 (minimal), 6 |
| `/pricing` | Plans (public) | `plans`, `plan_prices`, `plan_features` | 6 |
| `/privacy`, `/terms` | Legal (public) | static | 1 (draft), 7a |
| `/refund-policy`, `/contact` | Razorpay KYC & DPDP grievance/contact compliance (public) | static | 4 (draft for KYC), 6 |
| `/offline` | PWA offline fallback | static | 1 |
| `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email` | Auth pages | — | 1 |
| `/auth/confirm` (route handler) | Email OTP/token-hash verification | — | 1 |
| `/auth/callback` (route handler) | OAuth PKCE code exchange (server-only BFF, `ADR-03`) | — | 1 (ready), S |
| `/onboarding`, `/onboarding/consent` | First-run setup & mandatory consent gate for OAuth/unconsented users (`ADR-05`) | profile, settings | 1 |
| `/notifications` | Full in-app notification history (complements top-bar popover) | notifications | 2 |
| `/dashboard` | Widgets | many (parallel fetch) | 2 → 5 |
| `/finance` | Finance overview | balances, month summary, upcoming | 3 |
| `/finance/transactions` | List + filters (`?from&to&account&category&type&q&cursor`) | transactions | 3 |
| `/finance/transactions/[id]` | Detail + audit history + attachments | transaction, audit_logs | 3 |
| `/finance/accounts`, `/finance/accounts/[id]` | Accounts, account ledger | accounts, balances | 3 |
| `/finance/budgets`, `/finance/budgets/[id]` | Budgets list/history, detail | budgets, budget_lines | 3 |
| `/finance/savings`, `/finance/savings/[id]` | Savings goals | savings_goals, contributions | 3 |
| `/finance/loans`, `/finance/loans/[id]` | Loans | loans, loan_payments | 3 |
| `/finance/recurring` | Recurring rules | recurring_transaction_rules | 3 |
| `/finance/categories` | Categories | finance_categories | 3 |
| `/finance/import` | CSV import wizard | import batches | 3 |
| `/finance/analytics` | Charts | `finance_*` RPCs | 3 |
| `/planner` | **Today** view | tasks, events | 2 |
| `/planner/upcoming` | Next 14 days grouped by day | tasks, events | 2 |
| `/planner/tasks` | All tasks with `?view=all|completed|overdue` + filters | tasks | 2 |
| `/planner/tasks/[id]` | Task detail (also opens as sheet) | task, subtasks, reminders | 2 |
| `/planner/board` | Kanban | tasks | 2 |
| `/planner/calendar` | `?view=month|week|day&date=YYYY-MM-DD` | events, exceptions, tasks | 2 |
| `/planner/focus` | Focus timer + history | focus_sessions | 2 (S) |
| `/planner/review` | Daily plan / weekly review | planning_reviews | 2 (S) |
| `/growth` → `/growth/habits` | Habits today + list | habits, habit_logs | 2 |
| `/growth/habits/[id]` | Heatmap, streaks, analysis | habit_logs | 2 |
| `/growth/goals`, `/growth/goals/[id]` | Goals, milestones, reflections | goals, goal_milestones | 2 |
| `/growth/analytics` | Growth analytics | aggregates | 2 |
| `/vault` → `/vault/notes` | Notes list + folders | notes, note_folders | 2 |
| `/vault/notes/[id]` | Editor | note, note_versions | 2 / 4 |
| `/vault/documents`, `/vault/documents/[id]` | Documents, preview | documents | 4 |
| `/career` | Overview | skills, projects, goals | 4 |
| `/career/skills`, `/career/projects`, `/career/projects/[id]`, `/career/certifications`, `/career/interviews` | Career records | respective tables | 4 |
| `/journal`, `/journal/[id]`, `/journal/calendar` | Journal | journal_entries | 4 |
| `/ai`, `/ai/[conversationId]` | AI chat | ai_conversations, ai_messages | 5 |
| `/analytics` | Cross-module personal analytics | aggregates | 3 → 5 |
| `/settings/profile` | Name, avatar, tz, currency, week start | profiles | 1 |
| `/settings/appearance` | Theme (light/dark/system) | user_settings | 1 |
| `/settings/notifications` | Channels/types | user_settings | 2 |
| `/settings/privacy` | AI scopes, history, memory, analytics consent, journal preview | user_settings | 1 (shell) / 5 |
| `/settings/security` | Change password, sessions sign-out | auth | 1 |
| `/settings/billing` | Plan, usage, payment history, cancel | subscriptions, payments, usage_records | 6 |
| `/settings/data` | Export, delete account | — | 1 (delete) / 4 (full export) |

Route handlers (`/api/...`) are specified in [API & server actions](../api/09-api-and-server-actions.md).

## 4. View definitions

All "today/overdue" logic uses `today_local = (now() AT TIME ZONE profile.timezone)::date`, computed server-side.

| View | Definition |
|---|---|
| Today | status ∉ {done, cancelled} AND (scheduled_date = today_local OR due_date = today_local); plus an "Overdue" section |
| Overdue | status ∉ {done, cancelled} AND due_date < today_local (or due_at < now()) |
| Upcoming | status ∉ {done, cancelled} AND COALESCE(scheduled_date, due_date) BETWEEN today_local+1 AND today_local+14 |
| All | status ∉ {done, cancelled}; sort by due_date nulls last, priority desc |
| Completed | status = done; sort by completed_at desc |
| Board | all non-cancelled tasks (done column shows last 14 days) grouped by status, ordered by sort_key |
| Upcoming bills | recurring expense rules with next_occurrence_date ≤ today_local+7 + active loans with next_due_date ≤ today_local+7 |

## 5. Global search scope

| Entity | Fields | Included when |
|---|---|---|
| Tasks | title, description, tags | always |
| Notes | title, content, tags | not archived (toggle to include) |
| Transactions | description, notes, tags | always |
| Documents | name, tags, extracted text (if extracted) | always |
| Goals / Projects / Skills | title/name, description | always |
| Journal | title, content | only if user enables "Include journal in search" (default off) |

## 6. Content hierarchy per page (template)

1. **Page header**: title, short description (first visit), primary action, secondary actions menu.
2. **Sub-navigation tabs** (module).
3. **Filter bar** (when list): chips + "More filters" sheet on mobile; filter state in URL.
4. **Summary strip** (optional): 2–4 stat cards.
5. **Content**: list/table/grid/chart; tables collapse to cards < 768 px.
6. **Pagination / load more**.
