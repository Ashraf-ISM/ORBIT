-- 0015_finance_people.sql
-- Finance: People & Family Money tracker.
--   * finance_people            — people you exchange money with (Home/Parents, Brother, Friend…).
--   * people_money_entries      — dated, purposeful money given / received / lent / borrowed / repaid.
--   * create_people_money_entry — SECURITY INVOKER RPC that atomically records an entry AND (optionally)
--                                 the matching income/expense transaction in an account ledger.
--   * Seeds "Family & Home" (expense) and "Family support" (income) default categories + backfill.
--
-- Security model mirrors 0008_finance: user_id ownership on every row, composite (id, user_id)
-- foreign keys so an entry can never reference another user's person / account / transaction,
-- FORCE ROW LEVEL SECURITY, explicit column-agnostic grants, and finance audit trail triggers.

-- ---------------------------------------------------------------------------
-- 1. finance_people
-- ---------------------------------------------------------------------------
create table public.finance_people (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null
    constraint finance_people_name_len check (char_length(btrim(name)) between 1 and 80),
  relationship text not null default 'family'
    constraint finance_people_relationship_check
    check (relationship in ('family', 'friend', 'colleague', 'landlord', 'other')),
  relation_label text not null default ''
    constraint finance_people_relation_label_len check (char_length(relation_label) <= 40),
  notes text not null default ''
    constraint finance_people_notes_len check (char_length(notes) <= 500),
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint finance_people_id_user_unique unique (id, user_id)
);

create unique index finance_people_user_name_unique
  on public.finance_people (user_id, lower(btrim(name)));
create index finance_people_user_active_idx
  on public.finance_people (user_id, is_archived, name);

create trigger finance_people_set_updated_at
  before update on public.finance_people
  for each row execute function private.set_updated_at();

alter table public.finance_people enable row level security;
alter table public.finance_people force row level security;

revoke all on public.finance_people from public, anon, authenticated;
grant select, insert, update, delete on public.finance_people to authenticated;

create policy "finance_people_select_own" on public.finance_people for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "finance_people_insert_own" on public.finance_people for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "finance_people_update_own" on public.finance_people for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "finance_people_delete_own" on public.finance_people for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 2. people_money_entries
-- ---------------------------------------------------------------------------
-- kind semantics (amount is ALWAYS positive; direction comes from kind — mirrors D-005):
--   given         money you gave / sent with no expectation of return (e.g. sent home, pocket money)
--   received      money you received as support / gift
--   lent          you lent money      -> they owe you
--   borrowed      you borrowed money  -> you owe them
--   repaid_to_me  they repaid you     -> reduces what they owe
--   repaid_by_me  you repaid them     -> reduces what you owe
create table public.people_money_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  person_id uuid not null,
  kind text not null
    constraint people_money_kind_check
    check (kind in ('given', 'received', 'lent', 'borrowed', 'repaid_to_me', 'repaid_by_me')),
  amount numeric(19,4) not null
    constraint people_money_amount_pos check (amount > 0),
  currency char(3) not null default 'INR'
    constraint people_money_currency_iso check (currency ~ '^[A-Z]{3}$'),
  entry_date date not null,
  purpose text not null default 'other'
    constraint people_money_purpose_check
    check (purpose in (
      'household', 'groceries', 'rent', 'education', 'medical', 'allowance',
      'festival_gift', 'emergency', 'travel', 'business', 'bills', 'other'
    )),
  description text not null default ''
    constraint people_money_desc_len check (char_length(description) <= 200),
  payment_method public.payment_method null,
  due_date date null,
  account_id uuid null,
  transaction_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint people_money_id_user_unique unique (id, user_id),
  constraint people_money_due_after_entry check (due_date is null or due_date >= entry_date),
  constraint people_money_due_only_for_loans
    check (due_date is null or kind in ('lent', 'borrowed')),
  constraint people_money_person_fk foreign key (person_id, user_id)
    references public.finance_people(id, user_id) on delete cascade,
  constraint people_money_account_fk foreign key (account_id, user_id, currency)
    references public.finance_accounts(id, user_id, currency) on delete set null (account_id),
  constraint people_money_transaction_fk foreign key (transaction_id, user_id)
    references public.transactions(id, user_id) on delete set null (transaction_id)
);

create index people_money_user_date_idx
  on public.people_money_entries (user_id, entry_date desc, created_at desc);
create index people_money_user_person_date_idx
  on public.people_money_entries (user_id, person_id, entry_date desc);
create unique index people_money_transaction_unique
  on public.people_money_entries (transaction_id)
  where transaction_id is not null;

create trigger people_money_set_updated_at
  before update on public.people_money_entries
  for each row execute function private.set_updated_at();

create trigger people_money_audit_row
  after insert or update or delete on public.people_money_entries
  for each row execute function private.audit_finance_row();

alter table public.people_money_entries enable row level security;
alter table public.people_money_entries force row level security;

revoke all on public.people_money_entries from public, anon, authenticated;
grant select, insert, update, delete on public.people_money_entries to authenticated;

create policy "people_money_select_own" on public.people_money_entries for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "people_money_insert_own" on public.people_money_entries for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "people_money_update_own" on public.people_money_entries for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "people_money_delete_own" on public.people_money_entries for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 3. Atomic entry + optional account-ledger transaction (SECURITY INVOKER => RLS applies)
-- ---------------------------------------------------------------------------
-- Only 'given' (-> expense) and 'received' (-> income) may be mirrored into an account ledger.
-- Loans/repayments are NOT income or expense and are intentionally never posted as such.
create or replace function public.create_people_money_entry(
  p_person_id uuid,
  p_kind text,
  p_amount numeric,
  p_currency text,
  p_entry_date date,
  p_purpose text default 'other',
  p_description text default '',
  p_payment_method public.payment_method default null,
  p_due_date date default null,
  p_account_id uuid default null,
  p_category_id uuid default null,
  p_record_in_ledger boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_person_name text;
  v_currency char(3) := upper(btrim(coalesce(p_currency, 'INR')));
  v_tx_id uuid := null;
  v_entry_id uuid;
  v_desc text := left(btrim(coalesce(p_description, '')), 200);
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  select name into v_person_name
  from public.finance_people
  where id = p_person_id and user_id = v_uid;

  if v_person_name is null then
    raise exception 'person_not_found' using errcode = 'P0002';
  end if;

  if p_record_in_ledger then
    if p_kind not in ('given', 'received') then
      raise exception 'people_ledger_kind_not_postable' using errcode = '23514';
    end if;
    if p_account_id is null then
      raise exception 'people_ledger_account_required' using errcode = '23514';
    end if;

    insert into public.transactions (
      user_id, account_id, category_id, type, amount, currency,
      transaction_date, payment_method, description, notes, tags, source
    )
    values (
      v_uid,
      p_account_id,
      p_category_id,
      (case when p_kind = 'given' then 'expense' else 'income' end)::public.cashflow_kind,
      p_amount,
      v_currency,
      p_entry_date,
      p_payment_method,
      left(
        case
          when p_kind = 'given' then 'To ' || v_person_name
          else 'From ' || v_person_name
        end || case when v_desc <> '' then ' — ' || v_desc else '' end,
        200
      ),
      'Recorded from People & Family money tracker.',
      array['people'],
      'manual'
    )
    returning id into v_tx_id;
  end if;

  insert into public.people_money_entries (
    user_id, person_id, kind, amount, currency, entry_date, purpose, description,
    payment_method, due_date, account_id, transaction_id
  )
  values (
    v_uid, p_person_id, p_kind, p_amount, v_currency, p_entry_date,
    coalesce(p_purpose, 'other'), v_desc, p_payment_method, p_due_date,
    p_account_id, v_tx_id
  )
  returning id into v_entry_id;

  return v_entry_id;
end;
$$;

revoke all on function public.create_people_money_entry(
  uuid, text, numeric, text, date, text, text, public.payment_method, date, uuid, uuid, boolean
) from public, anon;
grant execute on function public.create_people_money_entry(
  uuid, text, numeric, text, date, text, text, public.payment_method, date, uuid, uuid, boolean
) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Default "Family & Home" / "Family support" categories + idempotent backfill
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
    (p_user_id, 'Family & Home', 'expense', 'users', 'chart-3', false, true),
    (p_user_id, 'Loan & EMI', 'expense', 'landmark', 'chart-4', true, true),
    (p_user_id, 'Other', 'expense', 'tag', 'chart-5', false, true),
    (p_user_id, 'Salary', 'income', 'briefcase', 'chart-2', false, true),
    (p_user_id, 'Freelance income', 'income', 'laptop', 'chart-1', false, true),
    (p_user_id, 'Investment income', 'income', 'trending-up', 'chart-3', false, true),
    (p_user_id, 'Family support', 'income', 'users', 'chart-6', false, true),
    (p_user_id, 'Other income', 'income', 'plus-circle', 'chart-5', false, true)
  on conflict (user_id, kind, lower(name)) do nothing;
end;
$$;

revoke all on function private.seed_default_finance_categories(uuid) from public, anon, authenticated;

insert into public.finance_categories (user_id, name, kind, icon, color, is_debt_repayment, is_default)
select p.id, c.name, c.kind::public.cashflow_kind, c.icon, c.color, false, true
from public.profiles p
cross join (values
  ('Family & Home', 'expense', 'users', 'chart-3'),
  ('Family support', 'income', 'users', 'chart-6')
) as c(name, kind, icon, color)
on conflict (user_id, kind, lower(name)) do nothing;
