# ORBIT — Release Notes

## `v0.3.0-phase3` (2026-12-26 — Phase 3 Personal Finance)

### Added
- **Database Migration & pgTAP Suite (`0008_finance.sql`, `ADR-02`, `ADR-07`, `ADR-08`):**
  - 13 RLS-enforced tables (`finance_accounts`, `finance_categories`, `import_batches`, `import_previews`, `recurring_transaction_rules`, `transactions`, `account_transfers`, `budgets`, `budget_lines`, `savings_goals`, `savings_contributions`, `loans`, `loan_payments`) with composite ownership/currency/kind FKs and `NUMERIC(19,4)` money storage (`D-003`).
  - Applied deferred FK `user_settings.default_account_id -> finance_accounts(id, user_id)` (`ADR-02`), updated `private.handle_new_user()` to seed 14 default finance categories (including `Loan & EMI` marked `is_debt_repayment = true`), and backfilled existing profiles idempotently.
  - Added integrity triggers (currency/category-kind immutability, `opening_balance_date` forward-move guard `F-33`, transaction/transfer date ≥ opening date, savings net floor ≥ 0, loan outstanding floor ≥ 0), automatic `public.audit_logs` triggers on `transactions`, `account_transfers`, and `loan_payments`, authoritative `SECURITY INVOKER` views/RPCs (`account_balances`, `finance_period_summary`, `finance_category_breakdown`, `finance_monthly_trend`, `budget_status`, `savings_goal_status`, `loan_status`, `record_loan_payment`, `bulk_delete_transactions`, `bulk_recategorize_transactions`, `delete_import_batch`), hourly recurring materializer `private.materialize_recurring_transactions()`, and extended `public.search_workspace()` to search transactions.
  - Added 20-assertion pgTAP suite (`supabase/tests/0008_finance_rls.test.sql`) and shared golden calculation vectors (`tests/fixtures/finance/vectors.json`, `D-031`).
- **Pure Decimal Finance Engine (`src/features/finance/domain/**`):** Zero-float `decimal.js` calculation mirrors (`99.31%` line coverage), RFC-4180 CSV parser/exporter (`87.39%` line coverage) supporting Indian bank dual `Withdrawal`/`Deposit` columns, pure SHA-256 duplicate fingerprinting, Indian Financial Year (`Apr 1 – Mar 31`) analytics presets, and CWE-1236 Excel formula-injection neutralization.
- **Complete Finance Workspace (15 App Router routes + 2 API Route Handlers):**
  - Overview (`/finance`), Accounts (`/finance/accounts`, `/finance/accounts/[id]` unified transactions + transfers ledger, credit-card outstanding display), Transactions (`/finance/transactions` with keyset pagination, filtered per-currency totals, bulk recategorize/delete, duplicate, transfers section, `/finance/transactions/[id]` with `audit_logs` timeline), Budgets (`/finance/budgets`, `/finance/budgets/[id]`, Copy to Next Month, excluded other-currency count flag), Savings Goals (`/finance/savings`, `/finance/savings/[id]`), Loans & EMIs (`/finance/loans`, `/finance/loans/[id]` with atomic principal/interest/fees + same-currency linked expense tx), Recurring Bills (`/finance/recurring` with one-click Confirm & Skip), Categories (`/finance/categories`), CSV Import (`/finance/import` via `POST /api/finance/import/preview` + `import_previews` + monthly `finance.csv_import` quota + 24h Undo), CSV Export (`GET /api/finance/transactions/export` UTF-8 BOM), and Finance Analytics (`/finance/analytics` with Indian FY & Exclude Debt Repayment toggle).
- **Cross-Module Integration:** Live `Financial Overview` widget on `/dashboard` (`DASH-02`), live Financial Summary on `/analytics` (`ANL-01` v1), optional first finance account setup in `/onboarding` (`ONB-01` v2), transactions in `⌘K` Global Search, restored strict `src/types/database.ts` (`0001–0008`), and safer atomic `npm run db:types` script in `package.json`.

### Pending Verification
- Push Phase 3 migration `0008_finance.sql` to linked `orbit-dev` (`npx supabase db push`) and push commit to GitHub to run CI `database-rls` (pgTAP `0001–0008`) and `e2e-smoke` (`phase1-smoke`, `phase2-routes`, `phase3-finance-routes`).

---

## `v0.2.0-phase2` (2026-12-26 — Phase 2 Core Workspace)

### Added
- **Database Migrations & pgTAP Suites (`0004–0007`, `ADR-02`, `ADR-13`):**
  - `0004_growth.sql`: `goals`, `goal_milestones`, `habits` (with `last_reminded_on`), `habit_logs` (timezone-aware date trigger), composite FKs, and strict RLS.
  - `0005_planning.sql`: `tasks`, `subtasks`, `calendar_events`, `calendar_event_exceptions`, `reminders`, `notifications` (`ADR-13` select/delete + `read_at`-only update), `focus_sessions`, `planning_reviews`, and `planning_review_tasks` join table (`F-26`).
  - `0006_notes.sql`: `note_folders` (depth ≤ 5 + cycle trigger), `notes` (optimistic concurrency `revision`), and `note_versions` (`ADR-13` select-only + ≥ 5 min snapshot cooldown keeping newest 50).
  - `0007_search_v1_and_reminders_cron.sql`: `SECURITY INVOKER` `search_workspace` RPC + `private.dispatch_reminders()` (with optional `pg_cron` schedule).
- **Dashboard v1 (`/dashboard`) & Analytics v0 (`/analytics`):** Contextual local greeting, live summary stats, configurable/reorderable widgets persisted to `user_settings.dashboard_layout`, shared Quick-Add dialog (`+`), and rule-based Weekly Insights citing exact real numbers.
- **Planner (`/planner/**`):** Today, Upcoming (14d), Tasks (`all`/`overdue`/`completed` + search/priority filters), Task detail (subtasks, recurrence rules, goal linking, reminders), Kanban Board (drag-and-drop + keyboard Left/Right/Up/Down persisting fractional `sort_key`), Month/Week/Day Calendar (DST-safe recurrence expansion + single-occurrence exceptions), persistent Focus Timer (`PLAN-10`), and Daily Plan / Weekly Review (`PLAN-09`).
- **Growth (`/growth/**`):** Non-punitive Habits board (daily, N/week, specific weekdays, Done/Count+/Skip/Undo), Habit detail (12-week heatmap, current/best streak, 30-day consistency, neutral weekday missed-day breakdown), Goals (milestones/numeric/tasks/manual progress modes, reorderable milestones, Markdown reflections), and Growth Analytics.
- **Vault Notes (`/vault/notes/**`):** Nested folders (≤ 5 levels), full-text search with snippets, resolved `D-013` lossless Markdown editor (Write/Split/Preview, formatting toolbar, clickable checklists, zero `dangerouslySetInnerHTML`), 1-second debounced autosave with optimistic-concurrency conflict resolution dialog, and revision history restore.
- **Global Platform (`SET-02`, `SET-04`, `SET-07`):** `⌘K` / `Ctrl+K` Global Search command palette across tasks, goals, and notes; Top-bar Notification Bell popover + `/notifications` history + `/settings/notifications` preferences.

### Pending Verification
- Push Phase 2 migrations `0004–0007` to linked `orbit-dev` (`npx supabase db push`) and push commit to GitHub to run CI `database-rls` (pgTAP `0001–0007`) and `e2e-smoke` (`phase1-smoke` + `phase2-routes`).

---

## `v0.1.0-phase1` (2026-12-26 — Phase 1 Foundation)

### Added
- **Project & Stack (`ADR-09`):** Scaffolded Next.js `16.5.3` (App Router, `src/proxy.ts`), React `19.3.1`, TypeScript `6.0.3` strict mode, Tailwind CSS `4.3.5`, ESLint `10.17.0` with architectural layer & admin-allowlist import boundaries, Prettier, Vitest `5.1.2`, and Playwright `1.66.1`.
- **Design System & Step 2 Workbench (`ADR-14`):** Centralized OKLCH light/dark semantic tokens (`src/config/tokens.ts`, `src/app/globals.css`) with automated WCAG 2.2 AA contrast verification, zero-FOUC server-cookie + `<meta name="color-scheme">` theme switching, native `<dialog>` `ConfirmDialog`, accessible UI primitives, and interactive `/design-system` workbench.
- **Responsive App Shell:** Collapsible desktop sidebar, mobile 5-tab bottom navigation + overflow sheet, top bar, contextual AI panel slot, skip link, offline banner, and honest Phase N module shells.
- **Server-Only BFF Auth & Consent Gate (`ADR-03`, `ADR-05`):** `httpOnly: true` cookie enforcement, `src/proxy.ts` session refresh & protection, `/login`, `/signup` (separate 18+, Terms, Privacy checkboxes), `/verify-email`, `/auth/confirm`, `/auth/callback`, `/forgot-password`, `/reset-password`, `/onboarding/consent`, `/onboarding`, and `/settings/{profile,appearance,privacy,security,data}` (including password-verified account deletion).
- **Database Migrations & pgTAP Suite (`ADR-02`, `ADR-04`, `ADR-13`):** `0001_extensions_and_helpers.sql`, `0002_identity.sql`, `0003_saas_core.sql`, local native-Postgres `_local_auth_stub.sql`, dev `seed.sql`, and pgTAP RLS + direct-PostgREST + quota-overflow + non-cascading payment anonymization test suites.
- **Shared Infrastructure:** `defineAction()`, `lib/entitlements` + `<PlanGate>`, `lib/money` (`decimal.js`), `lib/dates` (`@date-fns/tz`), `pino` redacted logger, `lib/env.ts`, static-only PWA (`manifest.ts`, `public/sw.js`, `/offline`), and GitHub Actions CI (`.github/workflows/ci.yml`).

### Known Pending Host Verification
- Local NTFS environment compatibility (symlinks, `chmod`, native `inotify`, Next.js `16.5.3` Turbopack dev server + `47ms–449ms` HMR, lint, typecheck, `32/32` Vitest tests, and `next build`) is verified in-place at `/media/ashraf/𝓐𝓢𝓗𝓡𝓐𝓕1/ORBIT`. Remaining host steps to close Phase 1: apply local Git NTFS settings, link Hosted Supabase Dev (`orbit-dev`) + `npx supabase db push`, and push to GitHub to run CI (`database-rls` pgTAP + `e2e-smoke`) ([dev-environment-setup.md](../architecture/dev-environment-setup.md)).
