-- 0003_saas_core.sql
-- Phase 1: Plans, plan_prices, plan_features, non-cascading subscriptions/payments (ADR-04),
-- billing_events, usage_records, audit_logs, private.rate_limits, private.account_deletions,
-- current_entitlements(), hardened consume_usage() (ADR-13), private.refund_usage(),
-- private.rate_limit_hit(), and private.anonymize_user_billing().

-- ---------------------------------------------------------------------------
-- Public catalog tables (plans, plan_prices, plan_features)
-- ---------------------------------------------------------------------------
create table public.plans (
  id text primary key constraint plans_id_check check (id in ('free', 'plus', 'pro')),
  name text not null constraint plans_name_len check (char_length(name) between 1 and 40),
  description text not null default '' constraint plans_desc_len check (char_length(description) <= 300),
  sort_order smallint not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger plans_set_updated_at
  before update on public.plans
  for each row execute function private.set_updated_at();

alter table public.plans enable row level security;
alter table public.plans force row level security;
revoke all on public.plans from public, anon, authenticated;
grant select on public.plans to anon, authenticated;

create policy "plans_select_active"
  on public.plans
  for select
  to anon, authenticated
  using (is_active = true);

create table public.plan_prices (
  id uuid primary key default gen_random_uuid(),
  plan_id text not null references public.plans(id) on delete cascade,
  interval text not null constraint plan_prices_interval_check check (interval in ('month', 'year')),
  currency char(3) not null constraint plan_prices_currency_iso check (currency ~ '^[A-Z]{3}$'),
  amount numeric(19,4) not null constraint plan_prices_amount_nonneg check (amount >= 0),
  tax_inclusive boolean not null default true,
  provider text not null constraint plan_prices_provider_check check (provider in ('razorpay', 'stripe')),
  provider_plan_id text not null unique,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger plan_prices_set_updated_at
  before update on public.plan_prices
  for each row execute function private.set_updated_at();

alter table public.plan_prices enable row level security;
alter table public.plan_prices force row level security;
revoke all on public.plan_prices from public, anon, authenticated;
grant select on public.plan_prices to anon, authenticated;

create policy "plan_prices_select_active"
  on public.plan_prices
  for select
  to anon, authenticated
  using (is_active = true);

create table public.plan_features (
  plan_id text not null references public.plans(id) on delete cascade,
  feature_key text not null constraint plan_features_key_len check (char_length(feature_key) between 1 and 80),
  is_enabled boolean not null default false,
  limit_value bigint null constraint plan_features_limit_nonneg check (limit_value is null or limit_value >= 0),
  limit_period text not null default 'none'
    constraint plan_features_period_check check (limit_period in ('day', 'month', 'lifetime', 'none')),
  primary key (plan_id, feature_key)
);

alter table public.plan_features enable row level security;
alter table public.plan_features force row level security;
revoke all on public.plan_features from public, anon, authenticated;
grant select on public.plan_features to anon, authenticated;

create policy "plan_features_select_all"
  on public.plan_features
  for select
  to anon, authenticated
  using (true);

-- Seed baseline plans & feature catalog (docs/architecture/11-subscriptions-and-entitlements.md §2).
insert into public.plans (id, name, description, sort_order, is_active) values
  ('free', 'Free', 'Core personal workspace with essential finance, planner, growth, notes, and starter AI.', 1, true),
  ('plus', 'Plus', 'Advanced analytics, higher AI limits, weekly reviews, and expanded storage.', 2, true),
  ('pro', 'Pro', 'Highest AI and storage limits, monthly reports, automations, and priority support.', 3, true)
on conflict (id) do nothing;

insert into public.plan_features (plan_id, feature_key, is_enabled, limit_value, limit_period) values
  -- Free
  ('free', 'ai.messages', true, 30, 'month'),
  ('free', 'ai.document_actions', true, 3, 'month'),
  ('free', 'ai.weekly_review', false, 0, 'none'),
  ('free', 'ai.monthly_report', false, 0, 'none'),
  ('free', 'finance.advanced_analytics', false, 0, 'none'),
  ('free', 'finance.csv_import', true, 500, 'month'),
  ('free', 'finance.accounts', true, 10, 'lifetime'),
  ('free', 'vault.storage_bytes', true, 524288000, 'lifetime'),
  ('free', 'vault.max_file_bytes', true, 10485760, 'none'),
  ('free', 'vault.note_versions', false, 0, 'none'),
  ('free', 'planner.advanced', false, 0, 'none'),
  ('free', 'reports.export', false, 0, 'none'),
  ('free', 'automations', false, 0, 'none'),
  ('free', 'support.priority', false, 0, 'none'),
  -- Plus
  ('plus', 'ai.messages', true, 400, 'month'),
  ('plus', 'ai.document_actions', true, 50, 'month'),
  ('plus', 'ai.weekly_review', true, null, 'none'),
  ('plus', 'ai.monthly_report', false, 0, 'none'),
  ('plus', 'finance.advanced_analytics', true, null, 'none'),
  ('plus', 'finance.csv_import', true, 10000, 'month'),
  ('plus', 'finance.accounts', true, null, 'lifetime'),
  ('plus', 'vault.storage_bytes', true, 5368709120, 'lifetime'),
  ('plus', 'vault.max_file_bytes', true, 26214400, 'none'),
  ('plus', 'vault.note_versions', true, null, 'none'),
  ('plus', 'planner.advanced', true, null, 'none'),
  ('plus', 'reports.export', true, null, 'none'),
  ('plus', 'automations', false, 0, 'none'),
  ('plus', 'support.priority', false, 0, 'none'),
  -- Pro
  ('pro', 'ai.messages', true, 1500, 'month'),
  ('pro', 'ai.document_actions', true, 200, 'month'),
  ('pro', 'ai.weekly_review', true, null, 'none'),
  ('pro', 'ai.monthly_report', true, null, 'none'),
  ('pro', 'finance.advanced_analytics', true, null, 'none'),
  ('pro', 'finance.csv_import', true, 50000, 'month'),
  ('pro', 'finance.accounts', true, null, 'lifetime'),
  ('pro', 'vault.storage_bytes', true, 21474836480, 'lifetime'),
  ('pro', 'vault.max_file_bytes', true, 52428800, 'none'),
  ('pro', 'vault.note_versions', true, null, 'none'),
  ('pro', 'planner.advanced', true, null, 'none'),
  ('pro', 'reports.export', true, null, 'none'),
  ('pro', 'automations', true, null, 'none'),
  ('pro', 'support.priority', true, null, 'none')
on conflict (plan_id, feature_key) do nothing;

-- ---------------------------------------------------------------------------
-- subscriptions & payments (non-cascading anonymized retention — ADR-04)
-- Note: Architectural separation only; statutory compliance subject to legal review (OQ-05).
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null references public.profiles(id) on delete set null,
  anonymized_user_hash text null,
  plan_id text not null references public.plans(id),
  status public.subscription_status not null default 'pending',
  provider text not null constraint subscriptions_provider_check check (provider in ('razorpay', 'stripe', 'manual')),
  provider_customer_id text null,
  provider_subscription_id text null unique,
  price_id uuid null references public.plan_prices(id) on delete set null,
  current_period_start timestamptz null,
  current_period_end timestamptz null,
  cancel_at_period_end boolean not null default false,
  cancelled_at timestamptz null,
  last_provider_event_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subscriptions_owner_or_anon check (user_id is not null or anonymized_user_hash is not null)
);

create unique index subscriptions_one_active_per_user_idx
  on public.subscriptions (user_id)
  where user_id is not null and status in ('pending', 'trialing', 'active', 'past_due');

create index subscriptions_user_id_idx on public.subscriptions (user_id) where user_id is not null;

create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function private.set_updated_at();

alter table public.subscriptions enable row level security;
alter table public.subscriptions force row level security;
revoke all on public.subscriptions from public, anon, authenticated;
grant select on public.subscriptions to authenticated;

create policy "subscriptions_select_own"
  on public.subscriptions
  for select
  to authenticated
  using (user_id is not null and (select auth.uid()) = user_id);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null references public.profiles(id) on delete set null,
  anonymized_user_hash text null,
  subscription_id uuid null references public.subscriptions(id) on delete set null,
  provider text not null constraint payments_provider_check check (provider in ('razorpay', 'stripe')),
  provider_payment_id text not null unique,
  amount numeric(19,4) not null constraint payments_amount_pos check (amount > 0),
  currency char(3) not null constraint payments_currency_iso check (currency ~ '^[A-Z]{3}$'),
  status text not null constraint payments_status_check check (status in ('captured', 'failed', 'refunded')),
  paid_at timestamptz null,
  provider_invoice_id text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_owner_or_anon check (user_id is not null or anonymized_user_hash is not null)
);

create index payments_user_id_idx on public.payments (user_id, created_at desc) where user_id is not null;

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function private.set_updated_at();

alter table public.payments enable row level security;
alter table public.payments force row level security;
revoke all on public.payments from public, anon, authenticated;
grant select on public.payments to authenticated;

create policy "payments_select_own"
  on public.payments
  for select
  to authenticated
  using (user_id is not null and (select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- billing_events (service-role only; RLS enabled with zero policies)
-- ---------------------------------------------------------------------------
create table public.billing_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null constraint billing_events_provider_check check (provider in ('razorpay', 'stripe')),
  provider_event_id text not null,
  event_type text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz null,
  error text null,
  unique (provider, provider_event_id)
);

alter table public.billing_events enable row level security;
alter table public.billing_events force row level security;
revoke all on public.billing_events from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- usage_records (select own only; writes exclusively via consume_usage / private.refund_usage)
-- ---------------------------------------------------------------------------
create table public.usage_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  feature_key text not null constraint usage_records_key_len check (char_length(feature_key) between 1 and 80),
  period_start date not null,
  quantity bigint not null default 0 constraint usage_records_qty_nonneg check (quantity >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  unique (user_id, feature_key, period_start)
);

create trigger usage_records_set_updated_at
  before update on public.usage_records
  for each row execute function private.set_updated_at();

alter table public.usage_records enable row level security;
alter table public.usage_records force row level security;
revoke all on public.usage_records from public, anon, authenticated;
grant select on public.usage_records to authenticated;

create policy "usage_records_select_own"
  on public.usage_records
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- audit_logs (select own only; written exclusively by triggers/definer functions)
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor text not null constraint audit_logs_actor_check check (actor in ('user', 'ai', 'system', 'billing')),
  action text not null constraint audit_logs_action_len check (char_length(action) between 1 and 80),
  entity_table text not null constraint audit_logs_table_len check (char_length(entity_table) between 1 and 80),
  entity_id uuid null,
  old_data jsonb null,
  new_data jsonb null,
  created_at timestamptz not null default now()
);

create index audit_logs_entity_idx
  on public.audit_logs (user_id, entity_table, entity_id, created_at desc);

alter table public.audit_logs enable row level security;
alter table public.audit_logs force row level security;
revoke all on public.audit_logs from public, anon, authenticated;
grant select on public.audit_logs to authenticated;

create policy "audit_logs_select_own"
  on public.audit_logs
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Audit trigger for user_settings privacy changes.
create or replace function private.audit_user_settings_privacy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (old.ai_consented_at is distinct from new.ai_consented_at)
     or (old.ai_access_finance is distinct from new.ai_access_finance)
     or (old.ai_access_planner is distinct from new.ai_access_planner)
     or (old.ai_access_growth is distinct from new.ai_access_growth)
     or (old.ai_access_career is distinct from new.ai_access_career)
     or (old.ai_access_notes is distinct from new.ai_access_notes)
     or (old.ai_access_documents is distinct from new.ai_access_documents)
     or (old.ai_access_journal is distinct from new.ai_access_journal)
     or (old.ai_history_enabled is distinct from new.ai_history_enabled)
     or (old.ai_memory_enabled is distinct from new.ai_memory_enabled)
     or (old.analytics_consent is distinct from new.analytics_consent)
     or (old.hide_journal_previews is distinct from new.hide_journal_previews)
     or (old.include_journal_in_search is distinct from new.include_journal_in_search)
  then
    insert into public.audit_logs (user_id, actor, action, entity_table, entity_id, old_data, new_data)
    values (
      new.user_id,
      'user',
      'privacy_settings_updated',
      'user_settings',
      new.user_id,
      jsonb_build_object(
        'ai_consented_at', old.ai_consented_at,
        'ai_access_finance', old.ai_access_finance,
        'ai_access_planner', old.ai_access_planner,
        'ai_access_growth', old.ai_access_growth,
        'ai_access_career', old.ai_access_career,
        'ai_access_notes', old.ai_access_notes,
        'ai_access_documents', old.ai_access_documents,
        'ai_access_journal', old.ai_access_journal,
        'ai_history_enabled', old.ai_history_enabled,
        'ai_memory_enabled', old.ai_memory_enabled,
        'analytics_consent', old.analytics_consent,
        'hide_journal_previews', old.hide_journal_previews,
        'include_journal_in_search', old.include_journal_in_search
      ),
      jsonb_build_object(
        'ai_consented_at', new.ai_consented_at,
        'ai_access_finance', new.ai_access_finance,
        'ai_access_planner', new.ai_access_planner,
        'ai_access_growth', new.ai_access_growth,
        'ai_access_career', new.ai_access_career,
        'ai_access_notes', new.ai_access_notes,
        'ai_access_documents', new.ai_access_documents,
        'ai_access_journal', new.ai_access_journal,
        'ai_history_enabled', new.ai_history_enabled,
        'ai_memory_enabled', new.ai_memory_enabled,
        'analytics_consent', new.analytics_consent,
        'hide_journal_previews', new.hide_journal_previews,
        'include_journal_in_search', new.include_journal_in_search
      )
    );
  end if;
  return new;
end;
$$;

create trigger user_settings_audit_privacy
  after update on public.user_settings
  for each row execute function private.audit_user_settings_privacy();

-- ---------------------------------------------------------------------------
-- Private operational tables: rate_limits & account_deletions
-- ---------------------------------------------------------------------------
create table private.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 0 check (count >= 0),
  primary key (key, window_start)
);

create table private.account_deletions (
  id uuid primary key default gen_random_uuid(),
  user_hash text not null,
  deleted_at timestamptz not null default now(),
  reason_code text null
);

-- ---------------------------------------------------------------------------
-- Entitlement & quota functions (ADR-13 hardened)
-- ---------------------------------------------------------------------------
create or replace function public.current_entitlements()
returns table (
  plan_id text,
  subscription_status public.subscription_status,
  feature_key text,
  is_enabled boolean,
  limit_value bigint,
  limit_period text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_plan text := 'free';
  v_status public.subscription_status := 'active';
  v_sub record;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  select s.plan_id, s.status, s.current_period_end, s.cancel_at_period_end
  into v_sub
  from public.subscriptions s
  where s.user_id = v_uid
  order by s.created_at desc
  limit 1;

  if found then
    if v_sub.status in ('active', 'trialing') then
      v_plan := v_sub.plan_id;
      v_status := v_sub.status;
    elsif v_sub.status = 'past_due'
      and v_sub.current_period_end is not null
      and now() <= v_sub.current_period_end + interval '7 days' then
      v_plan := v_sub.plan_id;
      v_status := 'past_due';
    elsif v_sub.status = 'cancelled'
      and v_sub.cancel_at_period_end = true
      and v_sub.current_period_end is not null
      and now() <= v_sub.current_period_end then
      v_plan := v_sub.plan_id;
      v_status := 'cancelled';
    else
      v_plan := 'free';
      v_status := 'active';
    end if;
  end if;

  return query
  select
    v_plan,
    v_status,
    pf.feature_key,
    pf.is_enabled,
    pf.limit_value,
    pf.limit_period
  from public.plan_features pf
  where pf.plan_id = v_plan
  order by pf.feature_key;
end;
$$;

revoke all on function public.current_entitlements() from public, anon;
grant execute on function public.current_entitlements() to authenticated;

create or replace function public.consume_usage(
  p_feature_key text,
  p_qty bigint default 1
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_enabled boolean;
  v_limit bigint;
  v_period text;
  v_period_start date;
  v_new_qty bigint;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  if p_qty is null or p_qty <= 0 then
    raise exception 'invalid_usage_quantity' using errcode = '23514';
  end if;

  select ce.is_enabled, ce.limit_value, ce.limit_period
  into v_enabled, v_limit, v_period
  from public.current_entitlements() ce
  where ce.feature_key = p_feature_key;

  if not found or v_enabled is distinct from true then
    raise exception 'plan_required' using errcode = 'P0001';
  end if;

  -- ADR-13: Guard first-insert overflow BEFORE upsert (ON CONFLICT WHERE does not run on first INSERT).
  if v_limit is not null and p_qty > v_limit then
    raise exception 'quota_exceeded' using errcode = 'P0001';
  end if;

  if v_period = 'day' then
    v_period_start := (now() at time zone 'UTC')::date;
  elsif v_period = 'month' then
    v_period_start := date_trunc('month', now() at time zone 'UTC')::date;
  else
    v_period_start := date '1970-01-01';
  end if;

  insert into public.usage_records (user_id, feature_key, period_start, quantity)
  values (v_uid, p_feature_key, v_period_start, p_qty)
  on conflict (user_id, feature_key, period_start) do update
    set quantity = public.usage_records.quantity + p_qty,
        updated_at = now()
    where v_limit is null or public.usage_records.quantity + p_qty <= v_limit
  returning quantity into v_new_qty;

  if v_new_qty is null then
    raise exception 'quota_exceeded' using errcode = 'P0001';
  end if;

  if v_limit is null then
    return null;
  end if;

  return greatest(v_limit - v_new_qty, 0);
end;
$$;

revoke all on function public.consume_usage(text, bigint) from public, anon;
grant execute on function public.consume_usage(text, bigint) to authenticated;

-- Service-role-only usage refund on upstream AI failure (ADR-13).
create or replace function private.refund_usage(
  p_user_id uuid,
  p_feature_key text,
  p_qty bigint default 1,
  p_period_start date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_period_start date := coalesce(p_period_start, date_trunc('month', now() at time zone 'UTC')::date);
begin
  if p_qty is null or p_qty <= 0 then
    raise exception 'invalid_refund_quantity' using errcode = '23514';
  end if;

  update public.usage_records
  set quantity = greatest(quantity - p_qty, 0),
      updated_at = now()
  where user_id = p_user_id
    and feature_key = p_feature_key
    and period_start = v_period_start;
end;
$$;

revoke all on function private.refund_usage(uuid, text, bigint, date) from public, anon, authenticated;
grant execute on function private.refund_usage(uuid, text, bigint, date) to service_role;

-- Service-role-only fixed-window rate limiter (ADR-13: isolated in private schema).
create or replace function private.rate_limit_hit(
  p_key text,
  p_window_sec integer,
  p_max integer
)
returns table (
  allowed boolean,
  current_count integer,
  reset_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_epoch bigint := floor(extract(epoch from now()))::bigint;
  v_bucket_epoch bigint;
  v_window_start timestamptz;
  v_count integer;
begin
  if p_window_sec is null or p_window_sec <= 0 or p_max is null or p_max <= 0 then
    raise exception 'invalid_rate_limit_params' using errcode = '23514';
  end if;

  v_bucket_epoch := (v_epoch / p_window_sec) * p_window_sec;
  v_window_start := to_timestamp(v_bucket_epoch);

  insert into private.rate_limits (key, window_start, count)
  values (p_key, v_window_start, 1)
  on conflict (key, window_start) do update
    set count = private.rate_limits.count + 1
  returning count into v_count;

  -- Opportunistic cleanup of stale buckets (> 24h old).
  delete from private.rate_limits where window_start < now() - interval '24 hours';

  return query
  select
    (v_count <= p_max),
    v_count,
    v_window_start + make_interval(secs => p_window_sec);
end;
$$;

revoke all on function private.rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function private.rate_limit_hit(text, integer, integer) to service_role;

-- Service-role-only billing anonymization called right before auth.admin.deleteUser (ADR-04).
create or replace function private.anonymize_user_billing(
  p_user_id uuid,
  p_user_hash text,
  p_reason_code text default 'user_requested'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null or nullif(btrim(coalesce(p_user_hash, '')), '') is null then
    raise exception 'invalid_anonymize_params' using errcode = '23514';
  end if;

  update public.subscriptions
  set anonymized_user_hash = p_user_hash,
      updated_at = now()
  where user_id = p_user_id;

  update public.payments
  set anonymized_user_hash = p_user_hash,
      updated_at = now()
  where user_id = p_user_id;

  insert into private.account_deletions (user_hash, reason_code)
  values (p_user_hash, p_reason_code);
end;
$$;

revoke all on function private.anonymize_user_billing(uuid, text, text) from public, anon, authenticated;
grant execute on function private.anonymize_user_billing(uuid, text, text) to service_role;

-- Thin service_role-only PostgREST entry points delegating to private.* so the private schema
-- remains completely unexposed by PostgREST while server-only admin.rpc() works over HTTP.
create or replace function public.internal_rate_limit_hit(
  p_key text,
  p_window_sec integer,
  p_max integer
)
returns table (
  allowed boolean,
  current_count integer,
  reset_at timestamptz
)
language sql
security definer
set search_path = ''
as $$
  select * from private.rate_limit_hit(p_key, p_window_sec, p_max);
$$;

revoke all on function public.internal_rate_limit_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.internal_rate_limit_hit(text, integer, integer) to service_role;

create or replace function public.internal_refund_usage(
  p_user_id uuid,
  p_feature_key text,
  p_qty bigint default 1,
  p_period_start date default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.refund_usage(p_user_id, p_feature_key, p_qty, p_period_start);
$$;

revoke all on function public.internal_refund_usage(uuid, text, bigint, date) from public, anon, authenticated;
grant execute on function public.internal_refund_usage(uuid, text, bigint, date) to service_role;

create or replace function public.internal_anonymize_user_billing(
  p_user_id uuid,
  p_user_hash text,
  p_reason_code text default 'user_requested'
)
returns void
language sql
security definer
set search_path = ''
as $$
  select private.anonymize_user_billing(p_user_id, p_user_hash, p_reason_code);
$$;

revoke all on function public.internal_anonymize_user_billing(uuid, text, text) from public, anon, authenticated;
grant execute on function public.internal_anonymize_user_billing(uuid, text, text) to service_role;
