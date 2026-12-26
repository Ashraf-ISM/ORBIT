-- supabase/tests/0005_planning_rls.test.sql
-- pgTAP verification for Planning (tasks, subtasks, calendar_events, reminders, notifications,
-- focus_sessions, planning_reviews, planning_review_tasks):
-- 1) Owner CRUD & invariants (completed_at sync, all-day vs timed event bounds)
-- 2) Cross-user RLS and composite FK denial (subtasks, planning_review_tasks)
-- 3) Direct PostgREST hardening (ADR-13): authenticated CANNOT insert notifications or edit title/body, CAN mark read_at

begin;
select plan(10);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'alice-p@test.local', '{"display_name":"Alice"}'::jsonb),
  ('22222222-2222-4222-8222-222222222222', 'bob-p@test.local', '{"display_name":"Bob"}'::jsonb);

-- Seed a system notification for Alice as superuser
insert into public.notifications (id, user_id, kind, title, body, link_path)
values (
  'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  '11111111-1111-4111-8111-111111111111',
  'task_reminder',
  'Submit report',
  'Due today',
  '/planner'
);

-- Act as Alice
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

insert into public.tasks (id, user_id, title, priority, status)
values ('dddddddd-dddd-4ddd-8ddd-ddddddddddd1', '11111111-1111-4111-8111-111111111111', 'Prepare sprint demo', 'high', 'todo');

insert into public.subtasks (user_id, task_id, title)
values ('11111111-1111-4111-8111-111111111111', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1', 'Record walkthrough');

insert into public.planning_reviews (id, user_id, period, period_start, notes)
values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', '11111111-1111-4111-8111-111111111111', 'day', current_date, 'Focus on demo');

insert into public.planning_review_tasks (user_id, review_id, task_id)
values ('11111111-1111-4111-8111-111111111111', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1');

select is((select count(*)::int from public.tasks), 1, 'Alice creates and reads own task');

-- Invariant: status = done requires completed_at
select throws_ok(
  $$update public.tasks set status = 'done', completed_at = null where id = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1'$$,
  '23514',
  null,
  'task status done without completed_at is rejected'
);

-- Notifications ADR-13 hardening: authenticated cannot INSERT notifications directly
select throws_ok(
  $$insert into public.notifications (user_id, kind, title)
    values ('11111111-1111-4111-8111-111111111111', 'spoof', 'Fake alert')$$,
  '42501',
  null,
  'authenticated cannot directly insert into notifications (ADR-13)'
);

-- Notifications ADR-13 hardening: authenticated cannot update title, only read_at
select throws_ok(
  $$update public.notifications set title = 'Tampered' where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'$$,
  '42501',
  null,
  'authenticated cannot directly update notifications.title (ADR-13)'
);

select lives_ok(
  $$update public.notifications set read_at = now() where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1'$$,
  'authenticated owner can mark own notification read_at'
);

-- Calendar event bounds check
select throws_ok(
  $$insert into public.calendar_events (user_id, title, all_day, start_at, end_at)
    values ('11111111-1111-4111-8111-111111111111', 'Bad interval', false, now(), now() - interval '1 hour')$$,
  '23514',
  null,
  'calendar event with end_at <= start_at rejected'
);

-- Act as Bob
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select is((select count(*)::int from public.tasks), 0, 'Bob cannot read Alice tasks');
select is((select count(*)::int from public.notifications), 0, 'Bob cannot read Alice notifications');

insert into public.planning_reviews (id, user_id, period, period_start)
values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', '22222222-2222-4222-8222-222222222222', 'day', current_date);

-- Cross-user composite FK denied on planning_review_tasks (F-26)
select throws_ok(
  $$insert into public.planning_review_tasks (user_id, review_id, task_id)
    values ('22222222-2222-4222-8222-222222222222', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1')$$,
  '23503',
  null,
  'Bob cannot link Alice task into Bob planning_review_tasks (composite FK)'
);

-- Cross-user composite FK denied on subtasks
select throws_ok(
  $$insert into public.subtasks (user_id, task_id, title)
    values ('22222222-2222-4222-8222-222222222222', 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1', 'Inject subtask')$$,
  '23503',
  null,
  'Bob cannot insert subtask under Alice task (composite FK)'
);

select * from finish();
rollback;
