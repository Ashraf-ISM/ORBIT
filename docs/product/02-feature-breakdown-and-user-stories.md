# B. Feature Breakdown & User Stories

Status: **Draft v0.1** · Requirements source: [PRD](./01-prd.md)

Story IDs are stable and referenced by tests (`@story FIN-03`) and the [backlog](./backlog-and-checklist.md). Priority: M/S/L as in the PRD. Acceptance criteria (AC) are written so they can be automated.

Common AC applied to **every** story (not repeated below):
- **C1** Input validated by the shared Zod schema on client and server; server is authoritative.
- **C2** Only the owner can read/write the data (RLS + server authz).
- **C3** Loading, empty, error, success and disabled states exist; destructive actions confirm.
- **C4** Works at 360 px width and with keyboard only; labels announced by screen readers.
- **C5** Mutations revalidate affected views; no stale totals after a change.

---

## Epic AUTH — Authentication & account

| ID | Story | AC | P |
|---|---|---|---|
| AUTH-01 | As a visitor I can register with email + password so that I get a private workspace. | Password ≥ 10 chars, checked against Supabase leaked-password protection; must confirm 18+ and accept **separate** Terms of Service and Privacy Policy consents (`ADR-05`); verification email sent; no workspace access until verified. | M |
| AUTH-02 | As a user I can verify my email via link. | Link exchanges token server-side (`/auth/confirm`), sets `httpOnly: true` BFF cookies (`ADR-03`), redirects to onboarding; expired link shows resend option. | M |
| AUTH-03 | As a user I can log in and out. | Generic error on bad credentials (no user enumeration); rate-limited; logout clears `httpOnly` session cookies server-side and redirects to `/login`. | M |
| AUTH-04 | As a user I can reset a forgotten password. | Request always returns the same message; reset link valid once; new password policy enforced; all other sessions revoked. | M |
| AUTH-05 | As a user my workspace routes are protected. | Unauthenticated requests to `/(workspace)` redirect to `/login?next=…` (only same-origin relative `next` accepted); verified users lacking consents redirect to `/onboarding/consent` (`ADR-05`). | M |
| AUTH-06 | As a user I can edit my profile (name, avatar, time zone, currency, week start). | Avatar ≤ 2 MB, JPEG/PNG/WebP, stored privately; time zone must be a valid IANA name. | M |
| AUTH-07 | As a user I can delete my account. | Requires password re-entry and typing `DELETE`; cancels active subscription first; anonymizes non-cascading payment records (`ADR-04`, subject to `OQ-05`); deletes storage objects and personal rows; signs out; confirmation email. | M |
| AUTH-08 | As a user I can export all my data. | Generates export package (JSON per module + original documents) within 5 min (`ADR-08` finalized before Phase 4); download link is a signed URL valid 15 min. | M |
| AUTH-09 | As a user I can sign in with Google. | Server-side PKCE `/auth/callback` (`ADR-03`); starts with nullable consents and is gated at `/onboarding/consent` for 18+ & separate ToS/Privacy acceptance (`ADR-05`). | S |
| ONB-01 | As a new user I'm guided through onboarding. | Phase 1: profile basics + pick modules to show on dashboard (skippable after required consent gate); Phase 3 adds optional first finance account step. | M |

## Epic DASH — Dashboard

| ID | Story | AC | P |
|---|---|---|---|
| DASH-01 | See a contextual greeting with today's date. | Uses profile time zone; greeting by local hour (morning/afternoon/evening). | M |
| DASH-02 | See finance widgets (net position, income vs expense, spending trend, savings, upcoming bills). | Values match finance module queries exactly (shared queries); grouped per currency; empty state links to "Add account". | M |
| DASH-03 | See today's tasks and upcoming events. | Today = tasks with scheduled or due date = local today, plus overdue count; events next 7 days. | M |
| DASH-04 | See habit, goal, notes, journal and career summaries. | Journal widget shows date + title only; hidden when "hide journal previews" is on. | M |
| DASH-05 | Rearrange / hide widgets. | Drag handle + keyboard "move up/down"; layout persists to `user_settings.dashboard_layout`; "Reset layout" available. | M |
| DASH-06 | Quick-add a task, expense, note, journal entry or habit check-in. | Opens the same forms used in modules (no duplicated logic). | M |
| DASH-07 | See weekly insights. | Rule-based insights computed from real data; each insight cites its numbers; none shown if insufficient data. | M |
| DASH-08 | See AI weekly review. | Plus entitlement; generated on demand or weekly; stored in `ai_insights`; labeled "AI-generated". | S |

## Epic FIN — Personal finance

| ID | Story | AC | P |
|---|---|---|---|
| FIN-01 | Create/edit/archive accounts. | Fields per PRD; currency immutable once the account has transactions or transfers; archived accounts hidden from pickers but kept in history. | M |
| FIN-02 | Record an income or expense. | Amount > 0 with ≤ currency minor-unit decimals; category kind must match type; account currency is used; date defaults to local today. | M |
| FIN-03 | Edit, duplicate, delete transactions. | Edit/delete write an audit record (old/new); duplicate pre-fills form with today's date. | M |
| FIN-04 | Search, filter and paginate transactions. | Filters: date range, account(s), category(ies), type, text, tags; keyset pagination 50/page; totals for current filter shown per currency. | M |
| FIN-05 | Transfer money between my accounts. | Same-currency: one amount; cross-currency: both amounts required, implied rate shown; excluded from income/expense analytics. | M |
| FIN-06 | Manage categories. | Seeded defaults on signup; rename/recolor; categories in use can be archived not deleted; merge category S. | M |
| FIN-07 | Set up recurring transactions. | Frequency daily/weekly/monthly/yearly + interval, start/end; monthly on 29–31 clamps to month end; auto-post creates the transaction on the due date (local) exactly once; "due" mode surfaces it in Upcoming bills for one-tap confirm. | M |
| FIN-08 | Create a budget with category limits. | Monthly or custom range; single currency; spent = expenses in that currency/categories/date range; warning at threshold %, over-budget state; history list; "Copy to next month". | M |
| FIN-09 | Track savings goals. | Contributions (+) and withdrawals (−); progress = Σcontributions / target; auto-complete prompt at 100%. | M |
| FIN-10 | Track loans and EMIs. | Outstanding = opening outstanding − Σ principal components; recording a payment can create a linked expense transaction; next due date advances. | M |
| FIN-11 | See finance analytics. | Monthly income/expense trend (12 mo), category donut, savings rate, cash flow, balances, budget utilization, loan progress, period-over-period; all per currency; numbers reconcile with transaction list. | M basic / S advanced |
| FIN-12 | Import transactions from CSV. | Upload ≤ 5 MB, row quota per plan (`finance.csv_import` checked on preview, consumed atomically on commit); map columns; date format selection; preview with validation errors per row; duplicate detection via fingerprint; commit is atomic per batch; undo batch within 24 h. | M |
| FIN-13 | Export transactions to CSV. | Respects current filters; amounts as plain decimals; UTF-8 with BOM for Excel. | M |
| FIN-14 | Bulk delete / recategorize. | Selection count shown; confirmation; single DB transaction; audit per row. | M |
| FIN-15 | Attach a receipt to a transaction. | Uses vault upload pipeline; counted toward storage quota. | S |

## Epic PLAN — Planner, tasks & calendar

| ID | Story | AC | P |
|---|---|---|---|
| PLAN-01 | Create/edit tasks with full fields. | Title required ≤ 300; due time optional; tags ≤ 20. | M |
| PLAN-02 | Add subtasks and check them off. | Reorderable; progress "2/5" on task row. | M |
| PLAN-03 | Make a task recurring. | On completion, next instance created with dates shifted per rule; history keeps completed instances. | M |
| PLAN-04 | Use Today / Upcoming / All / Completed / Overdue views. | Definitions in [IA doc §4](./04-information-architecture.md#4-view-definitions); counts in sidebar. | M |
| PLAN-05 | Use a Kanban board. | Columns by status; drag and keyboard move; order persists (fractional `sort_key`). | M |
| PLAN-06 | Use calendar month/week/day views with events and tasks. | Times displayed in profile time zone; all-day events are date-only; DST-safe. | M |
| PLAN-07 | Create recurring events and edit one/this-and-following/all occurrences. | Exceptions stored per occurrence. | M |
| PLAN-08 | Get reminders. | In-app notification at reminder time (±1 min); web push if enabled. | M / S |
| PLAN-09 | Plan my day and review my week. | Daily plan: pick tasks for today; weekly review: completed, slipped, next-week focus; saved to `planning_reviews`. | S |
| PLAN-10 | Run a focus session on a task. | Timer survives tab reload; saved with duration. | S |
| PLAN-11 | Drag a task onto the calendar to schedule it. | Updates `scheduled_date` (and optional time block event). | S |

## Epic GROW — Habits & goals

| ID | Story | AC | P |
|---|---|---|---|
| GROW-01 | Create a habit with a schedule. | Daily, N per week, or specific weekdays; optional count target; reminder time. | M |
| GROW-02 | Check in / skip a habit for a date. | One log per habit per local date; skip = rest day; undo available. | M |
| GROW-03 | See streaks and consistency. | Rules in [schema §6](../database/07-database-schema.md#6-growth-semantics); copy never shames ("Welcome back — pick up where you left off"). | M |
| GROW-04 | See history heatmap and missed-day analysis. | Weekday breakdown of misses; suggestions are neutral. | M |
| GROW-05 | Create goals with milestones and progress mode. | Progress auto-calculated for milestone/numeric modes. | M |
| GROW-06 | Add reflections to goals. | Markdown; timestamped. | M |
| GROW-07 | See growth analytics. | Weekly/monthly consistency, goals completed, activity trend. | M |

## Epic VAULT — Notes & documents

| ID | Story | AC | P |
|---|---|---|---|
| VLT-01 | Write notes with a rich markdown editor. | Headings, lists, checklists, code, links, tables; markdown round-trips losslessly for supported syntax. | M |
| VLT-02 | Autosave notes safely. | Debounced 1 s; optimistic concurrency via `revision`; conflict dialog if edited elsewhere; "Saved" indicator. | M |
| VLT-03 | Organize with folders, tags, pins, favorites, archive. | Nested folders ≤ 5 levels. | M |
| VLT-04 | Search notes. | Full-text over title + content; results highlight matches. | M |
| VLT-05 | Restore an older version. | Last 50 revisions; restore creates a new revision. | S |
| VLT-06 | Upload documents. | Allowed types and size per plan; server verifies type by magic bytes; quota checked before upload URL is issued. | M |
| VLT-07 | Preview/download documents. | PDF + image preview; download via 60 s signed URL; never public. | M |
| VLT-08 | See storage usage. | Used / quota bar in Vault and Settings. | M |
| VLT-09 | Ask AI about a document / summarize / extract / save as note. | Requires `ai_access_documents`; text extraction stored privately; answer cites the document. | M (Phase 5) |

## Epic CAR — Career

| ID | Story | AC | P |
|---|---|---|---|
| CAR-01 | Track skills with proficiency and practice logs. | Levels 1–5 with descriptors; last practiced = latest log date. | M |
| CAR-02 | Manage projects with milestones, tasks, skills, attachments. | Progress by milestones, tasks or manual. | M |
| CAR-03 | Track certifications. | Expiry reminders 30 days before (in-app). | M |
| CAR-04 | Track interviews/applications. | Stage pipeline; next step date shows on calendar. | M |
| CAR-05 | Build a learning roadmap. | Goal (category learning) with milestones linked to skills. | M |
| CAR-06 | Keep portfolio records. | Projects flagged portfolio with https links. | M |
| CAR-07 | Store and manage resume documents in Career. | Surfaces vault documents of kind `resume` with version labels, upload, preview, and download via Vault pipeline. | M |

## Epic JRN — Journal

| ID | Story | AC | P |
|---|---|---|---|
| JRN-01 | Write a journal entry for a date. | Defaults to local today; multiple per day allowed. | M |
| JRN-02 | Tag, mood-label, favorite, search entries. | Mood optional, 5-point scale with neutral words. | M |
| JRN-03 | Browse by calendar. | Month grid shows days with entries. | M |
| JRN-04 | Export entries. | Markdown ZIP or JSON. | M |
| JRN-05 | Control AI access to the journal. | Off by default; enabling shows explanation; disabling takes effect immediately for new requests. | M |

## Epic AI — ORBIT AI

| ID | Story | AC | P |
|---|---|---|---|
| AI-01 | Grant AI consent and scopes on first use. | Nothing sent to the model before consent; scopes per domain; changeable in Settings → Privacy. | M |
| AI-02 | Ask questions about my data. | Answers use read tools only within granted scopes; numbers come from tool results, not model arithmetic. | M |
| AI-03 | Add a transaction in natural language. | Spec workflow; preview card shows amount, currency, date, account, category; edit-in-form option; nothing saved before confirm. | M |
| AI-04 | Ask AI to draft tasks / a weekly plan / a study plan. | Preview list with checkboxes; confirm creates selected tasks via planner service. | M |
| AI-05 | Summarize notes/documents. | Scope check; long docs chunked; summary can be saved as a note (confirm). | M |
| AI-06 | Review habits and goals. | Supportive tone; cites log data. | M |
| AI-07 | Manage conversations. | List, rename, delete one, delete all; history off = conversation not persisted. | M |
| AI-08 | See my AI usage. | Remaining messages this period; friendly limit-reached state with upgrade path (R2). | M |
| AI-09 | Get weekly/monthly AI reports. | Plus+; stored in `ai_insights`. | S |

## Epic BILL — Subscriptions

| ID | Story | AC | P |
|---|---|---|---|
| BILL-01 | Compare plans on a pricing page. | Prices from `plan_prices`; GST treatment stated (OQ-04). | M (R2) |
| BILL-02 | Upgrade via Razorpay. | Checkout opened from server-created subscription; entitlements change only after verified webhook; pending state shown meanwhile. | M (R2) |
| BILL-03 | See billing status and payment history. | Status, renewal date, invoices. | M (R2) |
| BILL-04 | Cancel subscription. | Cancel at period end; access until `current_period_end`; downgrade handles over-quota gracefully (read-only, no deletion). | M (R2) |

## Epic SET — Settings & platform

| ID | Story | AC | P |
|---|---|---|---|
| SET-01 | Switch theme light/dark/system. | Persisted to `user_settings` + cookie to avoid flash; respects `prefers-color-scheme`. | M |
| SET-02 | Manage notification preferences. | Per channel per type. | M |
| SET-03 | Manage privacy (AI scopes, analytics consent, journal preview). | Changes audited. | M |
| SET-04 | Use global search. | Cmd/Ctrl+K; results grouped by module; keyboard navigable. | M |
| SET-05 | Install as PWA and see offline status. | Manifest valid (Lighthouse installable); offline banner; offline page for uncached routes. | M |
| SET-06 | Quick-add while offline. | Queued in IndexedDB with client UUID; synced idempotently; conflicts surfaced. | S |
| SET-07 | View and manage in-app notifications. | Top-bar notification popover + `/notifications` history; unread badge; mark read / mark all read / delete; links jump to target entity. | M |
| ANL-01 | View cross-module personal analytics at `/analytics`. | Unified view combining finance summaries (Phase 3), task completion & habit consistency (Phase 2), goals, and career activity (Phase 4) with shared date-range filters; numbers reconcile with module screens. | M |
