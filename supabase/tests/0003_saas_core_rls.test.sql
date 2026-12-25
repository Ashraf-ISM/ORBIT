-- supabase/tests/0003_saas_core_rls.test.sql
-- pgTAP verification for SaaS core, ADR-04 non-cascading payment anonymization,
-- and ADR-13 direct PostgREST privilege & quota hardening.

begin;
select plan(17);

insert into auth.users (id, email, raw_user_meta_data) values
  ('33333333-3333-4333-8333-333333333333', 'carol@test.local',
   '{"display_name":"Carol","age_confirmed":true,"terms_version":"2026-12-v1","privacy_version":"2026-12-v1"}'::jsonb),
  ('44444444-4444-4444-8444-444444444444', 'dave@test.local',
   '{"display_name":"Dave","age_confirmed":true,"terms_version":"2026-12-v1","privacy_version":"2026-12-v1"}'::jsonb);

-- Seed a subscription & payment for Carol (as service_role / postgres)
insert into public.subscriptions (id, user_id, plan_id, status, provider, provider_subscription_id)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '33333333-3333-4333-8333-333333333333', 'free', 'active', 'manual', 'sub_test_1');

insert into public.payments (user_id, subscription_id, provider, provider_payment_id, amount, currency, status, paid_at)
values ('33333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'razorpay', 'pay_test_1', 199.0000, 'INR', 'captured', now());

-- 1. Public catalog readable by anon
set local role anon;
select is((select count(*)::int from public.plans), 3, 'anon can read active plans');
select throws_ok($$select * from public.billing_events$$, '42501', null, 'anon denied billing_events');
reset role;

-- 2. Direct PostgREST privilege hardening (ADR-13) as authenticated Carol
set local role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is((select count(*)::int from public.payments), 1, 'Carol sees her own payment');
select throws_ok(
  $$insert into public.subscriptions (user_id, plan_id, status, provider) values ('33333333-3333-4333-8333-333333333333', 'pro', 'active', 'manual')$$,
  '42501', null, 'authenticated cannot insert subscriptions'
);
select throws_ok(
  $$insert into public.usage_records (user_id, feature_key, period_start, quantity) values ('33333333-3333-4333-8333-333333333333', 'ai.messages', current_date, 0)$$,
  '42501', null, 'authenticated cannot write usage_records directly'
);
select throws_ok(
  $$select * from public.billing_events$$,
  '42501', null, 'authenticated cannot read billing_events'
);
select throws_ok(
  $$select * from public.internal_rate_limit_hit('ai:44444444-4444-4444-8444-444444444444', 60, 10)$$,
  '42501', null, 'authenticated cannot execute internal_rate_limit_hit (DoS prevention)'
);
select throws_ok(
  $$select public.internal_refund_usage('33333333-3333-4333-8333-333333333333', 'ai.messages', 1)$$,
  '42501', null, 'authenticated cannot execute internal_refund_usage'
);

-- 3. consume_usage() hardening (ADR-13): first-insert overflow, zero/negative qty, valid consume, subsequent overflow
select throws_ok(
  $$select public.consume_usage('ai.messages', 0)$$,
  '23514', null, 'consume_usage rejects qty = 0'
);
select throws_ok(
  $$select public.consume_usage('ai.messages', -5)$$,
  '23514', null, 'consume_usage rejects negative qty'
);
select throws_ok(
  $$select public.consume_usage('ai.messages', 31)$$,
  'P0001', 'quota_exceeded', 'consume_usage blocks FIRST insert exceeding Free limit (30)'
);
select is(
  public.consume_usage('ai.messages', 30),
  0::bigint,
  'consume_usage allows consuming up to exact Free limit (30)'
);
select throws_ok(
  $$select public.consume_usage('ai.messages', 1)$$,
  'P0001', 'quota_exceeded', 'consume_usage rejects 31st message after reaching limit'
);

-- 4. Privacy audit trigger writes to audit_logs
update public.user_settings set analytics_consent = true where user_id = '33333333-3333-4333-8333-333333333333';
select is(
  (select count(*)::int from public.audit_logs where action = 'privacy_settings_updated'),
  1,
  'privacy setting update creates an audit_logs entry visible to owner'
);

-- 5. Dave cannot see Carol payments or audit logs
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
select is((select count(*)::int from public.payments), 0, 'Dave cannot see Carol payments');
reset role;

-- 6. ADR-04: Account deletion anonymizes payment instead of cascading delete
select public.internal_anonymize_user_billing('33333333-3333-4333-8333-333333333333', 'hmac_carol_test_hash', 'user_requested');
delete from auth.users where id = '33333333-3333-4333-8333-333333333333';

select ok(
  exists (
    select 1 from public.payments
    where provider_payment_id = 'pay_test_1'
      and user_id is null
      and anonymized_user_hash = 'hmac_carol_test_hash'
  ),
  'ADR-04: payment row survives auth.users delete with user_id = NULL and anonymized_user_hash set'
);

-- Anonymized payment row is NEVER visible to any authenticated user
set local role authenticated;
select set_config('request.jwt.claim.sub', '44444444-4444-4444-8444-444444444444', true);
select is((select count(*)::int from public.payments), 0, 'anonymized payments remain invisible to authenticated users');
reset role;

select * from finish();
rollback;
