-- 0013_billing_rls.test.sql
-- pgTAP tests for Phase 6 SaaS Monetization: public catalog, strict RLS on
-- subscriptions/payments/billing_events, idempotent & monotonic webhook application,
-- grace-period/cancellation entitlement resolution, and full refund revocation.

begin;
select plan(15);

do $$
declare
  v_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  v_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  v_plus_price uuid;
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (v_a, 'bill_alice@orbit.test', '{"display_name":"Alice Billing","age_confirmed":true,"terms_version":"2026-01","privacy_version":"2026-01"}'),
    (v_b, 'bill_bob@orbit.test', '{"display_name":"Bob Billing","age_confirmed":true,"terms_version":"2026-01","privacy_version":"2026-01"}')
  on conflict (id) do nothing;

  select id into v_plus_price
  from public.plan_prices
  where provider_plan_id = 'plan_orbit_plus_monthly_inr';

  insert into public.subscriptions (
    id, user_id, plan_id, status, provider, provider_subscription_id, price_id
  ) values (
    '99999999-9999-4999-8999-999999999991',
    v_a,
    'plus',
    'pending',
    'razorpay',
    'sub_rzp_test_alice_001',
    v_plus_price
  ) on conflict (id) do nothing;
end;
$$;

-- 1. Anon can read seeded public plan_prices (4 INR Razorpay plans).
set local role anon;
select is(
  (select count(*)::int from public.plan_prices where is_active = true and provider = 'razorpay'),
  4,
  'anon can read all 4 active seeded INR plan prices'
);

-- 2. Anon cannot read billing_events.
select throws_ok(
  $$select * from public.billing_events$$,
  '42501',
  null,
  'anon has zero access to billing_events'
);
reset role;

-- 3. Authenticated Alice cannot directly INSERT or UPDATE subscriptions, nor invoke internal_apply_billing_event.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1","role":"authenticated"}', true);

select throws_ok(
  $$update public.subscriptions set status = 'active' where id = '99999999-9999-4999-8999-999999999991'$$,
  '42501',
  null,
  'authenticated user cannot directly UPDATE own subscription'
);

select throws_ok(
  $$select * from public.internal_apply_billing_event('razorpay', 'evt_forged', 'subscription.activated', now(), '{}'::jsonb, 'sub_rzp_test_alice_001', 'active')$$,
  '42501',
  null,
  'authenticated cannot invoke service_role internal_apply_billing_event'
);

-- 4. Before webhook activation, pending subscription still resolves to free plan.
select is(
  (select distinct plan_id from public.current_entitlements()),
  'free',
  'pending subscription resolves to free until verified webhook activates it'
);
reset role;

-- 5. Service role applies subscription.authenticated (stamps authenticated_at, stays pending/free).
set local role service_role;
select is(
  (select outcome from public.internal_apply_billing_event(
    'razorpay',
    'evt_auth_001',
    'subscription.authenticated',
    now() - interval '10 minutes',
    '{"event":"subscription.authenticated"}'::jsonb,
    'sub_rzp_test_alice_001',
    'pending',
    null,
    null,
    false,
    true
  )),
  'processed',
  'service_role processes subscription.authenticated webhook'
);

-- 6. Service role applies subscription.charged (activates Plus + records captured INR 199 payment).
select is(
  (select outcome from public.internal_apply_billing_event(
    'razorpay',
    'evt_charge_001',
    'subscription.charged',
    now() - interval '5 minutes',
    '{"event":"subscription.charged"}'::jsonb,
    'sub_rzp_test_alice_001',
    'active',
    now() - interval '5 minutes',
    now() + interval '30 days',
    false,
    false,
    'pay_rzp_test_001',
    199.0000,
    'INR',
    'captured',
    now() - interval '5 minutes',
    'inv_rzp_test_001',
    false
  )),
  'processed',
  'service_role processes subscription.charged webhook'
);

-- 7. Duplicate webhook event ID is idempotently ignored.
select is(
  (select outcome from public.internal_apply_billing_event(
    'razorpay',
    'evt_charge_001',
    'subscription.charged',
    now() - interval '5 minutes',
    '{"event":"subscription.charged"}'::jsonb,
    'sub_rzp_test_alice_001',
    'active'
  )),
  'duplicate',
  'duplicate provider_event_id returns duplicate idempotently'
);

-- 8. Out-of-order stale event (older timestamp) is ignored monotonically.
select is(
  (select outcome from public.internal_apply_billing_event(
    'razorpay',
    'evt_stale_halted_001',
    'subscription.halted',
    now() - interval '20 minutes',
    '{"event":"subscription.halted"}'::jsonb,
    'sub_rzp_test_alice_001',
    'past_due'
  )),
  'stale_ignored',
  'out-of-order older webhook event is monotonically ignored'
);
reset role;

-- 9. Alice now resolves to Plus plan and sees her captured payment.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1","role":"authenticated"}', true);

select is(
  (select distinct plan_id from public.current_entitlements()),
  'plus',
  'Alice entitlements upgrade to plus after verified webhook'
);

select is(
  (select count(*)::int from public.payments where status = 'captured'),
  1,
  'Alice sees her 1 captured payment'
);

-- 10. Bob sees zero of Alice subscriptions or payments.
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.subscriptions) + (select count(*)::int from public.payments),
  0,
  'Bob cannot view Alice subscriptions or payments'
);
reset role;

-- 13-15. Cancellation preserves Plus access until current_period_end; full refund revokes to free.
set local role service_role;
do $$
begin
  perform public.internal_apply_billing_event(
    'razorpay',
    'evt_cancel_001',
    'subscription.cancelled',
    now() - interval '2 minutes',
    '{"event":"subscription.cancelled"}'::jsonb,
    'sub_rzp_test_alice_001',
    'cancelled',
    null,
    null,
    true
  );
end;
$$;
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1","role":"authenticated"}', true);
select is(
  (select distinct plan_id from public.current_entitlements()),
  'plus',
  'cancelled subscription retains plus access until current_period_end'
);
reset role;

set local role service_role;
select is(
  (select outcome from public.internal_apply_billing_event(
    'razorpay',
    'evt_refund_001',
    'refund.processed',
    now(),
    '{"event":"refund.processed"}'::jsonb,
    null,
    null,
    null,
    null,
    null,
    false,
    'pay_rzp_test_001',
    null,
    null,
    'refunded',
    null,
    null,
    true
  )),
  'processed',
  'full refund webhook marks payment refunded and expires subscription'
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1","role":"authenticated"}', true);
select is(
  (select distinct plan_id from public.current_entitlements()),
  'free',
  'full refund revokes entitlement back to free immediately (ADR-11)'
);

reset role;
select * from finish();
rollback;
