-- 0014_growth_expansion.sql
-- Phase 8: Growth & Expansion — user_feedback, user-documented fx_rates (resolving KI-06),
-- Pro automation_rules & idempotent automation_runs, private RFC 5545 calendar_feed_tokens
-- (hashed token storage), and international Stripe USD plan_prices seed rows.

-- ---------------------------------------------------------------------------
-- 1. User Feedback & Roadmap Loop (status column protected per ADR-13)
-- ---------------------------------------------------------------------------
create table public.user_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  category text not null
    constraint user_feedback_category_check
    check (category in ('bug', 'feature_idea', 'ux', 'performance', 'praise', 'other')),
  module text not null default 'general'
    constraint user_feedback_module_check
    check (module in (
      'general', 'dashboard', 'finance', 'planner', 'growth',
      'vault', 'career', 'journal', 'ai', 'billing', 'mobile'
    )),
  rating smallint null
    constraint user_feedback_rating_range check (rating is null or rating between 1 and 5),
  title text not null
    constraint user_feedback_title_len check (char_length(btrim(title)) between 3 and 140),
  details text not null default ''
    constraint user_feedback_details_len check (char_length(details) <= 4000),
  status text not null default 'received'
    constraint user_feedback_status_check
    check (status in ('received', 'planned', 'shipped', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index user_feedback_user_created_idx
  on public.user_feedback (user_id, created_at desc);

create trigger user_feedback_set_updated_at
  before update on public.user_feedback
  for each row execute function private.set_updated_at();

alter table public.user_feedback enable row level security;
alter table public.user_feedback force row level security;

revoke all on public.user_feedback from public, anon, authenticated;
grant select, delete on public.user_feedback to authenticated;
-- Authenticated users may only insert content columns; status stays server/admin managed.
grant insert (user_id, category, module, rating, title, details)
  on public.user_feedback to authenticated;

create policy "user_feedback_select_own"
  on public.user_feedback
  for select
  to authenticated
  using (user_id = auth.uid());

create policy "user_feedback_insert_own"
  on public.user_feedback
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "user_feedback_delete_own"
  on public.user_feedback
  for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 2. Documented User FX Rates (Master Spec §3: never mix currencies silently)
-- ---------------------------------------------------------------------------
create table public.fx_rates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  base_currency char(3) not null
    constraint fx_rates_base_iso check (base_currency ~ '^[A-Z]{3}$'),
  quote_currency char(3) not null
    constraint fx_rates_quote_iso check (quote_currency ~ '^[A-Z]{3}$'),
  rate numeric(19,6) not null
    constraint fx_rates_rate_pos check (rate > 0),
  effective_date date not null default current_date,
  source_note text not null default 'Manual user rate'
    constraint fx_rates_note_len check (char_length(source_note) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint fx_rates_distinct_currencies check (base_currency <> quote_currency),
  constraint fx_rates_user_pair_unique unique (user_id, base_currency, quote_currency)
);

create index fx_rates_user_idx on public.fx_rates (user_id, base_currency, quote_currency);

create trigger fx_rates_set_updated_at
  before update on public.fx_rates
  for each row execute function private.set_updated_at();

alter table public.fx_rates enable row level security;
alter table public.fx_rates force row level security;

revoke all on public.fx_rates from public, anon, authenticated;
grant select, insert, update, delete on public.fx_rates to authenticated;

create policy "fx_rates_select_own"
  on public.fx_rates
  for select
  to authenticated
  using (user_id = auth.uid());

create policy "fx_rates_insert_own"
  on public.fx_rates
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "fx_rates_update_own"
  on public.fx_rates
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "fx_rates_delete_own"
  on public.fx_rates
  for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 3. Automation Rules & Idempotent Run History (Pro Ecosystem)
-- ---------------------------------------------------------------------------
create table public.automation_rules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  name text not null
    constraint automation_rules_name_len check (char_length(btrim(name)) between 1 and 120),
  trigger_type text not null
    constraint automation_rules_trigger_check
    check (trigger_type in (
      'large_expense',
      'budget_threshold',
      'missed_habit_nudge',
      'certification_expiring',
      'upcoming_bill_task'
    )),
  config jsonb not null default '{}'::jsonb
    constraint automation_rules_config_obj check (jsonb_typeof(config) = 'object'),
  action_type text not null
    constraint automation_rules_action_check
    check (action_type in ('create_notification', 'create_task')),
  action_config jsonb not null default '{}'::jsonb
    constraint automation_rules_action_cfg_obj check (jsonb_typeof(action_config) = 'object'),
  is_enabled boolean not null default true,
  last_run_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint automation_rules_id_user_unique unique (id, user_id)
);

create index automation_rules_user_enabled_idx
  on public.automation_rules (user_id, is_enabled, created_at desc);

create trigger automation_rules_set_updated_at
  before update on public.automation_rules
  for each row execute function private.set_updated_at();

alter table public.automation_rules enable row level security;
alter table public.automation_rules force row level security;

revoke all on public.automation_rules from public, anon, authenticated;
grant select, insert, update, delete on public.automation_rules to authenticated;

create policy "automation_rules_select_own"
  on public.automation_rules
  for select
  to authenticated
  using (user_id = auth.uid());

create policy "automation_rules_insert_own"
  on public.automation_rules
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "automation_rules_update_own"
  on public.automation_rules
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "automation_rules_delete_own"
  on public.automation_rules
  for delete
  to authenticated
  using (user_id = auth.uid());

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  rule_id uuid not null,
  dedupe_key text not null
    constraint automation_runs_dedupe_len check (char_length(dedupe_key) between 1 and 180),
  status text not null
    constraint automation_runs_status_check check (status in ('triggered', 'skipped', 'failed')),
  summary text not null default ''
    constraint automation_runs_summary_len check (char_length(summary) <= 500),
  created_entity_type text null
    constraint automation_runs_entity_type_check
    check (created_entity_type is null or created_entity_type in ('notification', 'task')),
  created_entity_id uuid null,
  created_at timestamptz not null default now(),
  constraint automation_runs_rule_fk
    foreign key (rule_id, user_id)
    references public.automation_rules(id, user_id)
    on delete cascade,
  constraint automation_runs_dedupe_unique unique (user_id, rule_id, dedupe_key)
);

create index automation_runs_user_created_idx
  on public.automation_runs (user_id, created_at desc);

alter table public.automation_runs enable row level security;
alter table public.automation_runs force row level security;

revoke all on public.automation_runs from public, anon, authenticated;
grant select, insert, delete on public.automation_runs to authenticated;

create policy "automation_runs_select_own"
  on public.automation_runs
  for select
  to authenticated
  using (user_id = auth.uid());

create policy "automation_runs_insert_own"
  on public.automation_runs
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "automation_runs_delete_own"
  on public.automation_runs
  for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 4. Private Calendar Subscription Feed Tokens (SHA-256 hashed, never plaintext)
-- ---------------------------------------------------------------------------
create table public.calendar_feed_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references public.profiles(id) on delete cascade,
  token_hash text not null unique
    constraint calendar_feed_tokens_hash_hex check (token_hash ~ '^[0-9a-f]{64}$'),
  include_tasks boolean not null default true,
  include_interviews boolean not null default true,
  is_enabled boolean not null default true,
  last_accessed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger calendar_feed_tokens_set_updated_at
  before update on public.calendar_feed_tokens
  for each row execute function private.set_updated_at();

alter table public.calendar_feed_tokens enable row level security;
alter table public.calendar_feed_tokens force row level security;

revoke all on public.calendar_feed_tokens from public, anon, authenticated;
grant select, insert, update, delete on public.calendar_feed_tokens to authenticated;

create policy "calendar_feed_tokens_select_own"
  on public.calendar_feed_tokens
  for select
  to authenticated
  using (user_id = auth.uid());

create policy "calendar_feed_tokens_insert_own"
  on public.calendar_feed_tokens
  for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "calendar_feed_tokens_update_own"
  on public.calendar_feed_tokens
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "calendar_feed_tokens_delete_own"
  on public.calendar_feed_tokens
  for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 5. Safe Automation Notification RPC (preserves ADR-13 notifications INSERT revoke)
-- ---------------------------------------------------------------------------
create or replace function public.emit_automation_notification(
  p_rule_id uuid,
  p_title text,
  p_body text,
  p_link_path text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_notif_id uuid;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  if not exists (
    select 1
    from public.automation_rules
    where id = p_rule_id
      and user_id = v_uid
  ) then
    raise exception 'automation_rule_not_found' using errcode = 'P0002';
  end if;

  insert into public.notifications (user_id, kind, title, body, link_path)
  values (
    v_uid,
    'automation',
    left(btrim(coalesce(p_title, 'Automation alert')), 120),
    left(coalesce(p_body, ''), 500),
    case
      when p_link_path is not null
        and p_link_path like '/%'
        and p_link_path not like '//%'
        and char_length(p_link_path) <= 250
      then p_link_path
      else '/settings/automations'
    end
  )
  returning id into v_notif_id;

  return v_notif_id;
end;
$$;

revoke all on function public.emit_automation_notification(uuid, text, text, text) from public, anon;
grant execute on function public.emit_automation_notification(uuid, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. International Stripe USD Plan Price Hypotheses (Phase 8 International Expansion)
-- ---------------------------------------------------------------------------
insert into public.plan_prices (
  plan_id, interval, currency, amount, tax_inclusive, provider, provider_plan_id, is_active
) values
  ('plus', 'month', 'USD', 4.9900,  false, 'stripe', 'price_orbit_plus_monthly_usd', true),
  ('plus', 'year',  'USD', 49.0000, false, 'stripe', 'price_orbit_plus_annual_usd',  true),
  ('pro',  'month', 'USD', 9.9900,  false, 'stripe', 'price_orbit_pro_monthly_usd',  true),
  ('pro',  'year',  'USD', 99.0000, false, 'stripe', 'price_orbit_pro_annual_usd',   true)
on conflict (provider_plan_id) do nothing;
