-- supabase/tests/0009_documents_rls.test.sql
-- pgTAP verification for Phase 4 Vault Documents & Storage:
-- 1) ADR-13 direct PostgREST hardening: authenticated cannot INSERT or DELETE on public.documents
-- 2) ADR-13 privileged column grant: authenticated cannot UPDATE size_bytes or status, CAN update name/tags
-- 3) document_folders max depth <= 5 and cycle detection
-- 4) export_jobs is select-only for authenticated
-- 5) user_storage_usage() counts ready documents only under RLS
-- 6) Cross-user RLS and composite FK isolation on transaction_attachments and notes.source_document_id

begin;
select plan(12);

insert into auth.users (id, email, raw_user_meta_data) values
  ('31111111-1111-4111-8111-111111111111', 'alice-doc@test.local', '{"display_name":"Alice"}'::jsonb),
  ('32222222-2222-4222-8222-222222222222', 'bob-doc@test.local', '{"display_name":"Bob"}'::jsonb);

-- Seed ready document + pending document via privileged migration role (simulating server storage.ts service)
insert into public.documents (id, user_id, name, kind, storage_path, mime_type, size_bytes, status) values
  ('d1000001-0000-4000-8000-000000000001', '31111111-1111-4111-8111-111111111111', 'Resume_2026.pdf', 'resume', '31111111-1111-4111-8111-111111111111/d1000001/Resume_2026.pdf', 'application/pdf', 204800, 'ready'),
  ('d1000002-0000-4000-8000-000000000002', '31111111-1111-4111-8111-111111111111', 'Pending.png', 'general', '31111111-1111-4111-8111-111111111111/d1000002/Pending.png', 'image/png', 102400, 'pending_upload'),
  ('d2000001-0000-4000-8000-000000000001', '32222222-2222-4222-8222-222222222222', 'Bob_Tax.pdf', 'contract', '32222222-2222-4222-8222-222222222222/d2000001/Bob_Tax.pdf', 'application/pdf', 512000, 'ready');

-- Act as Alice
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"31111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

-- 1. Alice only sees her own 2 documents
select is((select count(*)::int from public.documents), 2, 'Alice sees only her own documents under RLS');

-- 2. user_storage_usage counts only ready documents
select is((select used_bytes from public.user_storage_usage()), 204800::bigint, 'user_storage_usage counts only ready documents');

-- 3. ADR-13: direct INSERT into public.documents fails for authenticated
select throws_ok(
  $$insert into public.documents (user_id, name, storage_path, mime_type, size_bytes)
    values ('31111111-1111-4111-8111-111111111111', 'Bypass.pdf', '3111/x/Bypass.pdf', 'application/pdf', 100)$$,
  '42501',
  null,
  'ADR-13: authenticated cannot directly INSERT into public.documents'
);

-- 4. ADR-13: direct DELETE from public.documents fails for authenticated
select throws_ok(
  $$delete from public.documents where id = 'd1000001-0000-4000-8000-000000000001'$$,
  '42501',
  null,
  'ADR-13: authenticated cannot directly DELETE from public.documents'
);

-- 5. ADR-13: updating privileged column size_bytes fails for authenticated
select throws_ok(
  $$update public.documents set size_bytes = 1 where id = 'd1000001-0000-4000-8000-000000000001'$$,
  '42501',
  null,
  'ADR-13: authenticated cannot update privileged size_bytes column'
);

-- 6. Updating allowed metadata columns (name, tags) succeeds
select lives_ok(
  $$update public.documents set name = 'Resume_2026_v2.pdf', tags = array['career'] where id = 'd1000001-0000-4000-8000-000000000001'$$,
  'Authenticated can update safe metadata columns on own document'
);

-- 7. export_jobs rejects direct INSERT by authenticated
select throws_ok(
  $$insert into public.export_jobs (user_id, status) values ('31111111-1111-4111-8111-111111111111', 'ready')$$,
  '42501',
  null,
  'ADR-13: authenticated cannot directly INSERT into export_jobs'
);

-- 8. Folder depth <= 5 enforced
insert into public.document_folders (id, user_id, parent_id, name) values
  ('f1000001-0000-4000-8000-000000000001', '31111111-1111-4111-8111-111111111111', null, 'L1'),
  ('f1000002-0000-4000-8000-000000000002', '31111111-1111-4111-8111-111111111111', 'f1000001-0000-4000-8000-000000000001', 'L2'),
  ('f1000003-0000-4000-8000-000000000003', '31111111-1111-4111-8111-111111111111', 'f1000002-0000-4000-8000-000000000002', 'L3'),
  ('f1000004-0000-4000-8000-000000000004', '31111111-1111-4111-8111-111111111111', 'f1000003-0000-4000-8000-000000000003', 'L4'),
  ('f1000005-0000-4000-8000-000000000005', '31111111-1111-4111-8111-111111111111', 'f1000004-0000-4000-8000-000000000004', 'L5');

select throws_ok(
  $$insert into public.document_folders (user_id, parent_id, name)
    values ('31111111-1111-4111-8111-111111111111', 'f1000005-0000-4000-8000-000000000005', 'L6')$$,
  '23514',
  null,
  'Document folder depth > 5 is rejected'
);

-- 9. Folder cycle detection
select throws_ok(
  $$update public.document_folders set parent_id = 'f1000003-0000-4000-8000-000000000003'
    where id = 'f1000001-0000-4000-8000-000000000001'$$,
  '23514',
  null,
  'Document folder cycle is rejected'
);

-- 10. Composite FK blocks attaching Bob's document to Alice's note
select throws_ok(
  $$insert into public.notes (user_id, title, source_document_id)
    values ('31111111-1111-4111-8111-111111111111', 'Stolen Ref', 'd2000001-0000-4000-8000-000000000001')$$,
  '23503',
  null,
  'Composite FK prevents linking another user document as note source_document_id'
);

-- 11. Composite FK blocks attaching Bob's document to Alice's transaction
insert into public.finance_accounts (id, user_id, name, type, currency, opening_balance, opening_balance_date) values
  ('a3000001-0000-4000-8000-000000000001', '31111111-1111-4111-8111-111111111111', 'HDFC', 'savings', 'INR', 1000, '2026-01-01');
insert into public.transactions (id, user_id, account_id, type, amount, currency, transaction_date, description) values
  ('t3000001-0000-4000-8000-000000000001', '31111111-1111-4111-8111-111111111111', 'a3000001-0000-4000-8000-000000000001', 'expense', 250, 'INR', '2026-02-01', 'Lunch');

select throws_ok(
  $$insert into public.transaction_attachments (user_id, transaction_id, document_id)
    values ('31111111-1111-4111-8111-111111111111', 't3000001-0000-4000-8000-000000000001', 'd2000001-0000-4000-8000-000000000001')$$,
  '23503',
  null,
  'Composite FK prevents attaching another user document to own transaction'
);

-- 12. Attaching own document succeeds
select lives_ok(
  $$insert into public.transaction_attachments (user_id, transaction_id, document_id)
    values ('31111111-1111-4111-8111-111111111111', 't3000001-0000-4000-8000-000000000001', 'd1000001-0000-4000-8000-000000000001')$$,
  'Owner can attach own document to own transaction'
);

select * from finish();
rollback;
