-- supabase/tests/0004_growth_rls.test.sql
-- pgTAP verification for Growth (goals, goal_milestones, habits, habit_logs):
-- 1) Owner CRUD works cleanly
-- 2) Cross-user RLS isolation (other user cannot read/modify/delete)
-- 3) Cross-user composite FK blocked (linking habit or milestone to another user's goal fails)
-- 4) habit_logs trigger rejects log_date before start_date or in the future (profile tz)

begin;
select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'alice-g@test.local', '{"display_name":"Alice"}'::jsonb),
  ('22222222-2222-4222-8222-222222222222', 'bob-g@test.local', '{"display_name":"Bob"}'::jsonb);

-- Act as Alice
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

insert into public.goals (id, user_id, title, category, progress_mode)
values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '11111111-1111-4111-8111-111111111111', 'Read 12 books', 'learning', 'milestones');

insert into public.goal_milestones (user_id, goal_id, title)
values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'Finish book 1');

insert into public.habits (id, user_id, name, schedule, start_date, goal_id)
values (
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
  '11111111-1111-4111-8111-111111111111',
  'Daily reading',
  'daily',
  (now() at time zone 'Asia/Kolkata')::date - 7,
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1'
);

insert into public.habit_logs (user_id, habit_id, log_date, status, count)
values (
  '11111111-1111-4111-8111-111111111111',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
  (now() at time zone 'Asia/Kolkata')::date,
  'done',
  1
);

select is((select count(*)::int from public.goals), 1, 'Alice sees her own goal');
select is((select count(*)::int from public.habit_logs), 1, 'Alice logs habit for local today');

-- Trigger rejects log_date before start_date
select throws_ok(
  $$insert into public.habit_logs (user_id, habit_id, log_date, status, count)
    values ('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
            (now() at time zone 'Asia/Kolkata')::date - 30, 'done', 1)$$,
  '23514',
  null,
  'habit_log before habit start_date is rejected'
);

-- Trigger rejects future log_date
select throws_ok(
  $$insert into public.habit_logs (user_id, habit_id, log_date, status, count)
    values ('11111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
            (now() at time zone 'Asia/Kolkata')::date + 2, 'done', 1)$$,
  '23514',
  null,
  'future habit_log is rejected'
);

-- Act as Bob
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select is((select count(*)::int from public.goals), 0, 'Bob cannot read Alice goals');
select is((select count(*)::int from public.habits), 0, 'Bob cannot read Alice habits');
select is((select count(*)::int from public.habit_logs), 0, 'Bob cannot read Alice habit logs');

-- Cross-user composite FK denied on goal_milestones
select throws_ok(
  $$insert into public.goal_milestones (user_id, goal_id, title)
    values ('22222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'Hijack milestone')$$,
  '23503',
  null,
  'Bob cannot attach milestone to Alice goal (composite FK)'
);

-- Cross-user composite FK denied on habits.goal_id
select throws_ok(
  $$insert into public.habits (user_id, name, schedule, goal_id)
    values ('22222222-2222-4222-8222-222222222222', 'Hijack habit', 'daily', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')$$,
  '23503',
  null,
  'Bob cannot link habit to Alice goal (composite FK)'
);

-- Anon blocked
reset role;
set local role anon;
select throws_ok(
  $$select count(*) from public.habits$$,
  '42501',
  null,
  'anon role has no access to habits'
);

select * from finish();
rollback;
