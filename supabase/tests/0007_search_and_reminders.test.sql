-- supabase/tests/0007_search_and_reminders.test.sql
-- pgTAP verification for search_workspace v1 (RLS-scoped) and private.dispatch_reminders().

begin;
select plan(7);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'alice-s@test.local', '{"display_name":"Alice"}'::jsonb),
  ('22222222-2222-4222-8222-222222222222', 'bob-s@test.local', '{"display_name":"Bob"}'::jsonb);

-- Seed Alice records
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

insert into public.tasks (id, user_id, title, description)
values ('10000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Quantum study guide', 'Review chapter 3');

insert into public.goals (user_id, title, description)
values ('11111111-1111-4111-8111-111111111111', 'Quantum computing mastery', 'Complete online course');

insert into public.notes (user_id, title, content_md)
values ('11111111-1111-4111-8111-111111111111', 'Quantum lecture notes', 'Superposition and entanglement');

insert into public.reminders (user_id, task_id, remind_at)
values ('11111111-1111-4111-8111-111111111111', '10000001-0000-4000-8000-000000000001', now() - interval '2 minutes');

insert into public.habits (user_id, name, schedule, start_date, reminder_time)
values ('11111111-1111-4111-8111-111111111111', 'Morning meditation', 'daily', current_date - 2, '00:01:00');

select is(
  (select count(*)::int from public.search_workspace('quantum')),
  3,
  'Alice search_workspace finds matching task, goal, and note'
);

-- Authenticated cannot execute private.dispatch_reminders
select throws_ok(
  $$select private.dispatch_reminders(now())$$,
  '42501',
  null,
  'authenticated cannot execute private.dispatch_reminders'
);

-- Bob cannot see Alice records via search_workspace (SECURITY INVOKER)
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.search_workspace('quantum')),
  0,
  'Bob search_workspace returns 0 results for Alice query (RLS enforced)'
);

-- Run dispatcher as service_role (dispatches 1 task reminder + 1 habit reminder)
reset role;
set local role service_role;

select is(private.dispatch_reminders(now()), 2, 'dispatch_reminders sends due task and habit reminders');
select is(private.dispatch_reminders(now()), 0, 'dispatch_reminders is idempotent and dedupes daily habit reminder');

-- Verify Alice received 2 notifications
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select is((select count(*)::int from public.notifications), 2, 'Alice sees 2 dispatched notifications');
select is((select count(*)::int from public.reminders where status = 'sent'), 1, 'task reminder marked sent');

select * from finish();
rollback;
