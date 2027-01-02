-- 0016_manual_plan_grants_rls.test.sql
-- pgTAP tests for owner complimentary (manual) plan grants:
-- RLS enforcement, lifetime Pro grant, timed Plus grant immediate expiry,
-- reconciliation sweep, immediate revocation back to Free, and cross-user isolation.

begin;
select plan(9);

do $$
declare
  v_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa16';
  v_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb16';
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (v_a, 'grant_alice@orbit.test', '{"display_name":"Alice Grant","age_confirmed":true,"terms_version":"2026-01","privacy_version":"2026-01"}'),
    (v_b, 'grant_bob@orbit.test', '{"display_name":"Bob Grant","age_confirmed":true,"terms_version":"2026-01","privacy_version":"2026-01"}')
  on conflict (id) do nothing;
end;
$$;

-- 1. Authenticated user cannot self-grant a manual Pro subscription.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa16","role":"authenticated"}', true);

select throws_ok(
  $$insert into public.subscriptions (user_id, plan_id, status, provider, provider_subscription_id)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa16', 'pro', 'active', 'manual', 'manual_forged_1')$$,
  '42501',
  null,
  'authenticated user cannot directly insert a manual Pro subscription'
);
reset role;

-- 2. Service role grants Alice a lifetime Pro plan; Alice immediately resolves to Pro.
set local role service_role;
insert into public.subscriptions (
  id, user_id, plan_id, status, provider, provider_subscription_id, current_period_start, current_period_end, metadata
) values (
  '66666666-6666-4666-8666-666666666601',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa16',
  'pro',
  'active',
  'manual',
  'manual_test_alice_lifetime',
  now(),
  null,
  '{"grant_type":"complimentary","granted_by_email":"owner@orbit.test","reason":"Founding tester","duration":"lifetime"}'::jsonb
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa16","role":"authenticated"}', true);

select is(
  (select distinct plan_id from public.current_entitlements()),
  'pro',
  'lifetime complimentary manual Pro grant unlocks Pro entitlements immediately'
);

select is(
  (select count(*)::int from public.audit_logs where entity_table = 'subscriptions' and entity_id = '66666666-6666-4666-8666-666666666601'),
  1,
  'manual grant insertion is recorded in audit_logs'
);

-- 3. Bob cannot view Alice complimentary subscription.
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb16","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.subscriptions where id = '66666666-6666-4666-8666-666666666601'),
  0,
  'Bob cannot read Alice manual subscription'
);
reset role;

-- 4. Service role grants Bob a 30-day Plus plan; Bob resolves to Plus.
set local role service_role;
insert into public.subscriptions (
  id, user_id, plan_id, status, provider, provider_subscription_id, current_period_start, current_period_end, metadata
) values (
  '66666666-6666-4666-8666-666666666602',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb16',
  'plus',
  'active',
  'manual',
  'manual_test_bob_30d',
  now() - interval '1 day',
  now() + interval '29 days',
  '{"grant_type":"complimentary","duration":"30d"}'::jsonb
);
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb16","role":"authenticated"}', true);
select is(
  (select distinct plan_id from public.current_entitlements()),
  'plus',
  'future-dated manual Plus grant resolves to Plus'
);
reset role;

-- 5. Once Bob's manual grant passes current_period_end, current_entitlements() returns Free immediately even before cron.
set local role service_role;
update public.subscriptions
set current_period_end = now() - interval '5 minutes'
where id = '66666666-6666-4666-8666-666666666602';
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb16","role":"authenticated"}', true);
select is(
  (select distinct plan_id from public.current_entitlements()),
  'free',
  'expired time-limited manual grant falls back to free immediately'
);
reset role;

-- 6. Reconciliation sweeps Bob's expired manual grant to expired, while leaving Alice's lifetime grant active.
set local role service_role;
select ok(
  public.internal_expire_stale_subscriptions() >= 1,
  'internal_expire_stale_subscriptions expires past-end manual grants'
);

select is(
  (select status::text from public.subscriptions where id = '66666666-6666-4666-8666-666666666602')
  || ':' ||
  (select status::text from public.subscriptions where id = '66666666-6666-4666-8666-666666666601'),
  'expired:active',
  'expired manual grant becomes expired while lifetime manual grant stays active'
);

-- 7. Revoking Alice's lifetime manual grant immediately downgrades Alice to Free.
update public.subscriptions
set status = 'cancelled',
    cancel_at_period_end = false,
    cancelled_at = now(),
    current_period_end = now()
where id = '66666666-6666-4666-8666-666666666601';
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa16","role":"authenticated"}', true);
select is(
  (select distinct plan_id from public.current_entitlements()),
  'free',
  'revoked manual Pro grant immediately returns Alice to free'
);
reset role;

select * from finish();
rollback;

