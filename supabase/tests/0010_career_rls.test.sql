-- supabase/tests/0010_career_rls.test.sql
-- pgTAP verification for Phase 4 Career & Skills:
-- 1) skill_logs trigger keeps skills.last_practiced_on in sync on insert and delete
-- 2) HTTPS-only check on project portfolio_url / certification credential_url / interview job_url
-- 3) certifications.expires_on >= issued_on constraint
-- 4) Deferred FKs: tasks.project_id, goal_milestones.skill_id, reminders.certification_id (ADR-02)
-- 5) Cross-user RLS and composite FK isolation

begin;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('41111111-1111-4111-8111-111111111111', 'alice-car@test.local', '{"display_name":"Alice"}'::jsonb),
  ('42222222-2222-4222-8222-222222222222', 'bob-car@test.local', '{"display_name":"Bob"}'::jsonb);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"41111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

-- Create skill + practice logs
insert into public.skills (id, user_id, name, category, current_level, target_level) values
  ('s1000001-0000-4000-8000-000000000001', '41111111-1111-4111-8111-111111111111', 'TypeScript', 'technical', 3, 5);

insert into public.skill_logs (id, user_id, skill_id, practiced_on, minutes, note) values
  ('sl000001-0000-4000-8000-000000000001', '41111111-1111-4111-8111-111111111111', 's1000001-0000-4000-8000-000000000001', '2026-03-01', 45, 'Generics'),
  ('sl000002-0000-4000-8000-000000000002', '41111111-1111-4111-8111-111111111111', 's1000001-0000-4000-8000-000000000001', '2026-03-10', 60, 'Type narrowing');

-- 1. last_practiced_on synced to max date
select is(
  (select last_practiced_on from public.skills where id = 's1000001-0000-4000-8000-000000000001'),
  '2026-03-10'::date,
  'skill_logs insert updates skills.last_practiced_on'
);

-- 2. deleting newest log rolls back last_practiced_on
delete from public.skill_logs where id = 'sl000002-0000-4000-8000-000000000002';
select is(
  (select last_practiced_on from public.skills where id = 's1000001-0000-4000-8000-000000000001'),
  '2026-03-01'::date,
  'skill_logs delete recalculates skills.last_practiced_on'
);

-- 3. Non-HTTPS portfolio URL rejected
select throws_ok(
  $$insert into public.projects (user_id, name, portfolio_url)
    values ('41111111-1111-4111-8111-111111111111', 'Bad URL', 'javascript:alert(1)')$$,
  '23514',
  null,
  'Project portfolio_url enforces https:// scheme'
);

-- 4. Valid project + deferred FK tasks.project_id
insert into public.projects (id, user_id, name, is_portfolio, portfolio_url) values
  ('p1000001-0000-4000-8000-000000000001', '41111111-1111-4111-8111-111111111111', 'ORBIT', true, 'https://orbit.example.com');

select lives_ok(
  $$insert into public.tasks (user_id, title, project_id)
    values ('41111111-1111-4111-8111-111111111111', 'Ship Career module', 'p1000001-0000-4000-8000-000000000001')$$,
  'Deferred FK allows linking own task to own project'
);

-- 5. Deferred FK goal_milestones.skill_id works for own skill
insert into public.goals (id, user_id, title, category) values
  ('g1000001-0000-4000-8000-000000000001', '41111111-1111-4111-8111-111111111111', 'Master TS', 'learning');
select lives_ok(
  $$insert into public.goal_milestones (user_id, goal_id, title, skill_id)
    values ('41111111-1111-4111-8111-111111111111', 'g1000001-0000-4000-8000-000000000001', 'Finish handbook', 's1000001-0000-4000-8000-000000000001')$$,
  'Deferred FK allows linking goal milestone to own skill'
);

-- 6. Certification expires_on < issued_on rejected
select throws_ok(
  $$insert into public.certifications (user_id, name, issuer, issued_on, expires_on)
    values ('41111111-1111-4111-8111-111111111111', 'AWS SAA', 'AWS', '2026-06-01', '2026-01-01')$$,
  '23514',
  null,
  'Certification rejects expires_on earlier than issued_on'
);

-- 7. Deferred FK reminders.certification_id works for own certification
insert into public.certifications (id, user_id, name, issuer, issued_on, expires_on) values
  ('c1000001-0000-4000-8000-000000000001', '41111111-1111-4111-8111-111111111111', 'AWS SAA', 'AWS', '2025-01-01', '2028-01-01');
select lives_ok(
  $$insert into public.reminders (user_id, certification_id, remind_at)
    values ('41111111-1111-4111-8111-111111111111', 'c1000001-0000-4000-8000-000000000001', '2027-12-02T09:00:00Z')$$,
  'Deferred FK allows certification expiry reminder'
);

-- 8. Valid interview record
select lives_ok(
  $$insert into public.interview_records (user_id, company, role_title, stage, next_step_at)
    values ('41111111-1111-4111-8111-111111111111', 'Acme', 'SWE II', 'interviewing', '2026-04-01T10:00:00Z')$$,
  'Owner can create interview record'
);

-- Switch to Bob for cross-user isolation tests
select set_config('request.jwt.claims', '{"sub":"42222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

-- 9. Bob sees zero of Alice's skills/projects/certs/interviews
select is((select count(*)::int from public.skills), 0, 'Bob cannot read Alice skills');
select is((select count(*)::int from public.projects), 0, 'Bob cannot read Alice projects');

-- 10. Composite FK prevents Bob from linking his task to Alice's project
select throws_ok(
  $$insert into public.tasks (user_id, title, project_id)
    values ('42222222-2222-4222-8222-222222222222', 'Hijack', 'p1000001-0000-4000-8000-000000000001')$$,
  '23503',
  null,
  'Composite FK prevents Bob linking task to Alice project'
);

-- 11. Composite FK prevents Bob creating reminder for Alice's certification
select throws_ok(
  $$insert into public.reminders (user_id, certification_id, remind_at)
    values ('42222222-2222-4222-8222-222222222222', 'c1000001-0000-4000-8000-000000000001', '2027-12-02T09:00:00Z')$$,
  '23503',
  null,
  'Composite FK prevents Bob creating reminder on Alice certification'
);

select * from finish();
rollback;
