-- 0013_billing.sql
-- Phase 6: SaaS Monetization — seeded plan_prices hypotheses (INR/Razorpay),
-- subscription lifecycle enhancements (ADR-11), billing audit triggers,
-- atomic row-locked idempotent monotonic webhook processor, and reconciliation expiry.
-- Reference: docs/architecture/11-subscriptions-and-entitlements.md; ADR-04; ADR-08; ADR-11.

-- ---------------------------------------------------------------------------
-- 1. Seed initial INR plan_prices hypotheses (OQ-04: update provider_plan_id for live Razorpay)
-- ---------------------------------------------------------------------------
insert into public.plan_prices (
  plan_id, interval, currency, amount, tax_inclusive, provider, provider_plan_id, is_active
) values
  ('plus', 'month', 'INR', 199.0000, true, 'razorpay', 'plan_orbit_plus_monthly_inr', true),
  ('plus', 'year',  'INR', 1990.0000, true, 'razorpay', 'plan_orbit_plus_annual_inr',  true),
  ('pro',  'month', 'INR', 399.0000, true, 'razorpay', 'plan_orbit_pro_monthly_inr',  true),
  ('pro',  'year',  'INR', 3990.0000, true, 'razorpay', 'plan_orbit_pro_annual_inr',   true)
on conflict (provider_plan_id) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Subscription lifecycle columns (ADR-11)
-- ---------------------------------------------------------------------------
alter table public.subscriptions
  add column if not exists authenticated_at timestamptz null,
  add column if not exists pending_plan_change_price_id uuid null
    references public.plan_prices(id) on delete set null,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'subscriptions_metadata_obj'
  ) then
    alter table public.subscriptions
      add constraint subscriptions_metadata_obj check (jsonb_typeof(metadata) = 'object');
  end if;
end;
$$;

create index if not exists subscriptions_reconcile_idx
  on public.subscriptions (status, updated_at)
  where status in ('pending', 'active', 'past_due', 'cancelled');

-- ---------------------------------------------------------------------------
-- 3. Audit triggers on subscriptions & payments (non-sensitive billing timeline)
-- ---------------------------------------------------------------------------
create or replace function private.audit_billing_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    insert into public.audit_logs (user_id, actor, action, entity_table, entity_id, new_data)
    values (
      new.user_id,
      'billing',
      'subscription_created',
      'subscriptions',
      new.id,
      jsonb_build_object(
        'plan_id', new.plan_id,
        'status', new.status,
        'provider', new.provider
      )
    );
  elsif (old.status is distinct from new.status)
     or (old.plan_id is distinct from new.plan_id)
     or (old.cancel_at_period_end is distinct from new.cancel_at_period_end)
     or (old.authenticated_at is distinct from new.authenticated_at)
  then
    insert into public.audit_logs (user_id, actor, action, entity_table, entity_id, old_data, new_data)
    values (
      new.user_id,
      'billing',
      'subscription_updated',
      'subscriptions',
      new.id,
      jsonb_build_object(
        'plan_id', old.plan_id,
        'status', old.status,
        'cancel_at_period_end', old.cancel_at_period_end
      ),
      jsonb_build_object(
        'plan_id', new.plan_id,
        'status', new.status,
        'cancel_at_period_end', new.cancel_at_period_end,
        'authenticated_at', new.authenticated_at,
        'current_period_end', new.current_period_end
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists subscriptions_audit_changes on public.subscriptions;
create trigger subscriptions_audit_changes
  after insert or update on public.subscriptions
  for each row execute function private.audit_billing_subscription();

create or replace function private.audit_billing_payment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is null then
    return new;
  end if;

  if tg_op = 'INSERT' or (old.status is distinct from new.status) then
    insert into public.audit_logs (user_id, actor, action, entity_table, entity_id, new_data)
    values (
      new.user_id,
      'billing',
      case when tg_op = 'INSERT' then 'payment_recorded' else 'payment_status_updated' end,
      'payments',
      new.id,
      jsonb_build_object(
        'amount', new.amount::text,
        'currency', new.currency,
        'status', new.status,
        'provider', new.provider
      )
    );
  end if;

  return new;
end;
$$;

drop trigger if exists payments_audit_changes on public.payments;
create trigger payments_audit_changes
  after insert or update on public.payments
  for each row execute function private.audit_billing_payment();

-- ---------------------------------------------------------------------------
-- 4. Atomic Row-Locked Idempotent Monotonic Webhook Processor (ADR-11)
-- ---------------------------------------------------------------------------
create or replace function private.apply_billing_event(
  p_provider text,
  p_provider_event_id text,
  p_event_type text,
  p_event_occurred_at timestamptz,
  p_raw_payload jsonb,
  p_provider_subscription_id text default null,
  p_new_status public.subscription_status default null,
  p_period_start timestamptz default null,
  p_period_end timestamptz default null,
  p_cancel_at_period_end boolean default null,
  p_mark_authenticated boolean default false,
  p_provider_payment_id text default null,
  p_payment_amount numeric(19,4) default null,
  p_payment_currency char(3) default null,
  p_payment_status text default null,
  p_paid_at timestamptz default null,
  p_provider_invoice_id text default null,
  p_revoke_on_full_refund boolean default false
)
returns table (
  outcome text,
  subscription_id uuid,
  payment_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  v_processed_at timestamptz;
  v_sub public.subscriptions%rowtype;
  v_pay_id uuid := null;
  v_effective_status public.subscription_status;
begin
  -- 1. Idempotency check on billing_events (unique provider + provider_event_id)
  insert into public.billing_events (provider, provider_event_id, event_type, payload)
  values (p_provider, p_provider_event_id, p_event_type, coalesce(p_raw_payload, '{}'::jsonb))
  on conflict (provider, provider_event_id) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    select be.id, be.processed_at
    into v_event_id, v_processed_at
    from public.billing_events be
    where be.provider = p_provider
      and be.provider_event_id = p_provider_event_id
    for update;

    if v_processed_at is not null then
      return query select 'duplicate'::text, null::uuid, null::uuid;
      return;
    end if;
  end if;

  -- 2. Locate target subscription (either directly by provider_subscription_id or via payment_id on refund)
  if p_provider_subscription_id is not null then
    select *
    into v_sub
    from public.subscriptions s
    where s.provider_subscription_id = p_provider_subscription_id
    for update;
  elsif p_provider_payment_id is not null then
    select s.*
    into v_sub
    from public.payments p
    join public.subscriptions s on s.id = p.subscription_id
    where p.provider_payment_id = p_provider_payment_id
    for update of s;
  end if;

  if v_sub.id is null then
    -- Unknown subscription or informational event: store and mark processed cleanly.
    update public.billing_events
    set processed_at = now(),
        error = 'subscription_not_found_ignored'
    where id = v_event_id;

    return query select 'ignored'::text, null::uuid, null::uuid;
    return;
  end if;

  -- 3. Monotonic timestamp guard (prevents out-of-order stale events regressing state)
  if v_sub.last_provider_event_at is not null
     and p_event_occurred_at is not null
     and p_event_occurred_at < v_sub.last_provider_event_at
     and p_event_type <> 'refund.processed'
  then
    update public.billing_events
    set processed_at = now(),
        error = 'stale_event_ignored'
    where id = v_event_id;

    return query select 'stale_ignored'::text, v_sub.id, null::uuid;
    return;
  end if;

  -- 4. Apply payment upsert when payment details are present
  if p_provider_payment_id is not null
     and p_payment_status in ('captured', 'failed', 'refunded')
  then
    if p_payment_status = 'refunded' then
      update public.payments
      set status = 'refunded',
          updated_at = now()
      where provider_payment_id = p_provider_payment_id
      returning id into v_pay_id;
    elsif p_payment_amount is not null and p_payment_amount > 0 and p_payment_currency is not null then
      insert into public.payments (
        user_id,
        anonymized_user_hash,
        subscription_id,
        provider,
        provider_payment_id,
        amount,
        currency,
        status,
        paid_at,
        provider_invoice_id
      ) values (
        v_sub.user_id,
        v_sub.anonymized_user_hash,
        v_sub.id,
        p_provider,
        p_provider_payment_id,
        p_payment_amount,
        p_payment_currency,
        p_payment_status,
        coalesce(p_paid_at, now()),
        p_provider_invoice_id
      )
      on conflict (provider_payment_id) do update
        set status = case
              when public.payments.status = 'refunded' then 'refunded'
              else excluded.status
            end,
            paid_at = coalesce(public.payments.paid_at, excluded.paid_at),
            provider_invoice_id = coalesce(public.payments.provider_invoice_id, excluded.provider_invoice_id),
            updated_at = now()
      returning id into v_pay_id;
    end if;
  end if;

  -- 5. Compute next subscription status
  v_effective_status := coalesce(p_new_status, v_sub.status);
  if p_event_type = 'refund.processed' and p_revoke_on_full_refund then
    v_effective_status := 'expired';
  end if;

  update public.subscriptions
  set status = v_effective_status,
      authenticated_at = case
        when p_mark_authenticated and authenticated_at is null then coalesce(p_event_occurred_at, now())
        else authenticated_at
      end,
      current_period_start = coalesce(p_period_start, current_period_start),
      current_period_end = coalesce(p_period_end, current_period_end),
      cancel_at_period_end = coalesce(p_cancel_at_period_end, cancel_at_period_end),
      cancelled_at = case
        when v_effective_status = 'cancelled' and cancelled_at is null then coalesce(p_event_occurred_at, now())
        when v_effective_status = 'active' and coalesce(p_cancel_at_period_end, false) = false then null
        else cancelled_at
      end,
      last_provider_event_at = greatest(
        coalesce(last_provider_event_at, '-infinity'::timestamptz),
        coalesce(p_event_occurred_at, now())
      ),
      updated_at = now()
  where id = v_sub.id;

  update public.billing_events
  set processed_at = now(),
      error = null
  where id = v_event_id;

  return query select 'processed'::text, v_sub.id, v_pay_id;
end;
$$;

revoke all on function private.apply_billing_event(
  text, text, text, timestamptz, jsonb, text, public.subscription_status,
  timestamptz, timestamptz, boolean, boolean, text, numeric, char, text, timestamptz, text, boolean
) from public, anon, authenticated;
grant execute on function private.apply_billing_event(
  text, text, text, timestamptz, jsonb, text, public.subscription_status,
  timestamptz, timestamptz, boolean, boolean, text, numeric, char, text, timestamptz, text, boolean
) to service_role;

-- Thin service_role-only PostgREST entry point (consistent with 0003_saas_core.sql pattern).
create or replace function public.internal_apply_billing_event(
  p_provider text,
  p_provider_event_id text,
  p_event_type text,
  p_event_occurred_at timestamptz,
  p_raw_payload jsonb,
  p_provider_subscription_id text default null,
  p_new_status public.subscription_status default null,
  p_period_start timestamptz default null,
  p_period_end timestamptz default null,
  p_cancel_at_period_end boolean default null,
  p_mark_authenticated boolean default false,
  p_provider_payment_id text default null,
  p_payment_amount numeric(19,4) default null,
  p_payment_currency char(3) default null,
  p_payment_status text default null,
  p_paid_at timestamptz default null,
  p_provider_invoice_id text default null,
  p_revoke_on_full_refund boolean default false
)
returns table (
  outcome text,
  subscription_id uuid,
  payment_id uuid
)
language sql
security definer
set search_path = ''
as $$
  select * from private.apply_billing_event(
    p_provider, p_provider_event_id, p_event_type, p_event_occurred_at, p_raw_payload,
    p_provider_subscription_id, p_new_status, p_period_start, p_period_end,
    p_cancel_at_period_end, p_mark_authenticated, p_provider_payment_id, p_payment_amount,
    p_payment_currency, p_payment_status, p_paid_at, p_provider_invoice_id, p_revoke_on_full_refund
  );
$$;

revoke all on function public.internal_apply_billing_event(
  text, text, text, timestamptz, jsonb, text, public.subscription_status,
  timestamptz, timestamptz, boolean, boolean, text, numeric, char, text, timestamptz, text, boolean
) from public, anon, authenticated;
grant execute on function public.internal_apply_billing_event(
  text, text, text, timestamptz, jsonb, text, public.subscription_status,
  timestamptz, timestamptz, boolean, boolean, text, numeric, char, text, timestamptz, text, boolean
) to service_role;

-- ---------------------------------------------------------------------------
-- 5. Reconciliation cleanup: expire abandoned pending, post-grace past_due, and ended cancelled
-- ---------------------------------------------------------------------------
create or replace function private.expire_stale_subscriptions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer := 0;
  v_step integer := 0;
begin
  -- Abandoned pending checkouts (> 24 hours without authentication/activation)
  update public.subscriptions
  set status = 'expired',
      updated_at = now()
  where status = 'pending'
    and authenticated_at is null
    and created_at < now() - interval '24 hours';
  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  -- Cancelled subscriptions whose paid period has ended
  update public.subscriptions
  set status = 'expired',
      updated_at = now()
  where status = 'cancelled'
    and current_period_end is not null
    and current_period_end < now();
  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  -- Past-due subscriptions past their 7-day grace period
  update public.subscriptions
  set status = 'expired',
      updated_at = now()
  where status = 'past_due'
    and current_period_end is not null
    and current_period_end + interval '7 days' < now();
  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  -- Purge raw billing_events older than 400 days (§5.9 retention policy)
  delete from public.billing_events where received_at < now() - interval '400 days';

  return v_count;
end;
$$;

revoke all on function private.expire_stale_subscriptions() from public, anon, authenticated;
grant execute on function private.expire_stale_subscriptions() to service_role;

create or replace function public.internal_expire_stale_subscriptions()
returns integer
language sql
security definer
set search_path = ''
as $$
  select private.expire_stale_subscriptions();
$$;

revoke all on function public.internal_expire_stale_subscriptions() from public, anon, authenticated;
grant execute on function public.internal_expire_stale_subscriptions() to service_role;

do $$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'cron' and p.proname = 'schedule'
  ) then
    perform cron.schedule(
      'orbit-expire-stale-subscriptions',
      '*/15 * * * *',
      'select private.expire_stale_subscriptions();'
    );
  end if;
exception
  when others then
    null;
end;
$$;
