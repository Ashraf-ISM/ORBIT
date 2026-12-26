-- supabase/tests/0011_journal_rls.test.sql
-- pgTAP verification for Phase 4 Private Journal:
-- 1) Multiple entries per day allowed
-- 2) Strict RLS isolation between users
-- 3) search_workspace() strictly excludes journal entries when include_journal_in_search = false (default)
-- 4) search_workspace() returns journal entries only after user explicitly enables include_journal_in_search = true

begin;
select plan(8);

insert into auth.users (id, email, raw_user_meta_data) values
  ('51111111-1111-4111-8111-111111111111', 'alice-jrn@test.local', '{"display_name":"Alice"}'::jsonb),
  ('52222222-2222-4222-8222-222222222222', 'bob-jrn@test.local', '{"display_name":"Bob"}'::jsonb);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"51111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

-- 1. Default privacy checks: journal AI access & search both off by default
select is(
  (select ai_access_journal from public.user_settings where user_id = '51111111-1111-4111-8111-111111111111'),
  false,
  'ai_access_journal defaults to false'
);
select is(
  (select include_journal_in_search from public.user_settings where user_id = '51111111-1111-4111-8111-111111111111'),
  false,
  'include_journal_in_search defaults to false'
);

-- 2. Multiple entries on the same entry_date are permitted
select lives_ok(
  $$insert into public.journal_entries (user_id, entry_date, title, content_md, mood, tags) values
    ('51111111-1111-4111-8111-111111111111', '2026-03-15', 'Morning reflection', 'Private secretword morning notes', 'steady', array['morning']),
    ('51111111-1111-4111-8111-111111111111', '2026-03-15', 'Evening reflection', 'Calm evening wrap-up', 'good', array['evening'])$$,
  'Multiple journal entries on the same date are allowed'
);

-- 3. Global search excludes journal even when caller passes journal in p_scopes while setting is false
select is(
  (select count(*)::int from public.search_workspace('secretword', array['journal'], false, 20)),
  0,
  'search_workspace excludes journal entries when include_journal_in_search is false'
);

-- 4. Enabling include_journal_in_search allows Alice to find her entry
update public.user_settings
set include_journal_in_search = true
where user_id = '51111111-1111-4111-8111-111111111111';

select is(
  (select count(*)::int from public.search_workspace('secretword', array['journal'], false, 20)),
  1,
  'search_workspace finds journal entry once user opts in'
);

-- 5. Cross-user isolation: Bob cannot read Alice's journal entries directly or via search_workspace
select set_config('request.jwt.claims', '{"sub":"52222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
update public.user_settings
set include_journal_in_search = true
where user_id = '52222222-2222-4222-8222-222222222222';

select is((select count(*)::int from public.journal_entries), 0, 'Bob sees 0 of Alice journal entries');
select is(
  (select count(*)::int from public.search_workspace('secretword', array['journal'], false, 20)),
  0,
  'Bob search_workspace returns 0 for Alice journal entries'
);

-- 6. Bob cannot insert journal entry with Alice user_id
select throws_ok(
  $$insert into public.journal_entries (user_id, entry_date, title)
    values ('51111111-1111-4111-8111-111111111111', '2026-03-15', 'Forged')$$,
  '42501',
  null,
  'RLS blocks inserting journal entry for another user'
);

select * from finish();
rollback;
