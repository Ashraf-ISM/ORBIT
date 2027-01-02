-- 0016_manual_plan_grants.sql
-- Complimentary / manual plan grants (provider = 'manual') support:
-- 1. Updates public.current_entitlements() so time-limited manual grants expire immediately
--    at current_period_end (lifetime grants with current_period_end IS NULL stay active).
-- 2. Updates private.expire_stale_subscriptions() so reconciliation sweeps expired manual
--    grants into status = 'expired' alongside Razorpay/Stripe subscriptions.
-- Note: Zero schema breaking changes; existing active lifetime manual grants work identically.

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

  select s.plan_id, s.status, s.provider, s.current_period_end, s.cancel_at_period_end
  into v_sub
  from public.subscriptions s
  where s.user_id = v_uid
  order by s.created_at desc
  limit 1;

  if found then
    if v_sub.status in ('active', 'trialing') then
      if v_sub.provider = 'manual'
        and v_sub.current_period_end is not null
        and now() > v_sub.current_period_end then
        v_plan := 'free';
        v_status := 'active';
      else
        v_plan := v_sub.plan_id;
        v_status := v_sub.status;
      end if;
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

  -- Time-limited complimentary (manual) grants past their end timestamp
  update public.subscriptions
  set status = 'expired',
      updated_at = now()
  where provider = 'manual'
    and status in ('active', 'trialing')
    and current_period_end is not null
    and current_period_end < now();
  get diagnostics v_step = row_count;
  v_count := v_count + v_step;

  -- Purge raw billing_events older than 400 days (§5.9 retention policy)
  delete from public.billing_events where received_at < now() - interval '400 days';

  return v_count;
end;
$$;

revoke all on function private.expire_stale_subscriptions() from public, anon, authenticated;
grant execute on function private.expire_stale_subscriptions() to service_role;

