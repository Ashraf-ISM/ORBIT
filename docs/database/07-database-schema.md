# G. Database Design — ERD & Schema Reference

Status: **Draft v0.1 — design for review; DDL is written and tested in Phase 1** (no untested schema ships).
Engine: Supabase PostgreSQL 15+ (uses `ON DELETE SET NULL (col)` column lists and `NULLS NOT DISTINCT`, both PG15+).

## 1. Conventions

| Rule | Detail |
|---|---|
| Schema | Application tables in `public`; private helpers in `private` schema (not exposed by PostgREST) |
| Primary keys | `id uuid primary key default gen_random_uuid()` (plans use text keys `free/plus/pro`) |
| Ownership | Every user-owned table has `user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade` |
| Ownership key | Every user-owned parent table declares `unique (id, user_id)` so children can reference `(parent_id, user_id)` — **composite FKs make cross-user relationships impossible** (a FK alone does not; FK checks bypass RLS) |
| Timestamps | `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` maintained by trigger `private.set_updated_at()` |
| Money | `numeric(19,4)`; currency `char(3)` checked `~ '^[A-Z]{3}$'`; scale per currency validated in app (INR 2, JPY 0, KWD 3) |
| Date-only | `date` — calendar dates in the user's local time zone (transaction_date, due_date, log_date, entry_date) |
| Instants | `timestamptz` — real moments (created_at, due_at, start_at, remind_at) |
| Time zone | `profiles.timezone` IANA name, validated against `pg_timezone_names` by trigger |
| Text limits | `check (char_length(x) between a and b)` on all free text |
| Tags | `text[]` (≤ 20 items, each 1–40 chars, lowercase, validated via `IMMUTABLE` function `private.is_valid_tags(text[])` since PostgreSQL `CHECK` forbids subqueries) + GIN index (D-012) |
| Ordering | `sort_key text collate "C"` (fractional indexing; `"C"` collation ensures SQL sort matches ASCII JS fractional-indexing order) |
| Expression uniqueness | Any `unique (..., lower(name))` below is implemented in DDL as `CREATE UNIQUE INDEX` (PostgreSQL table `UNIQUE` constraints do not accept expressions) |
| Full-text | `fts tsvector generated always as (...) stored` using `simple` config (multilingual-safe; D-014) + GIN |
| Enums | Postgres enum types for stable sets; `text + check` for sets likely to change |
| Naming | snake_case, plural tables, `<table>_<cols>_idx`, `<table>_<cols>_key`, `<table>_<col>_fkey` |

**Standard columns** (abbreviated `STD` below): `id`, `user_id`, `created_at`, `updated_at`, and `unique (id, user_id)`.

## 2. ERD

### 2.1 Identity, settings, SaaS

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : "id"
  PROFILES ||--|| USER_SETTINGS : "user_id"
  PROFILES ||--o{ SUBSCRIPTIONS : has
  PLANS ||--o{ PLAN_FEATURES : defines
  PLANS ||--o{ PLAN_PRICES : priced
  PLANS ||--o{ SUBSCRIPTIONS : "plan_id"
  SUBSCRIPTIONS ||--o{ PAYMENTS : records
  PROFILES ||--o{ USAGE_RECORDS : meters
  PROFILES ||--o{ AUDIT_LOGS : "actor/owner"
  PROFILES ||--o{ NOTIFICATIONS : receives
  BILLING_EVENTS }o--o| SUBSCRIPTIONS : "processed into"
  PROFILES { uuid id PK text timezone char3 default_currency text locale }
  SUBSCRIPTIONS { uuid id PK uuid user_id FK text plan_id FK text status timestamptz current_period_end }
  PLAN_FEATURES { text plan_id PK text feature_key PK bool is_enabled bigint limit_value }
```

### 2.2 Finance

```mermaid
erDiagram
  PROFILES ||--o{ FINANCE_ACCOUNTS : owns
  PROFILES ||--o{ FINANCE_CATEGORIES : owns
  FINANCE_ACCOUNTS ||--o{ TRANSACTIONS : "account_id,user_id,currency"
  FINANCE_CATEGORIES ||--o{ TRANSACTIONS : "category_id,user_id,type=kind"
  FINANCE_ACCOUNTS ||--o{ ACCOUNT_TRANSFERS : "from / to"
  RECURRING_TRANSACTION_RULES ||--o{ TRANSACTIONS : materializes
  IMPORT_BATCHES ||--o{ TRANSACTIONS : imported
  BUDGETS ||--o{ BUDGET_LINES : contains
  FINANCE_CATEGORIES ||--o{ BUDGET_LINES : limits
  SAVINGS_GOALS ||--o{ SAVINGS_CONTRIBUTIONS : tracks
  LOANS ||--o{ LOAN_PAYMENTS : repaid
  TRANSACTIONS |o--o| LOAN_PAYMENTS : "linked expense"
  TRANSACTIONS ||--o{ TRANSACTION_ATTACHMENTS : has
  DOCUMENTS ||--o{ TRANSACTION_ATTACHMENTS : file
  TRANSACTIONS { uuid id PK uuid account_id FK uuid category_id FK cashflow_kind type numeric amount char3 currency date transaction_date }
  ACCOUNT_TRANSFERS { uuid id PK uuid from_account_id FK numeric from_amount uuid to_account_id FK numeric to_amount date transfer_date }
```

### 2.3 Planning & growth

```mermaid
erDiagram
  TASKS ||--o{ SUBTASKS : has
  TASKS ||--o{ REMINDERS : "task_id"
  CALENDAR_EVENTS ||--o{ REMINDERS : "event_id"
  CALENDAR_EVENTS ||--o{ CALENDAR_EVENT_EXCEPTIONS : overrides
  TASKS ||--o{ FOCUS_SESSIONS : "optional"
  PROJECTS ||--o{ TASKS : "project_id"
  GOALS ||--o{ TASKS : "goal_id"
  GOALS ||--o{ GOAL_MILESTONES : has
  GOALS ||--o{ HABITS : "goal_id"
  HABITS ||--o{ HABIT_LOGS : logs
  SKILLS ||--o{ GOAL_MILESTONES : "roadmap link"
  PROFILES ||--o{ PLANNING_REVIEWS : writes
```

### 2.4 Knowledge, career, journal, AI

```mermaid
erDiagram
  NOTE_FOLDERS ||--o{ NOTE_FOLDERS : parent
  NOTE_FOLDERS ||--o{ NOTES : contains
  NOTES ||--o{ NOTE_VERSIONS : versions
  DOCUMENT_FOLDERS ||--o{ DOCUMENT_FOLDERS : parent
  DOCUMENT_FOLDERS ||--o{ DOCUMENTS : contains
  SKILLS ||--o{ SKILL_LOGS : practiced
  PROJECTS ||--o{ PROJECT_MILESTONES : has
  PROJECTS ||--o{ PROJECT_SKILLS : uses
  SKILLS ||--o{ PROJECT_SKILLS : "used in"
  PROJECTS ||--o{ PROJECT_ATTACHMENTS : has
  DOCUMENTS ||--o{ PROJECT_ATTACHMENTS : file
  DOCUMENTS |o--o{ CERTIFICATIONS : proof
  PROFILES ||--o{ INTERVIEW_RECORDS : tracks
  PROFILES ||--o{ JOURNAL_ENTRIES : writes
  AI_CONVERSATIONS ||--o{ AI_MESSAGES : contains
  AI_CONVERSATIONS ||--o{ AI_ACTION_PROPOSALS : proposes
  PROFILES ||--o{ AI_INSIGHTS : receives
  PROFILES ||--o{ AI_MEMORIES : "opt-in only"
```

## 3. Enum types

| Type | Values |
|---|---|
| `cashflow_kind` | `income`, `expense` |
| `account_type` | `cash`, `savings`, `current`, `wallet`, `credit_card`, `other` |
| `payment_method` | `cash`, `upi`, `debit_card`, `credit_card`, `net_banking`, `wallet`, `cheque`, `other` |
| `recurrence_freq` | `daily`, `weekly`, `monthly`, `yearly` |
| `transaction_source` | `manual`, `import`, `recurring`, `ai` |
| `task_status` | `todo`, `in_progress`, `done`, `cancelled` |
| `task_priority` | `none`, `low`, `medium`, `high`, `urgent` |
| `habit_schedule` | `daily`, `weekly_target`, `specific_days` |
| `habit_log_status` | `done`, `skipped` |
| `goal_status` | `active`, `paused`, `completed`, `archived` |
| `progress_mode` | `milestones`, `numeric`, `manual`, `tasks` |
| `mood_level` | `very_low`, `low`, `neutral`, `good`, `great` |
| `subscription_status` | `pending`, `trialing`, `active`, `past_due`, `cancelled`, `expired` |
| `ai_proposal_status` | `pending`, `confirmed`, `rejected`, `expired`, `failed` |
| `theme_pref` | `light`, `dark`, `system` |

## 4. Finance semantics

These definitions are normative. They are implemented once in SQL (functions/views below) and mirrored in `features/finance/domain` only for client previews; shared JSON test vectors (`tests/fixtures/finance/*.json`) run against **both** (D-031).

| Concept | Definition |
|---|---|
| **Transaction** | A single income or expense on one account. `amount > 0`; direction from `type`. Currency = account currency. |
| **Transfer** | Movement between two of the user's accounts (`account_transfers`). Never income or expense. Cross-currency transfers store both amounts; implied rate = `to_amount / from_amount` (display only). |
| **Account balance** (as of date D) | `opening_balance + Σ income(date ≤ D) − Σ expense(date ≤ D) + Σ transfers_in(date ≤ D) − Σ transfers_out(date ≤ D)`, only rows dated ≥ `opening_balance_date`. Rows dated before the opening date are rejected by trigger. |
| **Credit card balance** | Same formula; a negative balance means amount owed. UI shows `Outstanding = −balance` when negative and "Credit" when positive. |
| **Income (period)** | Σ amount of `income` transactions with `transaction_date` in period, per currency. Excludes transfers. |
| **Expenses (period)** | Σ amount of `expense` transactions in period, per currency. Includes loan EMI expense transactions (category flagged `is_debt_repayment`); "Spending excl. debt repayment" is an alternate analytics view. |
| **Net cash flow (period)** | Income − Expenses, per currency. |
| **Savings rate (period)** | `(Income − Expenses) / Income` when Income > 0, else *undefined* (shown as "—", never 0% or ∞). |
| **Liquid position** | Σ balances of active non-credit accounts, per currency. |
| **Net worth** | Σ balances of all active accounts (credit cards negative) − Σ outstanding of active loans, per currency. Savings-goal contributions are earmarks and **do not** change net worth. |
| **Budget spent** | Σ expense amounts in budget currency, in line categories, dated within `[start_date, end_date]`. Transactions in other currencies are excluded and counted in a "not included (other currency)" note. |
| **Budget utilization** | spent / limit per line and total; warning when ≥ `warning_threshold_pct`; over when > 100%. |
| **Savings goal current** | Σ `savings_contributions.amount` (withdrawals negative). Progress % = current / target, display-capped at 100%. |
| **Loan outstanding** | `opening_outstanding − Σ loan_payments.principal_component`. Never below 0 (check via trigger). |
| **Rounding** | All storage at 4 dp; display rounds half-even to currency minor units; aggregates computed at full precision then rounded once for display. |
| **FX** | No automatic conversion in MVP (D-007). |

## 5. Table reference

`STD` = standard columns. FK notation `(a, user_id) → t(id, user_id)` means a composite FK. Deletion behavior noted per FK.

### 5.1 Identity & settings

**profiles** — 1:1 with `auth.users`
| Column | Type | Constraints |
|---|---|---|
| id | uuid | PK, FK → auth.users(id) on delete cascade |
| display_name | text | 1–80 |
| avatar_path | text | null; object path in `avatars` bucket under `{id}/` |
| timezone | text | not null default `'Asia/Kolkata'`; valid IANA |
| locale | text | not null default `'en-IN'` |
| default_currency | char(3) | not null default `'INR'` |
| week_start | smallint | not null default 1 (ISO Monday), check 1..7 |
| age_confirmed_at | timestamptz | null initially for OAuth (`ADR-05`); 18+ attestation (`D-029`) enforced by server-side `/onboarding/consent` gate before workspace access |
| terms_accepted_at, privacy_accepted_at | timestamptz | null initially for OAuth (`ADR-05`); separate Terms of Service & Privacy Policy timestamps with `terms_version`, `privacy_version` text |
| onboarding_completed_at | timestamptz | null |
| created_at, updated_at | timestamptz | |

Created by `private.handle_new_user()` trigger on `auth.users` insert (SECURITY DEFINER, `search_path = ''`), which also inserts `user_settings`. Consent timestamps/versions supplied in email signup metadata are stored if valid; OAuth signups start with `NULL` consent columns and are gated server-side at `/onboarding/consent` until accepted via `accept_terms()` (`ADR-05`). Default `finance_categories` seeding is added to `handle_new_user()` in Phase 3 (`0008_finance`) alongside an idempotent backfill for existing profiles (`ADR-02`).

**user_settings** — 1:1
| Column | Type | Default |
|---|---|---|
| user_id | uuid | PK, FK → profiles on delete cascade |
| theme | theme_pref | `system` |
| dashboard_layout | jsonb | `'[]'` — validated by Zod (`{ widget, visible, order }[]`) |
| hide_journal_previews | boolean | false |
| include_journal_in_search | boolean | false |
| notification_prefs | jsonb | default channel map |
| ai_consented_at | timestamptz | null — no AI calls while null |
| ai_access_finance / _planner / _growth / _career | boolean | true (effective only after consent) |
| ai_access_notes / _documents | boolean | false |
| ai_access_journal | boolean | **false** |
| ai_history_enabled | boolean | true |
| ai_memory_enabled | boolean | false |
| analytics_consent | boolean | false |
| default_account_id | uuid | null; composite FK `(default_account_id, user_id) → finance_accounts` on delete set null (`default_account_id`) added in `0008_finance` (`ADR-02`) |
| updated_at | timestamptz | |

### 5.2 Finance

**finance_accounts** — `STD`
| Column | Type | Constraints |
|---|---|---|
| name | text | 1–80; unique `(user_id, lower(name))` |
| type | account_type | not null |
| currency | char(3) | not null; immutable once referenced (trigger) |
| opening_balance | numeric(19,4) | not null default 0 (any sign) |
| opening_balance_date | date | not null; `BEFORE UPDATE` trigger rejects moving forward past existing transactions/transfers (`F-33`) |
| institution | text | null, ≤ 80 |
| credit_limit | numeric(19,4) | null; only when type = credit_card; > 0 |
| is_active | boolean | default true |
| sort_key | text | |
| Extra unique | `(id, user_id, currency)` | target for currency-enforcing FKs |

**finance_categories** — `STD`
| Column | Type | Constraints |
|---|---|---|
| name | text | 1–40; unique `(user_id, kind, lower(name))` |
| kind | cashflow_kind | not null; immutable once referenced |
| icon, color | text | color must be a chart token name |
| is_debt_repayment | boolean | default false |
| is_default | boolean | seeded origin marker |
| archived_at | timestamptz | null |
| Extra unique | `(id, user_id, kind)` | target for kind-enforcing FKs |

Seeded defaults — expense: Food, Transport, Rent, Utilities, Shopping, Healthcare, Education, Entertainment, Loan & EMI (`is_debt_repayment`), Other; income: Salary, Freelance income, Investment income, Other income.

**transactions** — `STD`
| Column | Type | Constraints |
|---|---|---|
| account_id | uuid | not null; `(account_id, user_id, currency) → finance_accounts(id, user_id, currency)` on delete **restrict** |
| category_id | uuid | null; `(category_id, user_id, type) → finance_categories(id, user_id, kind)` on delete **set null (category_id)** |
| type | cashflow_kind | not null |
| amount | numeric(19,4) | check > 0 |
| currency | char(3) | not null (must equal account currency via FK) |
| transaction_date | date | not null; ≥ account opening_balance_date (trigger) |
| payment_method | payment_method | null |
| description | text | 0–200 |
| notes | text | 0–2000 |
| tags | text[] | default '{}' |
| source | transaction_source | default `manual` |
| recurring_rule_id | uuid | null; `(recurring_rule_id, user_id) → recurring_transaction_rules` on delete set null (recurring_rule_id) |
| occurrence_date | date | null; unique `(recurring_rule_id, occurrence_date)` — idempotent materialization |
| import_batch_id | uuid | null; `(import_batch_id, user_id) → import_batches` on delete cascade (batch undo) |
| import_fingerprint | text | null; unique `(user_id, import_fingerprint)` where not null |
| client_id | uuid | null; unique `(user_id, client_id)` — idempotency for offline queue / double submit |
| fts | tsvector | generated from description, notes |

Indexes: `(user_id, transaction_date desc, id desc)` keyset; `(user_id, account_id, transaction_date)`; `(user_id, category_id, transaction_date)`; `(user_id, type, currency, transaction_date)`; GIN `fts`; GIN `tags`.

**account_transfers** — `STD`
| Column | Type | Constraints |
|---|---|---|
| from_account_id, from_currency | uuid, char(3) | `(from_account_id, user_id, from_currency) → finance_accounts(id,user_id,currency)` restrict |
| to_account_id, to_currency | uuid, char(3) | same pattern, restrict |
| from_amount, to_amount | numeric(19,4) | > 0; check `from_currency <> to_currency OR from_amount = to_amount` |
| transfer_date | date | not null; ≥ both accounts' opening dates |
| description, notes | text | limits as transactions |
| client_id | uuid | idempotency |
| Check | `from_account_id <> to_account_id` | |

Indexes: `(user_id, from_account_id, transfer_date)`, `(user_id, to_account_id, transfer_date)`, `(user_id, transfer_date desc, id desc)`.

**recurring_transaction_rules** — `STD`
| Column | Type | Constraints |
|---|---|---|
| account_id, currency | | composite FK as transactions, restrict |
| category_id, type | | composite FK as transactions, set null (category_id) |
| amount | numeric(19,4) | > 0 |
| description, payment_method | | |
| freq | recurrence_freq | not null |
| interval | smallint | 1–365 |
| by_weekday | smallint[] | ISO 1–7; weekly only |
| by_month_day | smallint | 1–31; monthly/yearly; clamps to month end |
| start_date, end_date | date | end ≥ start or null |
| next_occurrence_date | date | not null; maintained by materializer |
| auto_post | boolean | true = create transaction on due date; false = surface as "due" |
| is_active | boolean | |

Indexes: partial `(next_occurrence_date) where is_active and auto_post` (cron materializer), partial `(user_id, next_occurrence_date) where is_active` (upcoming bills).

**import_batches** — `STD`: `file_name`, `row_count`, `imported_count`, `skipped_count`, `status` (`committed`,`undone`), `undo_deadline timestamptz`.

**budgets** — `STD`
| Column | Type | Constraints |
|---|---|---|
| name | text | 1–80 |
| period_type | text | `monthly` \| `custom` |
| start_date, end_date | date | end ≥ start; monthly ⇒ first/last day of a month |
| currency | char(3) | not null |
| warning_threshold_pct | smallint | 1–100, default 80 |
| notes | text | |
| Unique | `(user_id, currency, start_date, end_date, lower(name))` | |

**budget_lines** — `STD` minus nothing
| Column | Type | Constraints |
|---|---|---|
| budget_id | uuid | `(budget_id, user_id) → budgets` cascade |
| category_id | uuid | `(category_id, user_id, category_kind) → finance_categories(id,user_id,kind)` cascade |
| category_kind | cashflow_kind | `generated always as ('expense') stored` — forces expense categories |
| limit_amount | numeric(19,4) | > 0 |
| Unique | `(budget_id, category_id)` | |

**savings_goals** — `STD`: `name` 1–80, `target_amount` > 0, `currency`, `target_date` null, `linked_account_id` null `(linked_account_id, user_id, currency) → finance_accounts` set null (linked_account_id), `status` (`active`,`completed`,`archived`), `completed_at`, `notes`. Extra unique `(id, user_id, currency)`.

**savings_contributions** — `STD`: `goal_id`+`currency` `(goal_id, user_id, currency) → savings_goals(id,user_id,currency)` cascade, `amount numeric(19,4)` check ≠ 0, `contribution_date date`, `note`.

**loans** — `STD`
| Column | Type | Constraints |
|---|---|---|
| name, lender | text | 1–80 |
| currency | char(3) | |
| principal_amount | numeric(19,4) | > 0 |
| opening_outstanding | numeric(19,4) | ≥ 0, ≤ principal; outstanding at tracking start |
| tracking_start_date | date | |
| interest_rate_annual_pct | numeric(7,4) | 0–100; informational (no amortization engine in MVP) |
| emi_amount | numeric(19,4) | null, > 0 |
| start_date | date | |
| tenure_months | smallint | 1–600 |
| next_due_date | date | null |
| status | text | `active` \| `closed` |
| Extra unique | `(id, user_id, currency)` | |

**loan_payments** — `STD`: `(loan_id, user_id, currency) → loans` cascade; `payment_date`; `amount` > 0; `principal_component`, `interest_component`, `fees_component` ≥ 0 with check sum = amount; `transaction_id` null, unique, `(transaction_id, user_id) → transactions` on delete set null (transaction_id); `note`.

**transaction_attachments** — `STD`: `(transaction_id, user_id) → transactions` cascade; `(document_id, user_id) → documents` cascade; unique `(transaction_id, document_id)`.

### 5.3 Planning

**tasks** — `STD`
| Column | Type | Constraints |
|---|---|---|
| title | text | 1–300 |
| description | text | ≤ 10 000 (markdown) |
| status | task_status | default `todo` |
| priority | task_priority | default `none` |
| due_date | date | null |
| due_at | timestamptz | null; if set, `due_date` = local date of due_at (set by service) |
| start_date, scheduled_date | date | null |
| tags | text[] | |
| project_id | uuid | `(project_id, user_id) → projects` set null (project_id) |
| goal_id | uuid | `(goal_id, user_id) → goals` set null (goal_id) |
| recurrence | jsonb | null; `{freq, interval, by_weekday?, by_month_day?, until?}` validated by Zod + DB check on keys |
| recurrence_series_id | uuid | null; groups instances |
| completed_at | timestamptz | check `(status = 'done') = (completed_at is not null)` |
| sort_key | text | kanban order within status |
| client_id | uuid | idempotency |
| fts | tsvector | title, description |

Indexes: `(user_id, status, due_date)`, `(user_id, scheduled_date)`, `(user_id, completed_at desc)`, `(user_id, project_id)`, GIN fts/tags.

**subtasks** — `STD`: `(task_id, user_id) → tasks` cascade, `title` 1–300, `is_done`, `completed_at`, `sort_key`.

**calendar_events** — `STD`
| Column | Type | Constraints |
|---|---|---|
| title | text | 1–200 |
| description, location | text | |
| all_day | boolean | |
| start_at, end_at | timestamptz | required when not all_day; end > start |
| start_date, end_date | date | required when all_day; end ≥ start (inclusive) |
| timezone | text | IANA, used to expand recurrence in local time |
| recurrence | jsonb | null; same shape as tasks |
| color | text | token name |

Indexes: `(user_id, start_at, end_at)`, `(user_id, start_date, end_date)`, partial `(user_id) where recurrence is not null`. Interview next steps (`interview_records.next_step_at`) are surfaced on the calendar via query union in `listEventsInRange` rather than an unverified polymorphic `source_id` column (`F-26`).

**calendar_event_exceptions** — `STD`: `(event_id, user_id) → calendar_events` cascade; `original_start text` (ISO date or instant identifying the occurrence); `is_cancelled`; override columns (`title`, `start_at`, `end_at`, `start_date`, `end_date`, `location`); unique `(event_id, original_start)`.

**reminders** — `STD`
| Column | Type | Constraints |
|---|---|---|
| task_id / event_id / certification_id | uuid | exactly one non-null (`num_nonnulls(...) = 1`); each composite FK cascade (`certification_id` FK added in `0010_career`) |
| remind_at | timestamptz | not null |
| channel | text | `in_app` \| `push` \| `email` |
| status | text | `pending`, `sent`, `dismissed`, `failed`; default pending |
| sent_at | timestamptz | |

Index: `(status, remind_at) where status = 'pending'` for the dispatcher. Habit reminders use `habits.reminder_time` with `habits.last_reminded_on date` deduplication so each daily reminder fires at most once.

**notifications** — `STD`: `kind` text, `title` 1–120, `body` ≤ 500, `link_path` (must start with `/` and not `//`), `read_at`. Inserted only by DB functions/jobs; users may select, update `read_at` (column grant), delete. Indexes: `(user_id, created_at desc)`, partial `(user_id) where read_at is null`.

**focus_sessions** — `STD`: `(task_id, user_id) → tasks` set null (task_id), `started_at`, `ended_at`, `planned_minutes` 1–240, `actual_seconds` ≥ 0, `status` (`completed`,`abandoned`), `note`.

**planning_reviews** — `STD`: `period` (`day`,`week`), `period_start date`, `notes` markdown, `completed_at`; unique `(user_id, period, period_start)`.

**planning_review_tasks** — `user_id`, `review_id`, `task_id`, `created_at`; PK `(review_id, task_id)`; composite FKs `(review_id, user_id) → planning_reviews` cascade and `(task_id, user_id) → tasks` cascade (replaces non-FK `uuid[]` to preserve composite-FK isolation, `F-26`).

### 5.4 Growth

**habits** — `STD`
| Column | Type | Constraints |
|---|---|---|
| name | text | 1–80 |
| description, icon, color | text | |
| schedule | habit_schedule | |
| target_per_week | smallint | 1–7, required iff weekly_target |
| days_of_week | smallint[] | ISO 1–7, required iff specific_days |
| target_count | smallint | 1–100, default 1 (per day) |
| start_date | date | |
| reminder_time | time | null (local time in profile tz) |
| last_reminded_on | date | null (dedupe key so daily habit reminder fires at most once) |
| goal_id | uuid | `(goal_id, user_id) → goals` set null (goal_id) |
| archived_at | timestamptz | |
| sort_key | text | |

**habit_logs** — `STD`: `(habit_id, user_id) → habits` cascade; `log_date date`; `status habit_log_status`; `count smallint` ≥ 0; `note` ≤ 500; unique `(habit_id, log_date)`; `log_date ≥ habits.start_date` and `log_date ≤ local today` enforced by trigger using the owner's profile time zone (not a CHECK — CHECK constraints must be immutable). Index: `(user_id, log_date)`.

**goals** — `STD`
| Column | Type | Constraints |
|---|---|---|
| title | text | 1–200 |
| description | text | |
| category | text | `personal`,`health`,`learning`,`career`,`finance`,`relationships`,`other` |
| horizon | text | `short_term` \| `long_term` |
| target_date | date | |
| status | goal_status | default active |
| progress_mode | progress_mode | `milestones`,`numeric`,`manual` (`tasks` allowed) |
| target_value, current_value | numeric(14,4) | numeric mode |
| unit | text | ≤ 20 |
| manual_progress | smallint | 0–100 |
| reflection | text | markdown |
| completed_at | timestamptz | |

**goal_milestones** — `STD`: `(goal_id, user_id) → goals` cascade; `title`; `due_date`; `completed_at`; `sort_key`; `(skill_id, user_id) → skills` set null (skill_id).

### 5.5 Knowledge (Vault)

**note_folders** / **document_folders** — `STD`: `name` 1–80; `parent_id` `(parent_id, user_id) → same table` cascade; `sort_key`; unique `(user_id, parent_id, lower(name)) nulls not distinct`; depth ≤ 5 and no cycles enforced by trigger.

**notes** — `STD`
| Column | Type | Constraints |
|---|---|---|
| folder_id | uuid | `(folder_id, user_id) → note_folders` set null (folder_id) |
| title | text | 0–200 (empty = "Untitled") |
| content_md | text | `octet_length ≤ 1 048 576` |
| tags | text[] | |
| is_pinned, is_favorite | boolean | |
| archived_at | timestamptz | |
| revision | integer | default 1; incremented on each save; updates require `revision = expected` (optimistic concurrency) |
| source_document_id | uuid | `(…, user_id) → documents` set null (source_document_id) |
| fts | tsvector | title + content |

**note_versions** — `STD`: `(note_id, user_id) → notes` cascade; `revision`; `title`; `content_md`; unique `(note_id, revision)`; trigger snapshots with a ≥ 5-minute cooldown per note (so 1 s autosave does not exhaust history) and keeps newest 50. Select-only for `authenticated` (`ADR-13`).

**documents** — `STD`
| Column | Type | Constraints |
|---|---|---|
| folder_id | uuid | `(folder_id, user_id) → document_folders` set null (folder_id) |
| name | text | 1–255 |
| kind | text | `general`,`resume`,`certificate`,`receipt`,`contract`,`other` |
| storage_bucket | text | default `vault` |
| storage_path | text | unique; `{user_id}/{document_id}/{sanitized_name}` |
| mime_type | text | allowlist check |
| size_bytes | bigint | > 0 |
| sha256 | text | null |
| status | text | `pending_upload`, `ready`, `failed` |
| tags | text[] | |
| extracted_text | text | null; AI/search, ≤ 2 MB |
| ai_summary | text | null |
| fts | tsvector | name + extracted_text |

Index: `(user_id) include (size_bytes) where status = 'ready'` for fast storage-quota calculation. Direct `INSERT` and `DELETE` on `public.documents` are **revoked** from `authenticated` (`ADR-13`) — creation (`requestUpload`) and deletion (`deleteDocument`) execute strictly via server services so storage objects cannot be orphaned and quotas cannot be bypassed. Privileged columns (`storage_path`, `storage_bucket`, `mime_type`, `size_bytes`, `sha256`, `status`, `extracted_text`) are **not** updatable by `authenticated` (column grants) — see [Security §4](../architecture/08-security-and-rls.md#4-privileged-columns-pattern).

**export_jobs** (Phase 4) — `STD`: `status` (`pending`,`processing`,`ready`,`failed`), `storage_path` text null (in `exports` bucket), `expires_at timestamptz`, `error_code` text null. Select-only for `authenticated`; written by export service.

### 5.6 Career

**skills** — `STD`: `name` 1–80 unique `(user_id, lower(name))`; `category` (`technical`,`soft`,`language`,`domain`,`tool`,`other`); `current_level`, `target_level` smallint 1–5; `notes_md`; `last_practiced_on date` (maintained by trigger from skill_logs).

**skill_logs** — `STD`: `(skill_id, user_id) → skills` cascade; `practiced_on date`; `minutes` 1–1440; `note`.

**projects** — `STD`: `name` 1–120; `description_md`; `status` (`planned`,`active`,`on_hold`,`completed`,`cancelled`); `start_date`, `target_date`, `completed_on`; `progress_mode` (`milestones`,`tasks`,`manual`); `manual_progress` 0–100; `is_portfolio`; `portfolio_url`, `repository_url` (https only, ≤ 500).

**project_milestones** — `STD`: `(project_id, user_id) → projects` cascade; `title`; `due_date`; `completed_at`; `sort_key`.

**project_skills** — `user_id`, `project_id`, `skill_id`, `created_at`; PK `(project_id, skill_id)`; both composite FKs cascade.

**project_attachments** — `STD`: `(project_id, user_id) → projects` cascade; `(document_id, user_id) → documents` cascade; unique pair.

**certifications** — `STD`: `name`, `issuer`, `issued_on`, `expires_on` (≥ issued_on), `credential_id`, `credential_url` (https), `(document_id, user_id) → documents` set null (document_id).

**interview_records** — `STD`: `company` 1–120, `role_title` 1–120, `stage` (`applied`,`screening`,`interviewing`,`offer`,`rejected`,`withdrawn`,`accepted`), `applied_on date`, `next_step_at timestamptz`, `job_url`, `notes_md`.

### 5.7 Journal

**journal_entries** — `STD`: `entry_date date`; `title` ≤ 200; `content_md` ≤ 1 MB; `mood mood_level` null; `tags`; `is_favorite`; `revision`; `fts`. Index `(user_id, entry_date desc)`.

### 5.8 AI

**ai_conversations** — `STD`: `title` ≤ 120, `archived_at`.

**ai_messages** — `STD`: `(conversation_id, user_id) → ai_conversations` cascade; `role` (`user`,`assistant`,`tool`); `content` text ≤ 100 KB; `tool_calls jsonb`; `model` text; `prompt_version` text; `input_tokens`, `output_tokens` int. Not written at all when `ai_history_enabled = false`.

**ai_action_proposals** — `STD`: `(conversation_id, user_id) → ai_conversations` set null (conversation_id); `tool_name` text; `payload jsonb` (validated); `status ai_proposal_status`; `expires_at` (now + 15 min); `decided_at`; `result_table`, `result_id`; `error_code`.

**ai_insights** — `STD`: `period` (`week`,`month`), `period_start date`, `content_md`, `model`, `data_scopes text[]`; unique `(user_id, period, period_start)`.

**ai_memories** — `STD`: `content` ≤ 500, `source_message_id` uuid null `(source_message_id, user_id) → ai_messages(id, user_id)` on delete set null (source_message_id). Only readable/writable when `ai_memory_enabled` (policy predicate). Deferred to Phase 8 unless prioritized.

### 5.9 SaaS & audit

**plans** — `id text` PK (`free`,`plus`,`pro`), `name`, `description`, `sort_order`, `is_active`. Public read.

**plan_prices** — `id uuid`; `plan_id → plans`; `interval` (`month`,`year`); `currency`; `amount numeric(19,4)`; `tax_inclusive boolean`; `provider` (`razorpay`,`stripe`); `provider_plan_id` unique; `is_active`. Public read.

**plan_features** — PK `(plan_id, feature_key)`; `is_enabled boolean`; `limit_value bigint` null = unlimited; `limit_period` (`day`,`month`,`lifetime`,`none`). Public read. Catalog in [Subscriptions doc](../architecture/11-subscriptions-and-entitlements.md).

**subscriptions** — `id`, `user_id uuid null references public.profiles(id) on delete set null`, `anonymized_user_hash text null` (populated on account deletion matching `private.account_deletions.user_hash`, `ADR-04`), `plan_id → plans`; `status subscription_status`; `provider`; `provider_customer_id`; `provider_subscription_id` unique; `price_id → plan_prices`; `current_period_start`, `current_period_end`; `cancel_at_period_end`; `cancelled_at`; `last_provider_event_at timestamptz` (monotonic webhook guard); `created_at`, `updated_at`. Partial unique: one row per `user_id` (where `user_id is not null`) with status in (`pending`,`trialing`,`active`,`past_due`). Users: select only where `user_id = (select auth.uid())` (anonymized `user_id IS NULL` rows are inaccessible to `authenticated`).

**payments** — `id`, `user_id uuid null references public.profiles(id) on delete set null`, `anonymized_user_hash text null` (`ADR-04` — separates legally required financial records from personal account data; exact statutory retention period & fields subject to legal counsel verification, `OQ-05`), `subscription_id uuid null references public.subscriptions(id) on delete set null`; `provider`; `provider_payment_id` unique; `amount numeric(19,4)`, `currency char(3)`; `status` (`captured`,`failed`,`refunded`); `paid_at`; `provider_invoice_id`; `created_at`, `updated_at`. Users: select only where `user_id = (select auth.uid())`.

**billing_events** — `id uuid`; `provider`; `provider_event_id`; `event_type`; `payload jsonb`; `received_at`; `processed_at`; `error`; unique `(provider, provider_event_id)`. RLS enabled, **no policies** (service role only). Payload retained 400 days then purged.

**usage_records** — `STD`: `feature_key`; `period_start date`; `quantity bigint` ≥ 0; unique `(user_id, feature_key, period_start)`. Users: select only; writes via `consume_usage()`.

**audit_logs** — `id bigint generated always as identity`; `user_id` (owner) FK → profiles cascade; `actor` (`user`,`ai`,`system`,`billing`); `action` text; `entity_table`; `entity_id uuid`; `old_data`, `new_data jsonb` (sensitive keys stripped); `created_at`. Index: `(user_id, entity_table, entity_id, created_at desc)`. Users: select own; no write grants; inserted by SECURITY DEFINER triggers/functions.

**rate_limits** (private schema) — `key text`, `window_start timestamptz`, `count int`; PK `(key, window_start)`.

**account_deletions** (private schema) — `user_hash text` (HMAC of user id), `deleted_at`, `reason_code`. Proof of erasure without retaining personal data.

## 6. Growth semantics

| Concept | Rule |
|---|---|
| Scheduled day | daily: every day ≥ start_date; specific_days: weekday ∈ days_of_week; weekly_target: evaluated per week (week_start from profile) |
| Done | log status `done` and `count ≥ target_count` |
| Skipped | intentional rest; neutral — neither breaks nor extends a streak, excluded from consistency denominator |
| Current streak (daily/specific_days) | consecutive scheduled days ending at the most recent scheduled day ≤ today that are done (skips transparent). Today unlogged does not break the streak until the day ends. |
| Current streak (weekly_target) | consecutive completed weeks (done count ≥ target) ending with last full week; current week counts if already met |
| Best streak | max historical streak |
| Consistency % (window N days) | done scheduled days / (scheduled days − skipped) in window; "—" when denominator is 0 |
| Goal progress | milestones: completed/total; numeric: clamp((current − 0)/target, 0, 1); manual: value; tasks: done/total linked tasks |

## 7. Functions, views, triggers (planned)

| Object | Kind | Security | Purpose |
|---|---|---|---|
| `private.set_updated_at()` | trigger | invoker | updated_at |
| `private.handle_new_user()` | trigger on auth.users | definer | profile, settings, default categories |
| `private.audit_row()` | trigger | definer | audit_logs for finance tables, user_settings privacy columns, subscriptions |
| `private.assert_*` triggers | trigger | invoker | opening-date checks, currency immutability, folder depth/cycles, loan outstanding ≥ 0 |
| `account_balances` | view `security_invoker = true` | invoker | per-account balance (amounts cast to text in API) |
| `finance_period_summary(from, to)` | function | invoker | income, expense, net, savings rate per currency |
| `finance_category_breakdown(from, to, kind)` | function | invoker | per-category totals |
| `finance_monthly_trend(months)` | function | invoker | series per currency |
| `budget_status(budget_id)` | function | invoker | lines with spent/remaining/state |
| `loan_status()` / `savings_goal_status()` | function | invoker | outstanding / progress |
| `private.materialize_recurring_transactions(p_now timestamptz default now())` | function, pg_cron hourly | definer | creates due occurrences for all users idempotently, advances next_occurrence_date (computes per-user local today from `p_now AT TIME ZONE profiles.timezone`) |
| `private.dispatch_reminders()` | function, pg_cron each minute | definer | pending reminders due → notifications |
| `private.expire_ai_proposals()` | pg_cron every 5 min | definer | pending → expired |
| `private.cleanup_pending_uploads()` | pg_cron hourly | definer | marks stale pending documents failed; object deletion done by app job |
| `accept_terms(p_terms_version, p_privacy_version)` | function | definer | updates consent columns on `profiles` for `auth.uid()` |
| `decide_proposal(p_proposal_id, p_status, ...)` | function | definer | enforces `ai_action_proposals` status transitions for `auth.uid()` |
| `consume_usage(feature_key, qty)` | function | definer | atomic check-and-increment against entitlement (`qty > 0`, first-insert limit check); returns remaining or raises `quota_exceeded` |
| `private.refund_usage(p_user_id, feature_key, qty)` | function (service_role only) | definer | releases reserved quota on upstream AI failure; never exposed to `authenticated` |
| `current_entitlements()` | function | definer (reads own subscription) | resolved plan + features for `auth.uid()` |
| `private.rate_limit_hit(key, window_sec, max)` | function (service_role only) | definer | fixed-window limiter; not exposed in `public` so callers cannot exhaust other users' buckets |
| `search_workspace(q, scopes)` | function | invoker | global search |
| `delete_import_batch(batch_id)` | function | invoker | atomic undo within deadline |
| `confirm_bulk_*` | functions | invoker | atomic bulk operations |

All SECURITY DEFINER functions: `set search_path = ''`, fully qualified names, `auth.uid()` checks where user-scoped, `revoke execute from public, anon` and grant only to required roles.

**Money over PostgREST:** numeric values are selected as text (`amount::text` in select strings or functions returning text) to avoid JSON number precision loss (D-003).

## 8. Deletion behavior matrix

| Parent deleted | Effect |
|---|---|
| auth user | cascades to profile → all personal user-owned rows (storage objects deleted by app before auth deletion); `subscriptions` and `payments` set `user_id = null` and stamp `anonymized_user_hash` so legally required financial records remain separated from erased personal data (`ADR-04`, retention rules subject to `OQ-05` legal review) |
| finance_account | **restricted** if transactions/transfers/rules exist → user archives instead |
| finance_category | transactions/rules keep row, `category_id` set null ("Uncategorized"); budget lines removed; UI prefers archive |
| transaction | attachments rows removed (documents kept); linked loan_payment keeps row, link nulled |
| import_batch (undo) | its transactions deleted (audited) |
| budget | lines cascade |
| savings_goal / loan | contributions / payments cascade (with confirmation) |
| task | subtasks, reminders cascade; focus sessions keep, link nulled |
| project | milestones, project_skills, attachments cascade; tasks keep, link nulled |
| goal | milestones cascade; tasks/habits keep, link nulled |
| habit | logs cascade |
| note folder | child folders cascade; notes move to root (set null) |
| document | attachments cascade; certifications/notes link nulled; storage object deleted by service |
| ai_conversation | messages cascade; proposals keep, link nulled (expire) |

## 9. Migration plan (Phase-Ordered — ADR-02)

Migrations are strictly chronologically ordered by implementation phase so they execute cleanly from an empty database on every PR and never insert out-of-order migrations into live staging/production histories. Cross-module foreign keys referencing later phases are added via `ALTER TABLE` in the later migration.

| # | Phase | Migration | Contents |
|---|---|---|---|
| 0001 | P1 | `extensions_and_helpers` | `pgcrypto`, `pg_cron`, `private` schema, `set_updated_at`, `is_valid_tags`, tz validator, Phase 1 enum types |
| 0002 | P1 | `identity` | `profiles` (nullable consent columns per `ADR-05`), `user_settings` (without finance FK yet), `private.handle_new_user()` (profile + settings only), `accept_terms()`, RLS |
| 0003 | P1 | `saas_core` | `plans`, `plan_prices`, `plan_features` (seed rows), `subscriptions` & `payments` (non-cascading anonymized retention per `ADR-04`), `billing_events`, `usage_records`, `audit_logs`, `private.rate_limits`, `private.account_deletions`, `current_entitlements()`, `consume_usage()` (with `qty > 0` + first-insert limit check per `ADR-13`), `private.refund_usage()`, `private.rate_limit_hit()` |
| 0004 | P2 | `growth` | `habits` (with `last_reminded_on`), `habit_logs`, `goals`, `goal_milestones` (created before planning so `tasks.goal_id → goals` compiles directly; `skill_id` FK deferred to `0010`), RLS, triggers |
| 0005 | P2 | `planning` | `tasks` (`goal_id` FK direct; `project_id` FK deferred to `0010`), `subtasks`, `calendar_events`, `calendar_event_exceptions`, `reminders` (`certification_id` FK deferred to `0010`), `notifications`, `focus_sessions`, `planning_reviews`, `planning_review_tasks` join table, RLS |
| 0006 | P2 | `notes` | `note_folders`, `notes` (`source_document_id` FK deferred to `0009`), `note_versions` (select-only + ≥ 5 min snapshot cooldown), RLS |
| 0007 | P2 | `search_v1_and_reminders_cron` | `search_workspace` v1 (tasks, goals, notes), `private.dispatch_reminders()` + `pg_cron` schedule |
| 0008 | P3 | `finance` | `finance_accounts` (incl. `opening_balance_date` update guard), `finance_categories`, `transactions`, `account_transfers`, `recurring_transaction_rules`, `import_batches`, `budgets`, `budget_lines`, `savings_goals`, `savings_contributions`, `loans`, `loan_payments`, RLS, audit triggers, finance SQL functions/views, `private.materialize_recurring_transactions(p_now)`; adds deferred FK `user_settings.default_account_id → finance_accounts`; updates `private.handle_new_user()` to seed default `finance_categories` **AND runs idempotent backfill for all existing profiles**; extends `search_workspace` |
| 0009 | P4 | `documents_and_storage` | `document_folders`, `documents` (direct `INSERT`/`DELETE` revoked per `ADR-13`), `transaction_attachments`, `export_jobs`, `vault`/`avatars`/`exports` buckets + storage policies, `private.cleanup_pending_uploads()`; adds deferred FK `notes.source_document_id → documents`; extends `search_workspace` |
| 0010 | P4 | `career` | `skills`, `skill_logs`, `projects`, `project_milestones`, `project_skills`, `project_attachments`, `certifications`, `interview_records`; adds deferred FKs (`tasks.project_id`, `goal_milestones.skill_id`, `reminders.certification_id`); extends `search_workspace` |
| 0011 | P4 | `journal` | `journal_entries`, RLS; extends `search_workspace` (opt-in journal toggle) |
| 0012 | P5 | `ai` | `ai_conversations`, `ai_messages` (incl. `prompt_version`), `ai_action_proposals`, `decide_proposal()`, `ai_insights`, `ai_memories` (composite FK on `source_message_id`), `private.expire_ai_proposals()` + `pg_cron` schedule, RLS *(note: `ADR-10` details such as `executing` state and `ai_usage_logs` finalized before Phase 5)* |

Every migration ships with pgTAP tests in `supabase/tests/` (structure, RLS, direct PostgREST privilege tests, triggers, functions). Migrations are verified from an empty database locally on native PostgreSQL (with local `auth` stub) and in CI on every PR via `supabase db reset` + `supabase test db` (`ADR-01`).
