-- supabase/tests/0002_identity_rls.test.sql
-- pgTAP verification for profiles & user_settings:
-- 1) OAuth signup (no consent metadata) succeeds with nullable consents (ADR-05)
-- 2) Email signup with consent metadata populates consent timestamps
-- 3) RLS across anon, owner, and other authenticated user
-- 4) Privileged consent columns cannot be updated directly via PostgREST (ADR-13), only via accept_terms()
-- 5) Invalid IANA timezone rejected

begin;
select plan(14);

-- Create two test users directly in auth.users to fire private.handle_new_user().
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'alice@test.local',
   '{"display_name":"Alice","age_confirmed":true,"terms_version":"2026-12-v1","privacy_version":"2026-12-v1"}'::jsonb),
  ('22222222-2222-4222-8222-222222222222', 'bob-oauth@test.local',
   '{"full_name":"Bob OAuth"}'::jsonb);

-- 1. Bootstrap verification (ADR-05)
select is(
  (select display_name from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'Alice',
  'email signup creates profile'
);
select ok(
  (select terms_accepted_at is not null and privacy_accepted_at is not null and age_confirmed_at is not null
   from public.profiles where id = '11111111-1111-4111-8111-111111111111'),
  'email signup populates consent timestamps'
);
select ok(
  (select terms_accepted_at is null and privacy_accepted_at is null and age_confirmed_at is null
   from public.profiles where id = '22222222-2222-4222-8222-222222222222'),
  'OAuth signup succeeds with NULL consent timestamps (ADR-05)'
);
select is(
  (select count(*)::int from public.user_settings where user_id in ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')),
  2,
  'user_settings created for both users'
);

-- 2. Anonymous actor denied
set local role anon;
select throws_ok(
  $$select * from public.profiles$$,
  '42501',
  null,
  'anon cannot select public.profiles'
);
select throws_ok(
  $$select * from public.user_settings$$,
  '42501',
  null,
  'anon cannot select public.user_settings'
);
reset role;

-- 3. Authenticated Owner (Alice) sees ONLY own row & cannot mutate Bob
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

select is((select count(*)::int from public.profiles), 1, 'Alice sees only her own profile');
select is((select count(*)::int from public.user_settings), 1, 'Alice sees only her own settings');

-- Alice can update her non-privileged profile fields
select lives_ok(
  $$update public.profiles set display_name = 'Alice Updated', timezone = 'UTC' where id = '11111111-1111-4111-8111-111111111111'$$,
  'Alice can update allowed profile columns'
);

-- Invalid timezone rejected
select throws_ok(
  $$update public.profiles set timezone = 'Mars/Olympus_Mons' where id = '11111111-1111-4111-8111-111111111111'$$,
  '23514',
  null,
  'invalid IANA timezone rejected'
);

-- Privileged consent column direct update denied (ADR-13)
select throws_ok(
  $$update public.profiles set terms_version = 'forged' where id = '11111111-1111-4111-8111-111111111111'$$,
  '42501',
  null,
  'direct UPDATE on profiles.terms_version denied to authenticated'
);

-- Direct DELETE on profiles denied
select throws_ok(
  $$delete from public.profiles where id = '11111111-1111-4111-8111-111111111111'$$,
  '42501',
  null,
  'direct DELETE on profiles denied to authenticated'
);

-- 4. OAuth user Bob records consents cleanly via accept_terms()
select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', true);
select lives_ok(
  $$select public.accept_terms(true, '2026-12-v1', '2026-12-v1')$$,
  'Bob accepts separate terms and privacy via accept_terms()'
);
select ok(
  (select terms_version = '2026-12-v1' and privacy_version = '2026-12-v1' and age_confirmed_at is not null
   from public.profiles where id = '22222222-2222-4222-8222-222222222222'),
  'accept_terms() updated Bob consent fields'
);

reset role;
select * from finish();
rollback;
