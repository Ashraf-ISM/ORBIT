-- 0012_ai_rls.test.sql
-- pgTAP tests for Phase 5 ORBIT AI schema, 5-actor RLS isolation,
-- ADR-10 atomic proposal state machine, ADR-13 direct-UPDATE revocation,
-- gated ai_memories, and delete_all_ai_data().

begin;
select plan(14);

do $$
declare
  v_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  v_b uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (v_a, 'ai_alice@orbit.test', '{"display_name":"Alice AI","age_confirmed":true,"terms_version":"2026-01","privacy_version":"2026-01"}'),
    (v_b, 'ai_bob@orbit.test', '{"display_name":"Bob AI","age_confirmed":true,"terms_version":"2026-01","privacy_version":"2026-01"}')
  on conflict (id) do nothing;

  -- Seed a ready document with AI summary for Alice to test delete_all_ai_data() preserves the doc row.
  insert into public.documents (
    id, user_id, name, storage_path, mime_type, size_bytes, status, extracted_text, ai_summary
  ) values (
    'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    v_a,
    'notes.txt',
    v_a::text || '/cccccccc-cccc-4ccc-8ccc-ccccccccccc1/notes.txt',
    'text/plain',
    120,
    'ready',
    'Sample extracted text',
    'Sample summary'
  ) on conflict (id) do nothing;
end;
$$;

-- 1. Anon cannot read ai_conversations.
set local role anon;
select throws_ok(
  $$select * from public.ai_conversations$$,
  '42501',
  null,
  'anon has no access to ai_conversations'
);
reset role;

-- 2. Alice can create a conversation, message, proposal, insight, and usage log.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1","role":"authenticated"}', true);

insert into public.ai_conversations (id, user_id, title)
values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'Budget Q&A');

insert into public.ai_messages (id, user_id, conversation_id, role, content, model, prompt_version)
values (
  '22222222-2222-4222-8222-222222222222',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  '11111111-1111-4111-8111-111111111111',
  'user',
  'How much did I spend on food?',
  'gpt-4.1-mini',
  'orbit-ai-v1.0.0'
);

insert into public.ai_action_proposals (id, user_id, conversation_id, tool_name, payload, preview)
values (
  '33333333-3333-4333-8333-333333333333',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  '11111111-1111-4111-8111-111111111111',
  'propose_transaction',
  '{"type":"expense","amount":"450.0000","date":"2026-12-26","description":"Groceries"}'::jsonb,
  '{"summary":"Expense ₹450 for Groceries"}'::jsonb
);

insert into public.ai_insights (user_id, period, period_start, content_md, model, data_scopes)
values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  'week',
  '2026-12-21',
  '## Weekly Review\nGreat consistency.',
  'gpt-4.1-mini',
  array['finance', 'planner']
);

insert into public.ai_usage_logs (user_id, feature_key, model, prompt_version, input_tokens, output_tokens, tool_calls_count, latency_ms, status)
values (
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  'ai.messages',
  'gpt-4.1-mini',
  'orbit-ai-v1.0.0',
  200,
  120,
  1,
  450,
  'ok'
);

select is(
  (select count(*)::int from public.ai_conversations),
  1,
  'Alice sees her own ai_conversation'
);

-- 3. ADR-10 / ADR-13: Direct UPDATE on ai_action_proposals is forbidden for authenticated.
select throws_ok(
  $$update public.ai_action_proposals set status = 'confirmed' where id = '33333333-3333-4333-8333-333333333333'$$,
  '42501',
  null,
  'authenticated cannot directly UPDATE ai_action_proposals (ADR-10/ADR-13)'
);

-- 4. ai_memories insert blocked while ai_memory_enabled = false.
select throws_ok(
  $$insert into public.ai_memories (user_id, content) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'Prefers dark mode')$$,
  '42501',
  null,
  'ai_memories insert blocked when user_settings.ai_memory_enabled is false'
);

-- 5. Atomic claim_ai_proposal transitions pending -> executing.
select is(
  (select claim_state from public.claim_ai_proposal('33333333-3333-4333-8333-333333333333')),
  'claimed',
  'claim_ai_proposal atomically claims pending proposal'
);

-- 6. Concurrent second claim while executing returns already_executing.
select is(
  (select claim_state from public.claim_ai_proposal('33333333-3333-4333-8333-333333333333')),
  'already_executing',
  'second claim_ai_proposal during execution returns already_executing'
);

-- 7. finalize_ai_proposal marks proposal confirmed and stamps result_id.
select is(
  public.finalize_ai_proposal(
    '33333333-3333-4333-8333-333333333333',
    'confirmed',
    'transactions',
    '44444444-4444-4444-8444-444444444444'
  ),
  true,
  'finalize_ai_proposal transitions executing -> confirmed'
);

-- 8. Subsequent claim on confirmed proposal is idempotent (already_confirmed).
select is(
  (select claim_state from public.claim_ai_proposal('33333333-3333-4333-8333-333333333333')),
  'already_confirmed',
  'claim_ai_proposal on confirmed proposal returns already_confirmed idempotently'
);

-- 9. Rejecting a pending proposal works cleanly.
insert into public.ai_action_proposals (id, user_id, tool_name, payload)
values (
  '55555555-5555-4555-8555-555555555555',
  'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
  'propose_tasks',
  '{"tasks":[{"title":"Study SQL"}]}'::jsonb
);

select is(
  public.reject_ai_proposal('55555555-5555-4555-8555-555555555555'),
  true,
  'reject_ai_proposal transitions pending -> rejected'
);

-- 10-12. Cross-user isolation as Bob.
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2","role":"authenticated"}', true);

select is(
  (select count(*)::int from public.ai_conversations)
    + (select count(*)::int from public.ai_messages)
    + (select count(*)::int from public.ai_action_proposals)
    + (select count(*)::int from public.ai_insights)
    + (select count(*)::int from public.ai_usage_logs),
  0,
  'Bob sees zero of Alice AI records across all AI tables'
);

select throws_ok(
  $$insert into public.ai_messages (user_id, conversation_id, role, content)
    values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', '11111111-1111-4111-8111-111111111111', 'user', 'hijack')$$,
  '23503',
  null,
  'Bob cannot attach ai_messages to Alice conversation via composite FK'
);

select is(
  (select claim_state from public.claim_ai_proposal('33333333-3333-4333-8333-333333333333')),
  'not_found',
  'Bob cannot claim Alice proposal'
);

-- 13-14. Alice runs delete_all_ai_data(): removes AI rows & clears document ai_summary while keeping document row.
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1","role":"authenticated"}', true);

select ok(
  (public.delete_all_ai_data() ->> 'conversations')::int = 1,
  'delete_all_ai_data removes Alice conversations and returns summary'
);

select is(
  (select count(*)::int from public.documents where id = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1' and ai_summary is null and extracted_text is null),
  1,
  'delete_all_ai_data clears extracted_text and ai_summary while preserving document row'
);

reset role;
select * from finish();
rollback;
