-- 0008_finance.sql
-- Phase 3: Personal Finance module — accounts, categories, transactions, account_transfers,
-- recurring_transaction_rules, import_batches, import_previews, budgets, budget_lines,
-- savings_goals, savings_contributions, loans, loan_payments.
-- Also applies ADR-02 deferred FK (user_settings.default_account_id -> finance_accounts),
-- updates private.handle_new_user() to seed default finance_categories + idempotent backfill,
-- attaches finance audit triggers, creates authoritative SQL views/RPCs (amounts returned as text per D-003),
-- and extends search_workspace() to include transactions.
-- Reference: docs/database/07-database-schema.md §4, §5.2, §7, §8, §9.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'cashflow_kind' and typnamespace = 'public'::regnamespace) then
    create type public.cashflow_kind as enum ('income', 'expense');
  end if;

  if not exists (select 1 from pg_type where typname = 'account_type' and typnamespace = 'public'::regnamespace) then
    create type public.account_type as enum ('cash', 'savings', 'current', 'wallet', 'credit_card', 'other');
  end if;

  if not exists (select 1 from pg_type where typname = 'payment_method' and typnamespace = 'public'::regnamespace) then
    create type public.payment_method as enum (
      'cash', 'upi', 'debit_card', 'credit_card', 'net_banking', 'wallet', 'cheque', 'other'
    );
  end if;

  if not exists (select 1 from pg_type where typname = 'recurrence_freq' and typnamespace = 'public'::regnamespace) then
    create type public.recurrence_freq as enum ('daily', 'weekly', 'monthly', 'yearly');
  end if;

  if not exists (select 1 from pg_type where typname = 'transaction_source' and typnamespace = 'public'::regnamespace) then
    create type public.transaction_source as enum ('manual', 'import', 'recurring', 'ai');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- finance_accounts
-- ---------------------------------------------------------------------------
create table public.finance_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    constraint finance_accounts_name_len check (char_length(btrim(name)) between 1 and 80),
  type public.account_type not null default 'savings',
  currency char(3) not null default 'INR'
    constraint finance_accounts_currency_iso check (currency ~ '^[A-Z]{3}$'),
  opening_balance numeric(19,4) not null default 0,
  opening_balance_date date not null default current_date,
  institution text null
    constraint finance_accounts_institution_len check (institution is null or char_length(btrim(institution)) between 1 and 80),
  credit_limit numeric(19,4) null
    constraint finance_accounts_credit_limit_pos check (credit_limit is null or credit_limit > 0),
  is_active boolean not null default true,
  sort_key text collate "C" not null default 'a0',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_accounts_id_user_unique unique (id, user_id),
  constraint finance_accounts_id_user_currency_unique unique (id, user_id, currency),
  constraint finance_accounts_credit_limit_type check (credit_limit is null or type = 'credit_card')
);

create unique index finance_accounts_user_lower_name_idx
  on public.finance_accounts (user_id, lower(name));
create index finance_accounts_user_active_sort_idx
  on public.finance_accounts (user_id, is_active, sort_key);

create trigger finance_accounts_set_updated_at
  before update on public.finance_accounts
  for each row execute function private.set_updated_at();

alter table public.finance_accounts enable row level security;
alter table public.finance_accounts force row level security;
revoke all on public.finance_accounts from public, anon, authenticated;
grant select, insert, update, delete on public.finance_accounts to authenticated;

create policy "finance_accounts_select_own" on public.finance_accounts for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "finance_accounts_insert_own" on public.finance_accounts for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "finance_accounts_update_own" on public.finance_accounts for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "finance_accounts_delete_own" on public.finance_accounts for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Deferred composite FK on user_settings.default_account_id (ADR-02).
alter table public.user_settings
  add constraint user_settings_default_account_fk
  foreign key (default_account_id, user_id)
  references public.finance_accounts(id, user_id)
  on delete set null (default_account_id);

-- ---------------------------------------------------------------------------
-- finance_categories
-- ---------------------------------------------------------------------------
create table public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    constraint finance_categories_name_len check (char_length(btrim(name)) between 1 and 40),
  kind public.cashflow_kind not null,
  icon text not null default 'tag'
    constraint finance_categories_icon_len check (char_length(icon) between 1 and 40),
  color text not null default 'chart-1'
    constraint finance_categories_color_token check (
      color in ('chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6')
    ),
  is_debt_repayment boolean not null default false,
  is_default boolean not null default false,
  archived_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_categories_id_user_unique unique (id, user_id),
  constraint finance_categories_id_user_kind_unique unique (id, user_id, kind)
);

create unique index finance_categories_user_kind_name_idx
  on public.finance_categories (user_id, kind, lower(name));
create index finance_categories_user_active_idx
  on public.finance_categories (user_id, kind) where archived_at is null;

create trigger finance_categories_set_updated_at
  before update on public.finance_categories
  for each row execute function private.set_updated_at();

alter table public.finance_categories enable row level security;
alter table public.finance_categories force row level security;
revoke all on public.finance_categories from public, anon, authenticated;
grant select, insert, update, delete on public.finance_categories to authenticated;

create policy "finance_categories_select_own" on public.finance_categories for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "finance_categories_insert_own" on public.finance_categories for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "finance_categories_update_own" on public.finance_categories for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "finance_categories_delete_own" on public.finance_categories for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- import_batches & import_previews (durable serverless preview store per ADR-08)
-- ---------------------------------------------------------------------------
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  file_name text not null
    constraint import_batches_file_name_len check (char_length(btrim(file_name)) between 1 and 200),
  row_count integer not null default 0 constraint import_batches_row_count_nonneg check (row_count >= 0),
  imported_count integer not null default 0 constraint import_batches_imported_nonneg check (imported_count >= 0),
  skipped_count integer not null default 0 constraint import_batches_skipped_nonneg check (skipped_count >= 0),
  status text not null default 'committed'
    constraint import_batches_status_check check (status in ('committed', 'undone')),
  undo_deadline timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint import_batches_id_user_unique unique (id, user_id)
);

create index import_batches_user_created_idx on public.import_batches (user_id, created_at desc);

create trigger import_batches_set_updated_at
  before update on public.import_batches
  for each row execute function private.set_updated_at();

alter table public.import_batches enable row level security;
alter table public.import_batches force row level security;
revoke all on public.import_batches from public, anon, authenticated;
grant select, insert, update on public.import_batches to authenticated;

create policy "import_batches_select_own" on public.import_batches for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "import_batches_insert_own" on public.import_batches for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "import_batches_update_own" on public.import_batches for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create table public.import_previews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  file_name text not null
    constraint import_previews_file_name_len check (char_length(btrim(file_name)) between 1 and 200),
  headers jsonb not null default '[]'::jsonb,
  rows jsonb not null default '[]'::jsonb,
  row_count integer not null default 0 constraint import_previews_row_count_nonneg check (row_count >= 0),
  expires_at timestamptz not null default (now() + interval '30 minutes'),
  created_at timestamptz not null default now(),
  constraint import_previews_id_user_unique unique (id, user_id)
);

create index import_previews_user_expires_idx on public.import_previews (user_id, expires_at desc);

alter table public.import_previews enable row level security;
alter table public.import_previews force row level security;
revoke all on public.import_previews from public, anon, authenticated;
grant select, insert, delete on public.import_previews to authenticated;

create policy "import_previews_select_own" on public.import_previews for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "import_previews_insert_own" on public.import_previews for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "import_previews_delete_own" on public.import_previews for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- recurring_transaction_rules
-- ---------------------------------------------------------------------------
create table public.recurring_transaction_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  account_id uuid not null,
  currency char(3) not null
    constraint recurring_rules_currency_iso check (currency ~ '^[A-Z]{3}$'),
  category_id uuid null,
  type public.cashflow_kind not null,
  amount numeric(19,4) not null
    constraint recurring_rules_amount_pos check (amount > 0),
  description text not null default ''
    constraint recurring_rules_desc_len check (char_length(description) <= 200),
  payment_method public.payment_method null,
  freq public.recurrence_freq not null default 'monthly',
  interval smallint not null default 1
    constraint recurring_rules_interval_range check (interval between 1 and 365),
  by_weekday smallint[] null,
  by_month_day smallint null
    constraint recurring_rules_month_day_range check (by_month_day is null or by_month_day between 1 and 31),
  start_date date not null default current_date,
  end_date date null,
  next_occurrence_date date not null,
  auto_post boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurring_rules_id_user_unique unique (id, user_id),
  constraint recurring_rules_account_fk foreign key (account_id, user_id, currency)
    references public.finance_accounts(id, user_id, currency) on delete restrict,
  constraint recurring_rules_category_fk foreign key (category_id, user_id, type)
    references public.finance_categories(id, user_id, kind) on delete set null (category_id),
  constraint recurring_rules_date_order check (end_date is null or end_date >= start_date),
  constraint recurring_rules_weekday_valid check (by_weekday is null or private.is_valid_weekdays(by_weekday))
);

create index recurring_rules_autopost_due_idx
  on public.recurring_transaction_rules (next_occurrence_date)
  where is_active and auto_post;
create index recurring_rules_user_upcoming_idx
  on public.recurring_transaction_rules (user_id, next_occurrence_date)
  where is_active;

create trigger recurring_rules_set_updated_at
  before update on public.recurring_transaction_rules
  for each row execute function private.set_updated_at();

alter table public.recurring_transaction_rules enable row level security;
alter table public.recurring_transaction_rules force row level security;
revoke all on public.recurring_transaction_rules from public, anon, authenticated;
grant select, insert, update, delete on public.recurring_transaction_rules to authenticated;

create policy "recurring_rules_select_own" on public.recurring_transaction_rules for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "recurring_rules_insert_own" on public.recurring_transaction_rules for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "recurring_rules_update_own" on public.recurring_transaction_rules for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "recurring_rules_delete_own" on public.recurring_transaction_rules for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- transactions
-- ---------------------------------------------------------------------------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  account_id uuid not null,
  category_id uuid null,
  type public.cashflow_kind not null,
  amount numeric(19,4) not null
    constraint transactions_amount_pos check (amount > 0),
  currency char(3) not null
    constraint transactions_currency_iso check (currency ~ '^[A-Z]{3}$'),
  transaction_date date not null,
  payment_method public.payment_method null,
  description text not null default ''
    constraint transactions_desc_len check (char_length(description) <= 200),
  notes text not null default ''
    constraint transactions_notes_len check (char_length(notes) <= 2000),
  tags text[] not null default '{}'::text[]
    constraint transactions_tags_valid check (private.is_valid_tags(tags)),
  source public.transaction_source not null default 'manual',
  recurring_rule_id uuid null,
  occurrence_date date null,
  import_batch_id uuid null,
  import_fingerprint text null
    constraint transactions_import_fp_len check (import_fingerprint is null or char_length(import_fingerprint) between 8 and 128),
  client_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', coalesce(description, '') || ' ' || coalesce(notes, ''))
  ) stored,
  constraint transactions_id_user_unique unique (id, user_id),
  constraint transactions_account_fk foreign key (account_id, user_id, currency)
    references public.finance_accounts(id, user_id, currency) on delete restrict,
  constraint transactions_category_fk foreign key (category_id, user_id, type)
    references public.finance_categories(id, user_id, kind) on delete set null (category_id),
  constraint transactions_recurring_fk foreign key (recurring_rule_id, user_id)
    references public.recurring_transaction_rules(id, user_id) on delete set null (recurring_rule_id),
  constraint transactions_import_batch_fk foreign key (import_batch_id, user_id)
    references public.import_batches(id, user_id) on delete cascade
);

create unique index transactions_recurring_occurrence_unique
  on public.transactions (recurring_rule_id, occurrence_date)
  where recurring_rule_id is not null and occurrence_date is not null;
create unique index transactions_user_import_fp_unique
  on public.transactions (user_id, import_fingerprint)
  where import_fingerprint is not null;
create unique index transactions_user_client_id_unique
  on public.transactions (user_id, client_id)
  where client_id is not null;

create index transactions_user_keyset_idx on public.transactions (user_id, transaction_date desc, id desc);
create index transactions_user_account_date_idx on public.transactions (user_id, account_id, transaction_date);
create index transactions_user_category_date_idx on public.transactions (user_id, category_id, transaction_date);
create index transactions_user_type_curr_date_idx on public.transactions (user_id, type, currency, transaction_date);
create index transactions_fts_idx on public.transactions using gin (fts);
create index transactions_tags_idx on public.transactions using gin (tags);

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function private.set_updated_at();

alter table public.transactions enable row level security;
alter table public.transactions force row level security;
revoke all on public.transactions from public, anon, authenticated;
grant select, insert, update, delete on public.transactions to authenticated;

create policy "transactions_select_own" on public.transactions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "transactions_insert_own" on public.transactions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "transactions_update_own" on public.transactions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "transactions_delete_own" on public.transactions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- account_transfers (excluded from income/expense analytics)
-- ---------------------------------------------------------------------------
create table public.account_transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  from_account_id uuid not null,
  from_currency char(3) not null
    constraint account_transfers_from_curr_iso check (from_currency ~ '^[A-Z]{3}$'),
  from_amount numeric(19,4) not null
    constraint account_transfers_from_amt_pos check (from_amount > 0),
  to_account_id uuid not null,
  to_currency char(3) not null
    constraint account_transfers_to_curr_iso check (to_currency ~ '^[A-Z]{3}$'),
  to_amount numeric(19,4) not null
    constraint account_transfers_to_amt_pos check (to_amount > 0),
  transfer_date date not null,
  description text not null default ''
    constraint account_transfers_desc_len check (char_length(description) <= 200),
  notes text not null default ''
    constraint account_transfers_notes_len check (char_length(notes) <= 2000),
  client_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint account_transfers_id_user_unique unique (id, user_id),
  constraint account_transfers_diff_accounts check (from_account_id <> to_account_id),
  constraint account_transfers_same_curr_eq_amt check (
    from_currency <> to_currency or from_amount = to_amount
  ),
  constraint account_transfers_from_fk foreign key (from_account_id, user_id, from_currency)
    references public.finance_accounts(id, user_id, currency) on delete restrict,
  constraint account_transfers_to_fk foreign key (to_account_id, user_id, to_currency)
    references public.finance_accounts(id, user_id, currency) on delete restrict
);

create unique index account_transfers_user_client_id_unique
  on public.account_transfers (user_id, client_id)
  where client_id is not null;
create index account_transfers_from_idx on public.account_transfers (user_id, from_account_id, transfer_date);
create index account_transfers_to_idx on public.account_transfers (user_id, to_account_id, transfer_date);
create index account_transfers_date_idx on public.account_transfers (user_id, transfer_date desc, id desc);

create trigger account_transfers_set_updated_at
  before update on public.account_transfers
  for each row execute function private.set_updated_at();

alter table public.account_transfers enable row level security;
alter table public.account_transfers force row level security;
revoke all on public.account_transfers from public, anon, authenticated;
grant select, insert, update, delete on public.account_transfers to authenticated;

create policy "account_transfers_select_own" on public.account_transfers for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "account_transfers_insert_own" on public.account_transfers for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "account_transfers_update_own" on public.account_transfers for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "account_transfers_delete_own" on public.account_transfers for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- budgets & budget_lines
-- ---------------------------------------------------------------------------
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    constraint budgets_name_len check (char_length(btrim(name)) between 1 and 80),
  period_type text not null default 'monthly'
    constraint budgets_period_type_check check (period_type in ('monthly', 'custom')),
  start_date date not null,
  end_date date not null,
  currency char(3) not null default 'INR'
    constraint budgets_currency_iso check (currency ~ '^[A-Z]{3}$'),
  warning_threshold_pct smallint not null default 80
    constraint budgets_warning_pct_range check (warning_threshold_pct between 1 and 100),
  notes text not null default ''
    constraint budgets_notes_len check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budgets_id_user_unique unique (id, user_id),
  constraint budgets_date_order check (end_date >= start_date)
);

create unique index budgets_user_period_name_idx
  on public.budgets (user_id, currency, start_date, end_date, lower(name));
create index budgets_user_dates_idx on public.budgets (user_id, start_date desc, end_date desc);

create trigger budgets_set_updated_at
  before update on public.budgets
  for each row execute function private.set_updated_at();

alter table public.budgets enable row level security;
alter table public.budgets force row level security;
revoke all on public.budgets from public, anon, authenticated;
grant select, insert, update, delete on public.budgets to authenticated;

create policy "budgets_select_own" on public.budgets for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "budgets_insert_own" on public.budgets for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "budgets_update_own" on public.budgets for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "budgets_delete_own" on public.budgets for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.budget_lines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  budget_id uuid not null,
  category_id uuid not null,
  category_kind public.cashflow_kind generated always as ('expense'::public.cashflow_kind) stored,
  limit_amount numeric(19,4) not null
    constraint budget_lines_limit_pos check (limit_amount > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint budget_lines_id_user_unique unique (id, user_id),
  constraint budget_lines_budget_cat_unique unique (budget_id, category_id),
  constraint budget_lines_budget_fk foreign key (budget_id, user_id)
    references public.budgets(id, user_id) on delete cascade,
  constraint budget_lines_category_fk foreign key (category_id, user_id, category_kind)
    references public.finance_categories(id, user_id, kind) on delete cascade
);

create index budget_lines_budget_idx on public.budget_lines (user_id, budget_id);

create trigger budget_lines_set_updated_at
  before update on public.budget_lines
  for each row execute function private.set_updated_at();

alter table public.budget_lines enable row level security;
alter table public.budget_lines force row level security;
revoke all on public.budget_lines from public, anon, authenticated;
grant select, insert, update, delete on public.budget_lines to authenticated;

create policy "budget_lines_select_own" on public.budget_lines for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "budget_lines_insert_own" on public.budget_lines for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "budget_lines_update_own" on public.budget_lines for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "budget_lines_delete_own" on public.budget_lines for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- savings_goals & savings_contributions
-- ---------------------------------------------------------------------------
create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    constraint savings_goals_name_len check (char_length(btrim(name)) between 1 and 80),
  target_amount numeric(19,4) not null
    constraint savings_goals_target_pos check (target_amount > 0),
  currency char(3) not null default 'INR'
    constraint savings_goals_currency_iso check (currency ~ '^[A-Z]{3}$'),
  target_date date null,
  linked_account_id uuid null,
  status text not null default 'active'
    constraint savings_goals_status_check check (status in ('active', 'completed', 'archived')),
  completed_at timestamptz null,
  notes text not null default ''
    constraint savings_goals_notes_len check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint savings_goals_id_user_unique unique (id, user_id),
  constraint savings_goals_id_user_currency_unique unique (id, user_id, currency),
  constraint savings_goals_account_fk foreign key (linked_account_id, user_id, currency)
    references public.finance_accounts(id, user_id, currency) on delete set null (linked_account_id),
  constraint savings_goals_completed_sync check ((status = 'completed') = (completed_at is not null))
);

create index savings_goals_user_status_idx on public.savings_goals (user_id, status, target_date);

create trigger savings_goals_set_updated_at
  before update on public.savings_goals
  for each row execute function private.set_updated_at();

alter table public.savings_goals enable row level security;
alter table public.savings_goals force row level security;
revoke all on public.savings_goals from public, anon, authenticated;
grant select, insert, update, delete on public.savings_goals to authenticated;

create policy "savings_goals_select_own" on public.savings_goals for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "savings_goals_insert_own" on public.savings_goals for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "savings_goals_update_own" on public.savings_goals for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "savings_goals_delete_own" on public.savings_goals for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  goal_id uuid not null,
  currency char(3) not null
    constraint savings_contrib_currency_iso check (currency ~ '^[A-Z]{3}$'),
  amount numeric(19,4) not null
    constraint savings_contrib_nonzero check (amount <> 0),
  contribution_date date not null default current_date,
  note text not null default ''
    constraint savings_contrib_note_len check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint savings_contrib_id_user_unique unique (id, user_id),
  constraint savings_contrib_goal_fk foreign key (goal_id, user_id, currency)
    references public.savings_goals(id, user_id, currency) on delete cascade
);

create index savings_contrib_goal_date_idx on public.savings_contributions (user_id, goal_id, contribution_date desc);

create trigger savings_contrib_set_updated_at
  before update on public.savings_contributions
  for each row execute function private.set_updated_at();

alter table public.savings_contributions enable row level security;
alter table public.savings_contributions force row level security;
revoke all on public.savings_contributions from public, anon, authenticated;
grant select, insert, update, delete on public.savings_contributions to authenticated;

create policy "savings_contrib_select_own" on public.savings_contributions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "savings_contrib_insert_own" on public.savings_contributions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "savings_contrib_update_own" on public.savings_contributions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "savings_contrib_delete_own" on public.savings_contributions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- loans & loan_payments
-- ---------------------------------------------------------------------------
create table public.loans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    constraint loans_name_len check (char_length(btrim(name)) between 1 and 80),
  lender text not null
    constraint loans_lender_len check (char_length(btrim(lender)) between 1 and 80),
  currency char(3) not null default 'INR'
    constraint loans_currency_iso check (currency ~ '^[A-Z]{3}$'),
  principal_amount numeric(19,4) not null
    constraint loans_principal_pos check (principal_amount > 0),
  opening_outstanding numeric(19,4) not null
    constraint loans_opening_range check (opening_outstanding >= 0 and opening_outstanding <= principal_amount),
  tracking_start_date date not null default current_date,
  interest_rate_annual_pct numeric(7,4) not null default 0
    constraint loans_interest_range check (interest_rate_annual_pct >= 0 and interest_rate_annual_pct <= 100),
  emi_amount numeric(19,4) null
    constraint loans_emi_pos check (emi_amount is null or emi_amount > 0),
  start_date date not null default current_date,
  tenure_months smallint not null default 12
    constraint loans_tenure_range check (tenure_months between 1 and 600),
  next_due_date date null,
  status text not null default 'active'
    constraint loans_status_check check (status in ('active', 'closed')),
  notes text not null default ''
    constraint loans_notes_len check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint loans_id_user_unique unique (id, user_id),
  constraint loans_id_user_currency_unique unique (id, user_id, currency)
);

create index loans_user_status_due_idx on public.loans (user_id, status, next_due_date);

create trigger loans_set_updated_at
  before update on public.loans
  for each row execute function private.set_updated_at();

alter table public.loans enable row level security;
alter table public.loans force row level security;
revoke all on public.loans from public, anon, authenticated;
grant select, insert, update, delete on public.loans to authenticated;

create policy "loans_select_own" on public.loans for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "loans_insert_own" on public.loans for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "loans_update_own" on public.loans for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "loans_delete_own" on public.loans for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.loan_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  loan_id uuid not null,
  currency char(3) not null
    constraint loan_payments_currency_iso check (currency ~ '^[A-Z]{3}$'),
  payment_date date not null default current_date,
  amount numeric(19,4) not null
    constraint loan_payments_amount_pos check (amount > 0),
  principal_component numeric(19,4) not null default 0
    constraint loan_payments_principal_nonneg check (principal_component >= 0),
  interest_component numeric(19,4) not null default 0
    constraint loan_payments_interest_nonneg check (interest_component >= 0),
  fees_component numeric(19,4) not null default 0
    constraint loan_payments_fees_nonneg check (fees_component >= 0),
  transaction_id uuid null,
  note text not null default ''
    constraint loan_payments_note_len check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint loan_payments_id_user_unique unique (id, user_id),
  constraint loan_payments_component_sum check (
    principal_component + interest_component + fees_component = amount
  ),
  constraint loan_payments_loan_fk foreign key (loan_id, user_id, currency)
    references public.loans(id, user_id, currency) on delete cascade,
  constraint loan_payments_tx_fk foreign key (transaction_id, user_id)
    references public.transactions(id, user_id) on delete set null (transaction_id)
);

create unique index loan_payments_tx_unique on public.loan_payments (transaction_id) where transaction_id is not null;
create index loan_payments_loan_date_idx on public.loan_payments (user_id, loan_id, payment_date desc);

create trigger loan_payments_set_updated_at
  before update on public.loan_payments
  for each row execute function private.set_updated_at();

alter table public.loan_payments enable row level security;
alter table public.loan_payments force row level security;
revoke all on public.loan_payments from public, anon, authenticated;
grant select, insert, update, delete on public.loan_payments to authenticated;

create policy "loan_payments_select_own" on public.loan_payments for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "loan_payments_insert_own" on public.loan_payments for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "loan_payments_update_own" on public.loan_payments for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "loan_payments_delete_own" on public.loan_payments for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Integrity Triggers (§4, F-33, currency immutability, non-negative floors)
-- ---------------------------------------------------------------------------

-- 1) Account currency immutability & opening_balance_date forward-move guard (F-33)
create or replace function private.guard_finance_account_mutations()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.currency is distinct from old.currency then
    if exists (select 1 from public.transactions where account_id = old.id)
       or exists (select 1 from public.account_transfers where from_account_id = old.id or to_account_id = old.id)
       or exists (select 1 from public.recurring_transaction_rules where account_id = old.id)
       or exists (select 1 from public.savings_goals where linked_account_id = old.id)
    then
      raise exception 'account_currency_immutable_when_referenced' using errcode = '23514';
    end if;
  end if;

  if new.opening_balance_date > old.opening_balance_date then
    if exists (
      select 1 from public.transactions
      where account_id = old.id and transaction_date < new.opening_balance_date
    ) or exists (
      select 1 from public.account_transfers
      where (from_account_id = old.id or to_account_id = old.id)
        and transfer_date < new.opening_balance_date
    ) then
      raise exception 'opening_balance_date_after_existing_entries' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger finance_accounts_guard_mutations
  before update of currency, opening_balance_date on public.finance_accounts
  for each row execute function private.guard_finance_account_mutations();

-- 2) Category kind immutable once referenced
create or replace function private.guard_finance_category_kind()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.kind is distinct from old.kind then
    if exists (select 1 from public.transactions where category_id = old.id)
       or exists (select 1 from public.recurring_transaction_rules where category_id = old.id)
       or exists (select 1 from public.budget_lines where category_id = old.id)
    then
      raise exception 'category_kind_immutable_when_referenced' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger finance_categories_guard_kind
  before update of kind on public.finance_categories
  for each row execute function private.guard_finance_category_kind();

-- 3) Transaction date >= account opening_balance_date
create or replace function private.assert_transaction_after_opening()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_open_date date;
begin
  select opening_balance_date into v_open_date
  from public.finance_accounts
  where id = new.account_id and user_id = new.user_id;

  if v_open_date is null then
    raise exception 'account_not_found' using errcode = '23503';
  end if;

  if new.transaction_date < v_open_date then
    raise exception 'transaction_before_account_opening_date' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger transactions_assert_after_opening
  before insert or update of account_id, transaction_date on public.transactions
  for each row execute function private.assert_transaction_after_opening();

-- 4) Transfer date >= both accounts' opening_balance_date
create or replace function private.assert_transfer_after_opening()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_from_open date;
  v_to_open date;
begin
  select opening_balance_date into v_from_open
  from public.finance_accounts where id = new.from_account_id and user_id = new.user_id;

  select opening_balance_date into v_to_open
  from public.finance_accounts where id = new.to_account_id and user_id = new.user_id;

  if v_from_open is null or v_to_open is null then
    raise exception 'account_not_found' using errcode = '23503';
  end if;

  if new.transfer_date < greatest(v_from_open, v_to_open) then
    raise exception 'transfer_before_account_opening_date' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger account_transfers_assert_after_opening
  before insert or update of from_account_id, to_account_id, transfer_date on public.account_transfers
  for each row execute function private.assert_transfer_after_opening();

-- 5) Savings goal net balance floor >= 0 (ADR-07)
create or replace function private.assert_savings_nonneg()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_goal_id uuid := coalesce(new.goal_id, old.goal_id);
  v_total numeric(19,4);
begin
  select coalesce(sum(amount), 0) into v_total
  from public.savings_contributions
  where goal_id = v_goal_id;

  if v_total < 0 then
    raise exception 'savings_balance_cannot_be_negative' using errcode = '23514';
  end if;
  return null;
end;
$$;

create trigger savings_contrib_assert_nonneg
  after insert or update or delete on public.savings_contributions
  for each row execute function private.assert_savings_nonneg();

-- 6) Loan outstanding floor >= 0 (§4)
create or replace function private.assert_loan_outstanding_nonneg()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_loan_id uuid := coalesce(new.loan_id, old.loan_id);
  v_opening numeric(19,4);
  v_paid numeric(19,4);
begin
  select opening_outstanding into v_opening from public.loans where id = v_loan_id;
  if v_opening is null then
    return null;
  end if;

  select coalesce(sum(principal_component), 0) into v_paid
  from public.loan_payments where loan_id = v_loan_id;

  if v_opening - v_paid < 0 then
    raise exception 'loan_principal_exceeds_outstanding' using errcode = '23514';
  end if;
  return null;
end;
$$;

create trigger loan_payments_assert_nonneg
  after insert or update or delete on public.loan_payments
  for each row execute function private.assert_loan_outstanding_nonneg();

-- ---------------------------------------------------------------------------
-- Finance Audit Trail Trigger -> public.audit_logs (§7, FIN-03, FIN-14)
-- ---------------------------------------------------------------------------
create or replace function private.audit_finance_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := coalesce(new.user_id, old.user_id);
  v_entity_id uuid := coalesce(new.id, old.id);
  v_action text := tg_table_name || '_' || lower(tg_op);
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) - 'fts' else null end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) - 'fts' else null end;
begin
  -- Skip audit insert if parent profile is already being deleted via cascade.
  if not exists (select 1 from public.profiles where id = v_user_id) then
    return null;
  end if;

  insert into public.audit_logs (user_id, actor, action, entity_table, entity_id, old_data, new_data)
  values (v_user_id, 'user', v_action, tg_table_name, v_entity_id, v_old, v_new);

  return null;
end;
$$;

create trigger transactions_audit_row
  after insert or update or delete on public.transactions
  for each row execute function private.audit_finance_row();

create trigger account_transfers_audit_row
  after insert or update or delete on public.account_transfers
  for each row execute function private.audit_finance_row();

create trigger loan_payments_audit_row
  after insert or update or delete on public.loan_payments
  for each row execute function private.audit_finance_row();

-- ---------------------------------------------------------------------------
-- Default Finance Category Seeding + handle_new_user() update + Idempotent Backfill (ADR-02)
-- ---------------------------------------------------------------------------
create or replace function private.seed_default_finance_categories(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.finance_categories (user_id, name, kind, icon, color, is_debt_repayment, is_default)
  values
    (p_user_id, 'Food', 'expense', 'utensils', 'chart-1', false, true),
    (p_user_id, 'Transport', 'expense', 'car', 'chart-2', false, true),
    (p_user_id, 'Rent', 'expense', 'home', 'chart-3', false, true),
    (p_user_id, 'Utilities', 'expense', 'zap', 'chart-4', false, true),
    (p_user_id, 'Shopping', 'expense', 'shopping-bag', 'chart-5', false, true),
    (p_user_id, 'Healthcare', 'expense', 'heart-pulse', 'chart-6', false, true),
    (p_user_id, 'Education', 'expense', 'graduation-cap', 'chart-1', false, true),
    (p_user_id, 'Entertainment', 'expense', 'film', 'chart-2', false, true),
    (p_user_id, 'Loan & EMI', 'expense', 'landmark', 'chart-4', true, true),
    (p_user_id, 'Other', 'expense', 'tag', 'chart-5', false, true),
    (p_user_id, 'Salary', 'income', 'briefcase', 'chart-2', false, true),
    (p_user_id, 'Freelance income', 'income', 'laptop', 'chart-1', false, true),
    (p_user_id, 'Investment income', 'income', 'trending-up', 'chart-3', false, true),
    (p_user_id, 'Other income', 'income', 'plus-circle', 'chart-5', false, true)
  on conflict (user_id, kind, lower(name)) do nothing;
end;
$$;

-- Update handle_new_user() to also seed default finance categories for all new users (ADR-02).
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_raw_name text := btrim(coalesce(
    v_meta ->> 'display_name',
    v_meta ->> 'full_name',
    v_meta ->> 'name',
    split_part(coalesce(new.email, 'User'), '@', 1),
    'User'
  ));
  v_display_name text := left(case when char_length(v_raw_name) > 0 then v_raw_name else 'User' end, 80);
  v_age_confirmed boolean := coalesce((v_meta ->> 'age_confirmed')::boolean, false);
  v_terms_version text := nullif(btrim(coalesce(v_meta ->> 'terms_version', '')), '');
  v_privacy_version text := nullif(btrim(coalesce(v_meta ->> 'privacy_version', '')), '');
  v_now timestamptz := now();
begin
  insert into public.profiles (
    id,
    display_name,
    age_confirmed_at,
    terms_accepted_at,
    terms_version,
    privacy_accepted_at,
    privacy_version
  ) values (
    new.id,
    v_display_name,
    case when v_age_confirmed then v_now else null end,
    case when v_terms_version is not null then v_now else null end,
    case when v_terms_version is not null then left(v_terms_version, 32) else null end,
    case when v_privacy_version is not null then v_now else null end,
    case when v_privacy_version is not null then left(v_privacy_version, 32) else null end
  );

  insert into public.user_settings (user_id)
  values (new.id);

  perform private.seed_default_finance_categories(new.id);

  return new;
end;
$$;

-- Idempotent backfill for all profiles created prior to Phase 3 (ADR-02).
do $$
declare
  v_profile record;
begin
  for v_profile in select id from public.profiles loop
    perform private.seed_default_finance_categories(v_profile.id);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Authoritative Finance SQL Views & Functions (All money returned as TEXT per D-003)
-- ---------------------------------------------------------------------------

-- 1) account_balances view (security_invoker = true -> RLS enforced)
create or replace view public.account_balances
with (security_invoker = true)
as
select
  a.id,
  a.user_id,
  a.name,
  a.type,
  a.currency,
  a.opening_balance::text as opening_balance,
  a.opening_balance_date,
  a.institution,
  a.credit_limit::text as credit_limit,
  a.is_active,
  a.sort_key,
  (
    a.opening_balance
    + coalesce((
        select sum(case when t.type = 'income' then t.amount else -t.amount end)
        from public.transactions t
        where t.account_id = a.id
          and t.user_id = a.user_id
          and t.transaction_date >= a.opening_balance_date
      ), 0)
    + coalesce((
        select sum(tr.to_amount)
        from public.account_transfers tr
        where tr.to_account_id = a.id
          and tr.user_id = a.user_id
          and tr.transfer_date >= a.opening_balance_date
      ), 0)
    - coalesce((
        select sum(tr.from_amount)
        from public.account_transfers tr
        where tr.from_account_id = a.id
          and tr.user_id = a.user_id
          and tr.transfer_date >= a.opening_balance_date
      ), 0)
  )::numeric(19,4)::text as current_balance
from public.finance_accounts a;

revoke all on public.account_balances from public, anon;
grant select on public.account_balances to authenticated;

-- 2) finance_period_summary(from, to) -> per-currency income, expense, net, savings_rate
create or replace function public.finance_period_summary(
  p_from date,
  p_to date
)
returns table (
  currency char(3),
  income text,
  expense text,
  expense_excl_debt text,
  net_cashflow text,
  savings_rate_pct numeric(7,2)
)
language sql
stable
security invoker
set search_path = ''
as $$
  with agg as (
    select
      t.currency,
      coalesce(sum(case when t.type = 'income' then t.amount else 0 end), 0)::numeric(19,4) as inc,
      coalesce(sum(case when t.type = 'expense' then t.amount else 0 end), 0)::numeric(19,4) as exp,
      coalesce(sum(
        case
          when t.type = 'expense' and coalesce(c.is_debt_repayment, false) = false then t.amount
          else 0
        end
      ), 0)::numeric(19,4) as exp_excl_debt
    from public.transactions t
    left join public.finance_categories c on c.id = t.category_id and c.user_id = t.user_id
    where t.transaction_date between p_from and p_to
    group by t.currency
  )
  select
    a.currency,
    a.inc::text as income,
    a.exp::text as expense,
    a.exp_excl_debt::text as expense_excl_debt,
    (a.inc - a.exp)::numeric(19,4)::text as net_cashflow,
    case
      when a.inc > 0 then round(((a.inc - a.exp) / a.inc) * 100, 2)::numeric(7,2)
      else null
    end as savings_rate_pct
  from agg a
  order by a.currency;
$$;

revoke all on function public.finance_period_summary(date, date) from public, anon;
grant execute on function public.finance_period_summary(date, date) to authenticated;

-- 3) finance_category_breakdown(from, to, kind)
create or replace function public.finance_category_breakdown(
  p_from date,
  p_to date,
  p_kind public.cashflow_kind default 'expense'
)
returns table (
  currency char(3),
  category_id uuid,
  category_name text,
  category_color text,
  is_debt_repayment boolean,
  total_amount text,
  tx_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    t.currency,
    t.category_id,
    coalesce(c.name, 'Uncategorized') as category_name,
    coalesce(c.color, 'chart-5') as category_color,
    coalesce(c.is_debt_repayment, false) as is_debt_repayment,
    sum(t.amount)::numeric(19,4)::text as total_amount,
    count(*)::bigint as tx_count
  from public.transactions t
  left join public.finance_categories c on c.id = t.category_id and c.user_id = t.user_id
  where t.type = p_kind
    and t.transaction_date between p_from and p_to
  group by t.currency, t.category_id, c.name, c.color, c.is_debt_repayment
  order by t.currency, sum(t.amount) desc;
$$;

revoke all on function public.finance_category_breakdown(date, date, public.cashflow_kind) from public, anon;
grant execute on function public.finance_category_breakdown(date, date, public.cashflow_kind) to authenticated;

-- 4) finance_monthly_trend(months)
create or replace function public.finance_monthly_trend(
  p_months integer default 12
)
returns table (
  month_start date,
  currency char(3),
  income text,
  expense text,
  net_cashflow text
)
language sql
stable
security invoker
set search_path = ''
as $$
  with bounded as (
    select greatest(1, least(coalesce(p_months, 12), 36)) as n
  ),
  cutoff as (
    select (date_trunc('month', current_date) - ((select n - 1 from bounded) || ' months')::interval)::date as start_dt
  )
  select
    date_trunc('month', t.transaction_date)::date as month_start,
    t.currency,
    coalesce(sum(case when t.type = 'income' then t.amount else 0 end), 0)::numeric(19,4)::text as income,
    coalesce(sum(case when t.type = 'expense' then t.amount else 0 end), 0)::numeric(19,4)::text as expense,
    coalesce(sum(case when t.type = 'income' then t.amount else -t.amount end), 0)::numeric(19,4)::text as net_cashflow
  from public.transactions t
  where t.transaction_date >= (select start_dt from cutoff)
  group by date_trunc('month', t.transaction_date)::date, t.currency
  order by month_start asc, t.currency asc;
$$;

revoke all on function public.finance_monthly_trend(integer) from public, anon;
grant execute on function public.finance_monthly_trend(integer) to authenticated;

-- 5) budget_status(budget_id)
create or replace function public.budget_status(
  p_budget_id uuid
)
returns table (
  line_id uuid,
  category_id uuid,
  category_name text,
  category_color text,
  limit_amount text,
  spent_amount text,
  remaining_amount text,
  utilization_pct numeric(7,2),
  state text,
  excluded_other_currency_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with b as (
    select id, user_id, start_date, end_date, currency, warning_threshold_pct
    from public.budgets
    where id = p_budget_id
  ),
  other_curr as (
    select count(*)::bigint as cnt
    from public.transactions t
    join b on t.user_id = b.user_id
    where t.type = 'expense'
      and t.transaction_date between b.start_date and b.end_date
      and t.currency <> b.currency
      and t.category_id in (select category_id from public.budget_lines where budget_id = b.id)
  )
  select
    bl.id as line_id,
    bl.category_id,
    c.name as category_name,
    c.color as category_color,
    bl.limit_amount::text as limit_amount,
    coalesce(sp.spent, 0)::numeric(19,4)::text as spent_amount,
    (bl.limit_amount - coalesce(sp.spent, 0))::numeric(19,4)::text as remaining_amount,
    round((coalesce(sp.spent, 0) / bl.limit_amount) * 100, 2)::numeric(7,2) as utilization_pct,
    case
      when coalesce(sp.spent, 0) > bl.limit_amount then 'over'
      when round((coalesce(sp.spent, 0) / bl.limit_amount) * 100, 2) >= b.warning_threshold_pct then 'warning'
      else 'ok'
    end as state,
    (select cnt from other_curr) as excluded_other_currency_count
  from public.budget_lines bl
  join b on b.id = bl.budget_id
  join public.finance_categories c on c.id = bl.category_id and c.user_id = bl.user_id
  left join lateral (
    select sum(t.amount) as spent
    from public.transactions t
    where t.user_id = b.user_id
      and t.type = 'expense'
      and t.currency = b.currency
      and t.category_id = bl.category_id
      and t.transaction_date between b.start_date and b.end_date
  ) sp on true
  order by c.name asc;
$$;

revoke all on function public.budget_status(uuid) from public, anon;
grant execute on function public.budget_status(uuid) to authenticated;

-- 6) savings_goal_status()
create or replace function public.savings_goal_status()
returns table (
  id uuid,
  name text,
  currency char(3),
  target_amount text,
  current_amount text,
  progress_pct numeric(5,2),
  target_date date,
  linked_account_id uuid,
  status text,
  completed_at timestamptz,
  notes text,
  contribution_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    g.id,
    g.name,
    g.currency,
    g.target_amount::text as target_amount,
    coalesce(c.saved, 0)::numeric(19,4)::text as current_amount,
    least(100, greatest(0, round((coalesce(c.saved, 0) / g.target_amount) * 100, 2)))::numeric(5,2) as progress_pct,
    g.target_date,
    g.linked_account_id,
    g.status,
    g.completed_at,
    g.notes,
    coalesce(c.cnt, 0)::bigint as contribution_count
  from public.savings_goals g
  left join lateral (
    select sum(sc.amount) as saved, count(*) as cnt
    from public.savings_contributions sc
    where sc.goal_id = g.id and sc.user_id = g.user_id
  ) c on true
  order by
    case g.status when 'active' then 0 when 'completed' then 1 else 2 end,
    g.target_date asc nulls last,
    g.created_at desc;
$$;

revoke all on function public.savings_goal_status() from public, anon;
grant execute on function public.savings_goal_status() to authenticated;

-- 7) loan_status()
create or replace function public.loan_status()
returns table (
  id uuid,
  name text,
  lender text,
  currency char(3),
  principal_amount text,
  opening_outstanding text,
  outstanding_amount text,
  principal_repaid text,
  interest_paid text,
  progress_pct numeric(5,2),
  interest_rate_annual_pct text,
  emi_amount text,
  start_date date,
  tracking_start_date date,
  tenure_months smallint,
  next_due_date date,
  status text,
  notes text,
  payment_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    l.id,
    l.name,
    l.lender,
    l.currency,
    l.principal_amount::text,
    l.opening_outstanding::text,
    greatest(0, l.opening_outstanding - coalesce(p.paid_principal, 0))::numeric(19,4)::text as outstanding_amount,
    (l.principal_amount - greatest(0, l.opening_outstanding - coalesce(p.paid_principal, 0)))::numeric(19,4)::text as principal_repaid,
    coalesce(p.paid_interest, 0)::numeric(19,4)::text as interest_paid,
    least(100, greatest(0, round(((l.principal_amount - greatest(0, l.opening_outstanding - coalesce(p.paid_principal, 0))) / l.principal_amount) * 100, 2)))::numeric(5,2) as progress_pct,
    l.interest_rate_annual_pct::text,
    l.emi_amount::text,
    l.start_date,
    l.tracking_start_date,
    l.tenure_months,
    l.next_due_date,
    l.status,
    l.notes,
    coalesce(p.cnt, 0)::bigint as payment_count
  from public.loans l
  left join lateral (
    select
      sum(lp.principal_component) as paid_principal,
      sum(lp.interest_component) as paid_interest,
      count(*) as cnt
    from public.loan_payments lp
    where lp.loan_id = l.id and lp.user_id = l.user_id
  ) p on true
  order by
    case l.status when 'active' then 0 else 1 end,
    l.next_due_date asc nulls last,
    l.created_at desc;
$$;

revoke all on function public.loan_status() from public, anon;
grant execute on function public.loan_status() to authenticated;

-- 8) Atomic record_loan_payment RPC (payment + optional same-currency linked expense tx)
create or replace function public.record_loan_payment(
  p_loan_id uuid,
  p_payment_date date,
  p_amount numeric(19,4),
  p_principal numeric(19,4),
  p_interest numeric(19,4),
  p_fees numeric(19,4),
  p_note text default '',
  p_next_due_date date default null,
  p_tx_account_id uuid default null,
  p_tx_category_id uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_loan record;
  v_tx_id uuid := null;
  v_payment_id uuid;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  select id, name, currency into v_loan
  from public.loans
  where id = p_loan_id and user_id = v_uid;

  if v_loan.id is null then
    raise exception 'loan_not_found' using errcode = 'P0002';
  end if;

  if p_tx_account_id is not null then
    insert into public.transactions (
      user_id, account_id, category_id, type, amount, currency,
      transaction_date, description, notes, source
    )
    values (
      v_uid,
      p_tx_account_id,
      p_tx_category_id,
      'expense',
      p_amount,
      v_loan.currency,
      p_payment_date,
      left('Loan payment: ' || v_loan.name, 200),
      coalesce(p_note, ''),
      'manual'
    )
    returning id into v_tx_id;
  end if;

  insert into public.loan_payments (
    user_id, loan_id, currency, payment_date, amount,
    principal_component, interest_component, fees_component,
    transaction_id, note
  )
  values (
    v_uid, p_loan_id, v_loan.currency, p_payment_date, p_amount,
    p_principal, p_interest, p_fees,
    v_tx_id, coalesce(p_note, '')
  )
  returning id into v_payment_id;

  if p_next_due_date is not null then
    update public.loans
    set next_due_date = p_next_due_date
    where id = p_loan_id and user_id = v_uid;
  end if;

  return v_payment_id;
end;
$$;

revoke all on function public.record_loan_payment(uuid, date, numeric, numeric, numeric, numeric, text, date, uuid, uuid) from public, anon;
grant execute on function public.record_loan_payment(uuid, date, numeric, numeric, numeric, numeric, text, date, uuid, uuid) to authenticated;

-- 9) Atomic bulk transaction RPCs (FIN-14, max 500 IDs)
create or replace function public.bulk_delete_transactions(p_ids uuid[])
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
begin
  if coalesce(cardinality(p_ids), 0) = 0 or cardinality(p_ids) > 500 then
    raise exception 'bulk_ids_range_1_to_500' using errcode = '23514';
  end if;

  delete from public.transactions
  where id = any(p_ids) and user_id = auth.uid();

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.bulk_delete_transactions(uuid[]) from public, anon;
grant execute on function public.bulk_delete_transactions(uuid[]) to authenticated;

create or replace function public.bulk_recategorize_transactions(
  p_ids uuid[],
  p_category_id uuid
)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
  v_cat_kind public.cashflow_kind;
begin
  if coalesce(cardinality(p_ids), 0) = 0 or cardinality(p_ids) > 500 then
    raise exception 'bulk_ids_range_1_to_500' using errcode = '23514';
  end if;

  if p_category_id is not null then
    select kind into v_cat_kind
    from public.finance_categories
    where id = p_category_id and user_id = auth.uid();

    if v_cat_kind is null then
      raise exception 'category_not_found' using errcode = 'P0002';
    end if;

    update public.transactions
    set category_id = p_category_id
    where id = any(p_ids)
      and user_id = auth.uid()
      and type = v_cat_kind;
  else
    update public.transactions
    set category_id = null
    where id = any(p_ids) and user_id = auth.uid();
  end if;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.bulk_recategorize_transactions(uuid[], uuid) from public, anon;
grant execute on function public.bulk_recategorize_transactions(uuid[], uuid) to authenticated;

-- 10) Atomic undo import batch within 24h deadline (FIN-12)
create or replace function public.delete_import_batch(p_batch_id uuid)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_batch record;
  v_deleted integer;
begin
  select id, status, undo_deadline into v_batch
  from public.import_batches
  where id = p_batch_id and user_id = auth.uid()
  for update;

  if v_batch.id is null then
    raise exception 'import_batch_not_found' using errcode = 'P0002';
  end if;

  if v_batch.status <> 'committed' then
    raise exception 'import_batch_already_undone' using errcode = '23514';
  end if;

  if now() > v_batch.undo_deadline then
    raise exception 'import_batch_undo_window_expired' using errcode = '23514';
  end if;

  delete from public.transactions
  where import_batch_id = p_batch_id and user_id = auth.uid();

  get diagnostics v_deleted = row_count;

  update public.import_batches
  set status = 'undone'
  where id = p_batch_id and user_id = auth.uid();

  return v_deleted;
end;
$$;

revoke all on function public.delete_import_batch(uuid) from public, anon;
grant execute on function public.delete_import_batch(uuid) to authenticated;

-- 11) Recurring transaction materializer (private, service_role / pg_cron hourly)
create or replace function private.advance_recurring_date(
  p_freq public.recurrence_freq,
  p_interval smallint,
  p_by_month_day smallint,
  p_current date
)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_int integer := greatest(1, coalesce(p_interval, 1));
  v_target_month date;
  v_last_day integer;
  v_desired_day integer;
begin
  if p_freq = 'daily' then
    return p_current + v_int;
  elsif p_freq = 'weekly' then
    return p_current + (7 * v_int);
  elsif p_freq = 'monthly' then
    v_target_month := (date_trunc('month', p_current) + (v_int || ' months')::interval)::date;
    v_last_day := extract(day from (date_trunc('month', v_target_month) + interval '1 month - 1 day'))::integer;
    v_desired_day := coalesce(p_by_month_day, extract(day from p_current)::integer);
    return make_date(
      extract(year from v_target_month)::integer,
      extract(month from v_target_month)::integer,
      least(v_desired_day, v_last_day)
    );
  else
    v_target_month := (date_trunc('month', p_current) + (v_int || ' years')::interval)::date;
    v_last_day := extract(day from (date_trunc('month', v_target_month) + interval '1 month - 1 day'))::integer;
    v_desired_day := coalesce(p_by_month_day, extract(day from p_current)::integer);
    return make_date(
      extract(year from v_target_month)::integer,
      extract(month from v_target_month)::integer,
      least(v_desired_day, v_last_day)
    );
  end if;
end;
$$;

create or replace function private.materialize_recurring_transactions(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rule record;
  v_local_today date;
  v_next date;
  v_created integer := 0;
begin
  for v_rule in
    select r.*, p.timezone
    from public.recurring_transaction_rules r
    join public.profiles p on p.id = r.user_id
    where r.is_active = true
      and r.auto_post = true
      and r.next_occurrence_date <= (p_now at time zone p.timezone)::date
    for update of r skip locked
  loop
    v_local_today := (p_now at time zone v_rule.timezone)::date;

    while v_rule.next_occurrence_date <= v_local_today
      and (v_rule.end_date is null or v_rule.next_occurrence_date <= v_rule.end_date)
    loop
      insert into public.transactions (
        user_id, account_id, category_id, type, amount, currency,
        transaction_date, payment_method, description, source,
        recurring_rule_id, occurrence_date
      )
      values (
        v_rule.user_id, v_rule.account_id, v_rule.category_id, v_rule.type, v_rule.amount, v_rule.currency,
        v_rule.next_occurrence_date, v_rule.payment_method, v_rule.description, 'recurring',
        v_rule.id, v_rule.next_occurrence_date
      )
      on conflict (recurring_rule_id, occurrence_date)
      where recurring_rule_id is not null and occurrence_date is not null
      do nothing;

      if found then
        v_created := v_created + 1;
      end if;

      v_next := private.advance_recurring_date(
        v_rule.freq, v_rule.interval, v_rule.by_month_day, v_rule.next_occurrence_date
      );
      v_rule.next_occurrence_date := v_next;

      update public.recurring_transaction_rules
      set
        next_occurrence_date = v_next,
        is_active = case when v_rule.end_date is not null and v_next > v_rule.end_date then false else is_active end
      where id = v_rule.id;
    end loop;
  end loop;

  return v_created;
end;
$$;

revoke all on function private.materialize_recurring_transactions(timestamptz) from public, anon, authenticated;
grant execute on function private.materialize_recurring_transactions(timestamptz) to service_role;

-- Optional hourly pg_cron registration (runs cleanly when pg_cron is enabled).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if not exists (select 1 from cron.job where jobname = 'orbit_materialize_recurring_tx') then
      perform cron.schedule(
        'orbit_materialize_recurring_tx',
        '15 * * * *',
        'select private.materialize_recurring_transactions(now());'
      );
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Extend search_workspace() to include transactions (Phase 3)
-- ---------------------------------------------------------------------------
create or replace function public.search_workspace(
  p_query text,
  p_scopes text[] default array['tasks', 'goals', 'notes', 'transactions'],
  p_include_archived boolean default false,
  p_limit integer default 24
)
returns table (
  entity_type text,
  entity_id uuid,
  title text,
  snippet text,
  href text,
  rank real,
  updated_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_clean text := btrim(coalesce(p_query, ''));
  v_tsq tsquery;
  v_like text;
  v_lim integer := greatest(1, least(coalesce(p_limit, 24), 50));
begin
  if char_length(v_clean) < 1 then
    return;
  end if;

  v_tsq := websearch_to_tsquery('simple', v_clean);
  v_like := '%' || replace(replace(replace(v_clean, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
  with combined as (
    select
      'task'::text as entity_type,
      t.id as entity_id,
      t.title as title,
      left(coalesce(nullif(t.description, ''), 'Status: ' || t.status::text), 180) as snippet,
      '/planner/tasks/' || t.id::text as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(t.fts, v_tsq) else 0::real end,
        case when t.title ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      t.updated_at
    from public.tasks t
    where 'tasks' = any(p_scopes)
      and (
        (v_tsq <> ''::tsquery and t.fts @@ v_tsq)
        or t.title ilike v_like escape '\'
        or t.description ilike v_like escape '\'
        or exists (select 1 from unnest(t.tags) as tg where tg ilike v_like escape '\')
      )

    union all

    select
      'goal'::text as entity_type,
      g.id as entity_id,
      g.title as title,
      left(coalesce(nullif(g.description, ''), g.category || ' · ' || g.status::text), 180) as snippet,
      '/growth/goals/' || g.id::text as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(g.fts, v_tsq) else 0::real end,
        case when g.title ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      g.updated_at
    from public.goals g
    where 'goals' = any(p_scopes)
      and (p_include_archived or g.status <> 'archived')
      and (
        (v_tsq <> ''::tsquery and g.fts @@ v_tsq)
        or g.title ilike v_like escape '\'
        or g.description ilike v_like escape '\'
      )

    union all

    select
      'note'::text as entity_type,
      n.id as entity_id,
      coalesce(nullif(btrim(n.title), ''), 'Untitled note') as title,
      left(coalesce(nullif(btrim(n.content_md), ''), 'Empty note'), 180) as snippet,
      '/vault/notes/' || n.id::text as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(n.fts, v_tsq) else 0::real end,
        case when n.title ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      n.updated_at
    from public.notes n
    where 'notes' = any(p_scopes)
      and (p_include_archived or n.archived_at is null)
      and (
        (v_tsq <> ''::tsquery and n.fts @@ v_tsq)
        or n.title ilike v_like escape '\'
        or n.content_md ilike v_like escape '\'
        or exists (select 1 from unnest(n.tags) as tg where tg ilike v_like escape '\')
      )

    union all

    select
      'transaction'::text as entity_type,
      tx.id as entity_id,
      coalesce(nullif(btrim(tx.description), ''), initcap(tx.type::text) || ' · ' || tx.currency || ' ' || tx.amount::text) as title,
      left(tx.transaction_date::text || ' · ' || tx.currency || ' ' || tx.amount::text || case when tx.notes <> '' then ' · ' || tx.notes else '' end, 180) as snippet,
      '/finance/transactions/' || tx.id::text as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(tx.fts, v_tsq) else 0::real end,
        case when tx.description ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      tx.updated_at
    from public.transactions tx
    where 'transactions' = any(p_scopes)
      and (
        (v_tsq <> ''::tsquery and tx.fts @@ v_tsq)
        or tx.description ilike v_like escape '\'
        or tx.notes ilike v_like escape '\'
        or exists (select 1 from unnest(tx.tags) as tg where tg ilike v_like escape '\')
      )
  )
  select c.entity_type, c.entity_id, c.title, c.snippet, c.href, c.rank, c.updated_at
  from combined c
  order by c.rank desc, c.updated_at desc
  limit v_lim;
$$;
