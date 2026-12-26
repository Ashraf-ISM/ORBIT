-- 0014_growth_expansion_rls.test.sql
-- pgTAP RLS, privilege, composite FK, idempotency, and Stripe catalog tests
-- for Phase 8 (user_feedback, fx_rates, automation_rules, automation_runs, calendar_feed_tokens).

begin;
select plan(17);

do $$
declare
  v_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa81';
  v_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb82';
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (v_a, 'p8_alice@orbit.test', '{"display_name":"Alice P8","age_confirmed":true,"terms_version":"2026-01","privacy_version":"2026-01"}'),
    (v_b, 'p8_bob@orbit.test', '{"display_name":"Bob P8","age_confirmed":true,"terms_version":"2026-01","privacy_version":"2026-01"}')
  on conflict (id) do nothing;
end;
$$;

-- 1. Anon can read all 4 seeded international Stripe USD plan prices.
set local role anon;
select is(
  (select count(*)::int from public.plan_prices where is_active = true and provider = 'stripe' and currency = 'USD'),
  4,
  'anon can read all 4 seeded international Stripe USD plan prices'
);

-- 2. Anon cannot access user_feedback or fx_rates.
select throws_ok(
  $$select * from public.user_feedback$$,
  '42501',
  null,
  'anon has zero access to user_feedback'
);

select throws_ok(
  $$select * from public.automation_rules$$,
  '42501',
  null,
  'anon has zero access to automation_rules'
);
reset role;

-- 3. Authenticated Alice creates feedback, fx_rate, automation_rule, automation_run, calendar_feed_token.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa81","role":"authenticated"}', true);

select lives_ok(
  $$insert into public.user_feedback (id, category, module, rating, title, details)
    values ('11111111-1111-4111-8111-111111111181', 'feature_idea', 'finance', 5, 'Add USD to INR FX view', 'Helpful for freelancers.')$$,
  'Alice can submit own feedback'
);

-- 4. ADR-13: Alice cannot spoof status on user_feedback INSERT or UPDATE status.
select throws_ok(
  $$insert into public.user_feedback (category, title, status) values ('bug', 'Spoofed status', 'shipped')$$,
  '42501',
  null,
  'authenticated user cannot specify status on user_feedback INSERT'
);

select throws_ok(
  $$update public.user_feedback set status = 'shipped' where id = '11111111-1111-4111-8111-111111111181'$$,
  '42501',
  null,
  'authenticated user cannot directly UPDATE user_feedback status'
);

-- 5. Alice creates a documented FX rate; self-pair (USD->USD) is rejected.
select lives_ok(
  $$insert into public.fx_rates (base_currency, quote_currency, rate, source_note)
    values ('USD', 'INR', 84.500000, 'RBI reference rate')$$,
  'Alice can save a valid documented FX rate'
);

select throws_ok(
  $$insert into public.fx_rates (base_currency, quote_currency, rate)
    values ('INR', 'INR', 1.000000)$$,
  '23514',
  null,
  'fx_rates rejects identical base and quote currency'
);

-- 6. Alice creates an automation rule & idempotent run; duplicate dedupe_key is rejected.
select lives_ok(
  $$insert into public.automation_rules (id, name, trigger_type, config, action_type)
    values ('22222222-2222-4222-8222-222222222281', 'Large spend alert', 'large_expense', '{"threshold":"5000","currency":"INR"}'::jsonb, 'create_notification')$$,
  'Alice can create own automation rule'
);

select lives_ok(
  $$insert into public.automation_runs (rule_id, dedupe_key, status, summary)
    values ('22222222-2222-4222-8222-222222222281', 'tx:abc123', 'triggered', 'Flagged spend')$$,
  'Alice can insert automation run for own rule'
);

select throws_ok(
  $$insert into public.automation_runs (rule_id, dedupe_key, status, summary)
    values ('22222222-2222-4222-8222-222222222281', 'tx:abc123', 'triggered', 'Duplicate')$$,
  '23505',
  null,
  'automation_runs enforces unique (user_id, rule_id, dedupe_key) idempotency'
);

-- 7. Alice creates hashed calendar feed token and emits an automation notification on own rule.
select lives_ok(
  $$insert into public.calendar_feed_tokens (token_hash)
    values ('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef')$$,
  'Alice can save a SHA-256 calendar feed token hash'
);

select lives_ok(
  $$select public.emit_automation_notification('22222222-2222-4222-8222-222222222281', 'Rule fired', 'Detail', '/finance')$$,
  'Alice can emit automation notification for her own rule'
);

-- 8. Switch to Bob: cannot see Alice's data or attach runs to Alice's automation rule.
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb82","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.user_feedback)
  + (select count(*)::int from public.fx_rates)
  + (select count(*)::int from public.automation_rules)
  + (select count(*)::int from public.calendar_feed_tokens),
  0,
  'Bob sees zero rows across all Alice Phase 8 tables'
);

select throws_ok(
  $$insert into public.automation_runs (rule_id, dedupe_key, status, summary)
    values ('22222222-2222-4222-8222-222222222281', 'cross-user-attack', 'triggered', 'Hijack')$$,
  '23503',
  null,
  'Composite FK prevents Bob from attaching automation_runs to Alice rule'
);

select throws_ok(
  $$insert into public.fx_rates (user_id, base_currency, quote_currency, rate)
    values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa81', 'EUR', 'INR', 91.250000)$$,
  '42501',
  null,
  'RLS prevents Bob from inserting fx_rates owned by Alice'
);

select throws_ok(
  $$select public.emit_automation_notification('22222222-2222-4222-8222-222222222281', 'Hijack', 'Nope', '/finance')$$,
  'P0002',
  null,
  'emit_automation_notification rejects Bob invoking Alice rule'
);

reset role;
select * from finish();
rollback;
