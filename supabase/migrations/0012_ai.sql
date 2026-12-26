-- 0012_ai.sql
-- Phase 5: ORBIT AI conversations, messages, atomic action proposals, insights,
-- content-free usage telemetry, gated memories, and expiry/erasure helpers.
-- Reference: docs/database/07-database-schema.md §5.8, §7, §9; docs/architecture/10-ai-architecture.md; ADR-10; ADR-13.

do $$
begin
  if not exists (
    select 1 from pg_type where typname = 'ai_proposal_status' and typnamespace = 'public'::regnamespace
  ) then
    create type public.ai_proposal_status as enum (
      'pending',
      'executing',
      'confirmed',
      'rejected',
      'expired',
      'failed'
    );
  end if;

  if not exists (
    select 1 from pg_type where typname = 'ai_message_role' and typnamespace = 'public'::regnamespace
  ) then
    create type public.ai_message_role as enum ('user', 'assistant', 'tool');
  end if;

  if not exists (
    select 1 from pg_type where typname = 'ai_insight_period' and typnamespace = 'public'::regnamespace
  ) then
    create type public.ai_insight_period as enum ('week', 'month');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- ai_conversations
-- ---------------------------------------------------------------------------
create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  title text not null default 'New conversation'
    constraint ai_conversations_title_len check (char_length(btrim(title)) between 1 and 120),
  archived_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_conversations_id_user_unique unique (id, user_id)
);

create index ai_conversations_user_updated_idx
  on public.ai_conversations (user_id, updated_at desc)
  where archived_at is null;

create trigger ai_conversations_set_updated_at
  before update on public.ai_conversations
  for each row execute function private.set_updated_at();

alter table public.ai_conversations enable row level security;
alter table public.ai_conversations force row level security;
revoke all on public.ai_conversations from public, anon, authenticated;
grant select, insert, update, delete on public.ai_conversations to authenticated;

create policy "ai_conversations_select_own"
  on public.ai_conversations for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ai_conversations_insert_own"
  on public.ai_conversations for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "ai_conversations_update_own"
  on public.ai_conversations for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "ai_conversations_delete_own"
  on public.ai_conversations for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- ai_messages (append-only conversation turns; not written when ai_history_enabled = false)
-- ---------------------------------------------------------------------------
create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  conversation_id uuid not null,
  role public.ai_message_role not null,
  content text not null default ''
    constraint ai_messages_content_len check (octet_length(content) <= 102400),
  tool_calls jsonb null
    constraint ai_messages_tool_calls_array check (tool_calls is null or jsonb_typeof(tool_calls) = 'array'),
  model text null
    constraint ai_messages_model_len check (model is null or char_length(model) <= 80),
  prompt_version text null
    constraint ai_messages_prompt_version_len check (prompt_version is null or char_length(prompt_version) <= 40),
  input_tokens integer null
    constraint ai_messages_input_tokens_nonneg check (input_tokens is null or input_tokens >= 0),
  output_tokens integer null
    constraint ai_messages_output_tokens_nonneg check (output_tokens is null or output_tokens >= 0),
  created_at timestamptz not null default now(),
  constraint ai_messages_id_user_unique unique (id, user_id),
  constraint ai_messages_conversation_fk foreign key (conversation_id, user_id)
    references public.ai_conversations(id, user_id) on delete cascade
);

create index ai_messages_conv_created_idx
  on public.ai_messages (user_id, conversation_id, created_at asc);

alter table public.ai_messages enable row level security;
alter table public.ai_messages force row level security;
revoke all on public.ai_messages from public, anon, authenticated;
grant select, insert, delete on public.ai_messages to authenticated;

create policy "ai_messages_select_own"
  on public.ai_messages for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ai_messages_insert_own"
  on public.ai_messages for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "ai_messages_delete_own"
  on public.ai_messages for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- ai_action_proposals (ADR-10 & ADR-13: direct UPDATE revoked; state transitions via RPCs)
-- ---------------------------------------------------------------------------
create table public.ai_action_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  conversation_id uuid null,
  tool_name text not null
    constraint ai_action_proposals_tool_check check (
      tool_name in (
        'propose_transaction',
        'propose_tasks',
        'propose_event',
        'propose_note',
        'propose_budget_adjustment',
        'propose_habit_log'
      )
    ),
  payload jsonb not null
    constraint ai_action_proposals_payload_obj check (jsonb_typeof(payload) = 'object'),
  preview jsonb not null default '{}'::jsonb
    constraint ai_action_proposals_preview_obj check (jsonb_typeof(preview) = 'object'),
  status public.ai_proposal_status not null default 'pending',
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  decided_at timestamptz null,
  result_table text null
    constraint ai_action_proposals_result_table_len check (result_table is null or char_length(result_table) <= 80),
  result_id uuid null,
  error_code text null
    constraint ai_action_proposals_error_code_len check (error_code is null or char_length(error_code) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_action_proposals_id_user_unique unique (id, user_id),
  constraint ai_action_proposals_conversation_fk foreign key (conversation_id, user_id)
    references public.ai_conversations(id, user_id) on delete set null (conversation_id)
);

create index ai_action_proposals_user_created_idx
  on public.ai_action_proposals (user_id, created_at desc);

create index ai_action_proposals_pending_exp_idx
  on public.ai_action_proposals (expires_at)
  where status = 'pending';

create trigger ai_action_proposals_set_updated_at
  before update on public.ai_action_proposals
  for each row execute function private.set_updated_at();

-- Audit proposal creations automatically.
create or replace function private.audit_ai_proposal_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.audit_logs (user_id, actor, action, entity_table, entity_id, new_data)
  values (
    new.user_id,
    'ai',
    'ai_proposal_created',
    'ai_action_proposals',
    new.id,
    jsonb_build_object(
      'tool_name', new.tool_name,
      'status', new.status,
      'expires_at', new.expires_at
    )
  );
  return new;
end;
$$;

create trigger ai_action_proposals_audit_insert
  after insert on public.ai_action_proposals
  for each row execute function private.audit_ai_proposal_insert();

alter table public.ai_action_proposals enable row level security;
alter table public.ai_action_proposals force row level security;
revoke all on public.ai_action_proposals from public, anon, authenticated;
-- ADR-10 / ADR-13: No direct UPDATE grant on ai_action_proposals.
-- Authenticated callers can only transition proposal status via claim_ai_proposal / finalize_ai_proposal / reject_ai_proposal.
grant select, insert, delete on public.ai_action_proposals to authenticated;

create policy "ai_action_proposals_select_own"
  on public.ai_action_proposals for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ai_action_proposals_insert_own"
  on public.ai_action_proposals for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and status = 'pending'
    and decided_at is null
    and result_id is null
  );

create policy "ai_action_proposals_delete_own"
  on public.ai_action_proposals for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Atomic Proposal State-Machine RPCs (ADR-10 BLK-08)
-- ---------------------------------------------------------------------------
create or replace function public.claim_ai_proposal(p_proposal_id uuid)
returns table (
  claim_state text,
  proposal_id uuid,
  tool_name text,
  payload jsonb,
  result_table text,
  result_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_row public.ai_action_proposals%rowtype;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  select *
  into v_row
  from public.ai_action_proposals
  where id = p_proposal_id
    and user_id = v_uid
  for update;

  if not found then
    return query select 'not_found'::text, p_proposal_id, null::text, null::jsonb, null::text, null::uuid;
    return;
  end if;

  if v_row.status = 'confirmed' then
    return query select 'already_confirmed'::text, v_row.id, v_row.tool_name, v_row.payload, v_row.result_table, v_row.result_id;
    return;
  end if;

  if v_row.status = 'executing' then
    return query select 'already_executing'::text, v_row.id, v_row.tool_name, v_row.payload, v_row.result_table, v_row.result_id;
    return;
  end if;

  if v_row.status <> 'pending' then
    return query select v_row.status::text, v_row.id, v_row.tool_name, v_row.payload, v_row.result_table, v_row.result_id;
    return;
  end if;

  if v_row.expires_at <= now() then
    update public.ai_action_proposals
    set status = 'expired',
        decided_at = now()
    where id = v_row.id;

    return query select 'expired'::text, v_row.id, v_row.tool_name, v_row.payload, null::text, null::uuid;
    return;
  end if;

  update public.ai_action_proposals
  set status = 'executing'
  where id = v_row.id;

  return query select 'claimed'::text, v_row.id, v_row.tool_name, v_row.payload, null::text, null::uuid;
end;
$$;

revoke all on function public.claim_ai_proposal(uuid) from public, anon;
grant execute on function public.claim_ai_proposal(uuid) to authenticated;

create or replace function public.finalize_ai_proposal(
  p_proposal_id uuid,
  p_status public.ai_proposal_status,
  p_result_table text default null,
  p_result_id uuid default null,
  p_error_code text default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tool text;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  if p_status not in ('confirmed', 'failed') then
    raise exception 'invalid_finalize_status' using errcode = '23514';
  end if;

  update public.ai_action_proposals
  set status = p_status,
      decided_at = now(),
      result_table = p_result_table,
      result_id = p_result_id,
      error_code = p_error_code
  where id = p_proposal_id
    and user_id = v_uid
    and status = 'executing'
  returning tool_name into v_tool;

  if not found then
    return false;
  end if;

  insert into public.audit_logs (user_id, actor, action, entity_table, entity_id, new_data)
  values (
    v_uid,
    'ai',
    case when p_status = 'confirmed' then 'ai_proposal_confirmed' else 'ai_proposal_failed' end,
    coalesce(p_result_table, 'ai_action_proposals'),
    coalesce(p_result_id, p_proposal_id),
    jsonb_build_object(
      'proposal_id', p_proposal_id,
      'tool_name', v_tool,
      'status', p_status,
      'error_code', p_error_code
    )
  );

  return true;
end;
$$;

revoke all on function public.finalize_ai_proposal(uuid, public.ai_proposal_status, text, uuid, text) from public, anon;
grant execute on function public.finalize_ai_proposal(uuid, public.ai_proposal_status, text, uuid, text) to authenticated;

create or replace function public.reject_ai_proposal(p_proposal_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_tool text;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  update public.ai_action_proposals
  set status = 'rejected',
      decided_at = now()
  where id = p_proposal_id
    and user_id = v_uid
    and status = 'pending'
  returning tool_name into v_tool;

  if not found then
    return false;
  end if;

  insert into public.audit_logs (user_id, actor, action, entity_table, entity_id, new_data)
  values (
    v_uid,
    'user',
    'ai_proposal_rejected',
    'ai_action_proposals',
    p_proposal_id,
    jsonb_build_object('tool_name', v_tool)
  );

  return true;
end;
$$;

revoke all on function public.reject_ai_proposal(uuid) from public, anon;
grant execute on function public.reject_ai_proposal(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- ai_insights (weekly / monthly AI reports, AI-09)
-- ---------------------------------------------------------------------------
create table public.ai_insights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  period public.ai_insight_period not null,
  period_start date not null,
  content_md text not null
    constraint ai_insights_content_len check (octet_length(content_md) between 1 and 102400),
  model text not null
    constraint ai_insights_model_len check (char_length(model) between 1 and 80),
  data_scopes text[] not null default '{}'::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_insights_user_period_unique unique (user_id, period, period_start)
);

create index ai_insights_user_recent_idx
  on public.ai_insights (user_id, period, period_start desc);

create trigger ai_insights_set_updated_at
  before update on public.ai_insights
  for each row execute function private.set_updated_at();

alter table public.ai_insights enable row level security;
alter table public.ai_insights force row level security;
revoke all on public.ai_insights from public, anon, authenticated;
grant select, insert, update, delete on public.ai_insights to authenticated;

create policy "ai_insights_select_own"
  on public.ai_insights for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ai_insights_insert_own"
  on public.ai_insights for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "ai_insights_update_own"
  on public.ai_insights for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "ai_insights_delete_own"
  on public.ai_insights for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- ai_usage_logs (ADR-10: content-free cost & token telemetry even when history is off)
-- ---------------------------------------------------------------------------
create table public.ai_usage_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  feature_key text not null
    constraint ai_usage_logs_feature_len check (char_length(feature_key) between 1 and 80),
  model text not null
    constraint ai_usage_logs_model_len check (char_length(model) between 1 and 80),
  prompt_version text not null
    constraint ai_usage_logs_prompt_version_len check (char_length(prompt_version) between 1 and 40),
  input_tokens integer not null default 0
    constraint ai_usage_logs_input_nonneg check (input_tokens >= 0),
  output_tokens integer not null default 0
    constraint ai_usage_logs_output_nonneg check (output_tokens >= 0),
  tool_calls_count integer not null default 0
    constraint ai_usage_logs_tools_nonneg check (tool_calls_count >= 0),
  latency_ms integer not null default 0
    constraint ai_usage_logs_latency_nonneg check (latency_ms >= 0),
  status text not null
    constraint ai_usage_logs_status_check check (status in ('ok', 'error', 'refused', 'rate_limited')),
  created_at timestamptz not null default now()
);

create index ai_usage_logs_user_created_idx
  on public.ai_usage_logs (user_id, created_at desc);

alter table public.ai_usage_logs enable row level security;
alter table public.ai_usage_logs force row level security;
revoke all on public.ai_usage_logs from public, anon, authenticated;
grant select, insert on public.ai_usage_logs to authenticated;

create policy "ai_usage_logs_select_own"
  on public.ai_usage_logs for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "ai_usage_logs_insert_own"
  on public.ai_usage_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- ai_memories (schema ready, strictly gated by user_settings.ai_memory_enabled)
-- ---------------------------------------------------------------------------
create table public.ai_memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  content text not null
    constraint ai_memories_content_len check (char_length(btrim(content)) between 1 and 500),
  source_message_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ai_memories_source_message_fk foreign key (source_message_id, user_id)
    references public.ai_messages(id, user_id) on delete set null (source_message_id)
);

create index ai_memories_user_idx on public.ai_memories (user_id, created_at desc);

create trigger ai_memories_set_updated_at
  before update on public.ai_memories
  for each row execute function private.set_updated_at();

alter table public.ai_memories enable row level security;
alter table public.ai_memories force row level security;
revoke all on public.ai_memories from public, anon, authenticated;
grant select, insert, update, delete on public.ai_memories to authenticated;

create policy "ai_memories_select_own_enabled"
  on public.ai_memories for select to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.user_settings us
      where us.user_id = (select auth.uid())
        and us.ai_memory_enabled = true
    )
  );

create policy "ai_memories_insert_own_enabled"
  on public.ai_memories for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.user_settings us
      where us.user_id = (select auth.uid())
        and us.ai_memory_enabled = true
    )
  );

create policy "ai_memories_update_own_enabled"
  on public.ai_memories for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.user_settings us
      where us.user_id = (select auth.uid())
        and us.ai_memory_enabled = true
    )
  )
  with check ((select auth.uid()) = user_id);

create policy "ai_memories_delete_own"
  on public.ai_memories for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Data erasure helpers: clear document AI summary & delete all AI data (§11)
-- ---------------------------------------------------------------------------
create or replace function public.clear_document_ai_data(p_document_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  update public.documents
  set ai_summary = null,
      extracted_text = null,
      updated_at = now()
  where id = p_document_id
    and user_id = v_uid;

  return found;
end;
$$;

revoke all on function public.clear_document_ai_data(uuid) from public, anon;
grant execute on function public.clear_document_ai_data(uuid) to authenticated;

create or replace function public.delete_all_ai_data()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_convs integer;
  v_props integer;
  v_insights integer;
  v_memories integer;
  v_docs integer;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  delete from public.ai_memories where user_id = v_uid;
  get diagnostics v_memories = row_count;

  delete from public.ai_action_proposals where user_id = v_uid;
  get diagnostics v_props = row_count;

  delete from public.ai_conversations where user_id = v_uid;
  get diagnostics v_convs = row_count;

  delete from public.ai_insights where user_id = v_uid;
  get diagnostics v_insights = row_count;

  update public.documents
  set ai_summary = null,
      extracted_text = null,
      updated_at = now()
  where user_id = v_uid
    and (ai_summary is not null or extracted_text is not null);
  get diagnostics v_docs = row_count;

  insert into public.audit_logs (user_id, actor, action, entity_table, entity_id, new_data)
  values (
    v_uid,
    'user',
    'ai_data_deleted',
    'profiles',
    v_uid,
    jsonb_build_object(
      'conversations', v_convs,
      'proposals', v_props,
      'insights', v_insights,
      'memories', v_memories,
      'documents_cleared', v_docs
    )
  );

  return jsonb_build_object(
    'conversations', v_convs,
    'proposals', v_props,
    'insights', v_insights,
    'memories', v_memories,
    'documentsCleared', v_docs
  );
end;
$$;

revoke all on function public.delete_all_ai_data() from public, anon;
grant execute on function public.delete_all_ai_data() to authenticated;

-- ---------------------------------------------------------------------------
-- Background expiry job: private.expire_ai_proposals() (+ optional 5-min pg_cron)
-- ---------------------------------------------------------------------------
create or replace function private.expire_ai_proposals()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expired integer;
begin
  update public.ai_action_proposals
  set status = 'expired',
      decided_at = now()
  where status = 'pending'
    and expires_at <= now();

  get diagnostics v_expired = row_count;
  return v_expired;
end;
$$;

revoke all on function private.expire_ai_proposals() from public, anon, authenticated;
grant execute on function private.expire_ai_proposals() to service_role;

do $$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'cron' and p.proname = 'schedule'
  ) then
    perform cron.schedule(
      'orbit-expire-ai-proposals',
      '*/5 * * * *',
      'select private.expire_ai_proposals();'
    );
  end if;
exception
  when others then
    null;
end;
$$;
