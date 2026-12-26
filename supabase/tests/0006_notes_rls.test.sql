-- supabase/tests/0006_notes_rls.test.sql
-- pgTAP verification for Vault Notes (note_folders, notes, note_versions):
-- 1) Nested folder depth <= 5 and cycle rejection
-- 2) note_versions snapshot trigger works + >= 5 min cooldown prevents autosave bloat
-- 3) Direct PostgREST hardening (ADR-13): authenticated cannot INSERT/UPDATE/DELETE note_versions
-- 4) Cross-user RLS and composite FK isolation

begin;
select plan(9);

insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-4111-8111-111111111111', 'alice-n@test.local', '{"display_name":"Alice"}'::jsonb),
  ('22222222-2222-4222-8222-222222222222', 'bob-n@test.local', '{"display_name":"Bob"}'::jsonb);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

-- Build 5 levels of nested folders (max allowed)
insert into public.note_folders (id, user_id, parent_id, name) values
  ('f0000001-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', null, 'L1'),
  ('f0000002-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'f0000001-0000-4000-8000-000000000001', 'L2'),
  ('f0000003-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'f0000002-0000-4000-8000-000000000002', 'L3'),
  ('f0000004-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'f0000003-0000-4000-8000-000000000003', 'L4'),
  ('f0000005-0000-4000-8000-000000000005', '11111111-1111-4111-8111-111111111111', 'f0000004-0000-4000-8000-000000000004', 'L5');

select is((select count(*)::int from public.note_folders), 5, '5-level folder nesting succeeds');

-- 6th level rejected
select throws_ok(
  $$insert into public.note_folders (user_id, parent_id, name)
    values ('11111111-1111-4111-8111-111111111111', 'f0000005-0000-4000-8000-000000000005', 'L6')$$,
  '23514',
  null,
  '6th folder nesting level rejected'
);

-- Cycle rejected (L1 -> child of L2)
select throws_ok(
  $$update public.note_folders set parent_id = 'f0000002-0000-4000-8000-000000000002'
    where id = 'f0000001-0000-4000-8000-000000000001'$$,
  '23514',
  null,
  'folder cycle rejected'
);

-- Create note & update twice immediately -> first update snapshots rev 1, second skipped by 5-min cooldown
insert into public.notes (id, user_id, folder_id, title, content_md, revision)
values (
  '90000001-0000-4000-8000-000000000001',
  '11111111-1111-4111-8111-111111111111',
  'f0000001-0000-4000-8000-000000000001',
  'Architecture Notes',
  'Initial draft',
  1
);

update public.notes set content_md = 'Second draft', revision = 2 where id = '90000001-0000-4000-8000-000000000001';
update public.notes set content_md = 'Third draft', revision = 3 where id = '90000001-0000-4000-8000-000000000001';

select is(
  (select count(*)::int from public.note_versions where note_id = '90000001-0000-4000-8000-000000000001'),
  1,
  'note_versions snapshots initial edit and respects >= 5 min cooldown'
);

-- Direct PostgREST write to note_versions denied (ADR-13)
select throws_ok(
  $$insert into public.note_versions (user_id, note_id, revision, title, content_md)
    values ('11111111-1111-4111-8111-111111111111', '90000001-0000-4000-8000-000000000001', 99, 'Fake', 'Fake')$$,
  '42501',
  null,
  'authenticated cannot directly insert into note_versions (ADR-13)'
);

select throws_ok(
  $$delete from public.note_versions where note_id = '90000001-0000-4000-8000-000000000001'$$,
  '42501',
  null,
  'authenticated cannot delete note_versions directly (ADR-13)'
);

-- Act as Bob
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);

select is((select count(*)::int from public.notes), 0, 'Bob cannot read Alice notes');
select is((select count(*)::int from public.note_versions), 0, 'Bob cannot read Alice note_versions');

-- Cross-user folder FK denied
select throws_ok(
  $$insert into public.notes (user_id, folder_id, title)
    values ('22222222-2222-4222-8222-222222222222', 'f0000001-0000-4000-8000-000000000001', 'Hijack folder')$$,
  '23503',
  null,
  'Bob cannot place note inside Alice folder (composite FK)'
);

select * from finish();
rollback;
