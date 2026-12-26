-- 0009_documents_and_storage.sql
-- Phase 4: Vault Documents — document_folders (depth <= 5, cycle guard), documents
-- (ADR-13 direct INSERT/DELETE revoked from authenticated, privileged column UPDATE grants),
-- transaction_attachments (FIN-15), export_jobs (AUTH-08), private storage buckets & policies,
-- deferred FK notes.source_document_id -> documents (ADR-02), pending upload cleanup,
-- storage usage helper, and search_workspace extension for ready documents.
-- Reference: docs/database/07-database-schema.md §5.5, §8, §9; docs/architecture/08-security-and-rls.md §4, §6.

-- ---------------------------------------------------------------------------
-- document_folders (nested <= 5 levels, cycle-guarded)
-- ---------------------------------------------------------------------------
create table public.document_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid null,
  name text not null
    constraint document_folders_name_len check (char_length(btrim(name)) between 1 and 80),
  sort_key text collate "C" not null default 'a0',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint document_folders_id_user_unique unique (id, user_id),
  constraint document_folders_not_self_parent check (parent_id is null or parent_id <> id),
  constraint document_folders_parent_fk foreign key (parent_id, user_id)
    references public.document_folders(id, user_id) on delete cascade
);

create unique index document_folders_unique_sibling_name_idx
  on public.document_folders (user_id, parent_id, lower(name)) nulls not distinct;
create index document_folders_user_parent_idx
  on public.document_folders (user_id, parent_id, sort_key);

create or replace function private.assert_document_folder_hierarchy()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_curr uuid := new.parent_id;
  v_depth int := 1;
  v_max_descendant_depth int := 0;
begin
  while v_curr is not null loop
    if v_curr = new.id then
      raise exception 'document_folder_cycle_detected' using errcode = '23514';
    end if;

    v_depth := v_depth + 1;
    if v_depth > 5 then
      raise exception 'document_folder_max_depth_exceeded' using errcode = '23514';
    end if;

    select parent_id into v_curr
    from public.document_folders
    where id = v_curr and user_id = new.user_id;
  end loop;

  if tg_op = 'UPDATE' and new.parent_id is distinct from old.parent_id then
    with recursive subtree as (
      select id, 1 as rel_depth
      from public.document_folders
      where parent_id = new.id and user_id = new.user_id
      union all
      select f.id, s.rel_depth + 1
      from public.document_folders f
      join subtree s on f.parent_id = s.id
      where f.user_id = new.user_id and s.rel_depth < 6
    )
    select coalesce(max(rel_depth), 0) into v_max_descendant_depth from subtree;

    if v_depth + v_max_descendant_depth > 5 then
      raise exception 'document_folder_max_depth_exceeded' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger document_folders_assert_hierarchy
  before insert or update of parent_id on public.document_folders
  for each row execute function private.assert_document_folder_hierarchy();

create trigger document_folders_set_updated_at
  before update on public.document_folders
  for each row execute function private.set_updated_at();

alter table public.document_folders enable row level security;
alter table public.document_folders force row level security;
revoke all on public.document_folders from public, anon, authenticated;
grant select, insert, update, delete on public.document_folders to authenticated;

create policy "document_folders_select_own" on public.document_folders for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "document_folders_insert_own" on public.document_folders for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "document_folders_update_own" on public.document_folders for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "document_folders_delete_own" on public.document_folders for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- documents (ADR-13: direct INSERT/DELETE revoked; column-restricted UPDATE)
-- ---------------------------------------------------------------------------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  folder_id uuid null,
  name text not null
    constraint documents_name_len check (char_length(btrim(name)) between 1 and 255),
  kind text not null default 'general'
    constraint documents_kind_check check (
      kind in ('general', 'resume', 'certificate', 'receipt', 'contract', 'other')
    ),
  storage_bucket text not null default 'vault'
    constraint documents_bucket_check check (storage_bucket = 'vault'),
  storage_path text not null unique
    constraint documents_storage_path_len check (char_length(storage_path) between 5 and 512),
  mime_type text not null
    constraint documents_mime_allowlist check (
      mime_type in (
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/webp',
        'image/gif',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'text/plain',
        'text/csv',
        'text/markdown'
      )
    ),
  size_bytes bigint not null
    constraint documents_size_pos check (size_bytes > 0 and size_bytes <= 52428800),
  sha256 text null
    constraint documents_sha256_len check (sha256 is null or sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'pending_upload'
    constraint documents_status_check check (status in ('pending_upload', 'ready', 'failed')),
  tags text[] not null default '{}'::text[]
    constraint documents_tags_valid check (private.is_valid_tags(tags)),
  extracted_text text null
    constraint documents_extracted_len check (extracted_text is null or octet_length(extracted_text) <= 2097152),
  ai_summary text null
    constraint documents_summary_len check (ai_summary is null or char_length(ai_summary) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(extracted_text, ''))
  ) stored,
  constraint documents_id_user_unique unique (id, user_id),
  constraint documents_folder_fk foreign key (folder_id, user_id)
    references public.document_folders(id, user_id) on delete set null (folder_id)
);

create index documents_user_quota_idx
  on public.documents (user_id) include (size_bytes)
  where status = 'ready';
create index documents_user_folder_idx
  on public.documents (user_id, folder_id, created_at desc);
create index documents_user_kind_idx
  on public.documents (user_id, kind, created_at desc)
  where status = 'ready';
create index documents_pending_idx
  on public.documents (created_at)
  where status = 'pending_upload';
create index documents_fts_idx on public.documents using gin (fts);
create index documents_tags_idx on public.documents using gin (tags);

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function private.set_updated_at();

alter table public.documents enable row level security;
alter table public.documents force row level security;

-- ADR-13: revoke direct INSERT and DELETE from authenticated; only safe metadata columns updatable.
revoke all on public.documents from public, anon, authenticated;
grant select on public.documents to authenticated;
grant update (name, folder_id, tags, kind) on public.documents to authenticated;

create policy "documents_select_own" on public.documents for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "documents_update_own" on public.documents for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Deferred composite FK on notes.source_document_id (ADR-02).
alter table public.notes
  add constraint notes_source_document_fk
  foreign key (source_document_id, user_id)
  references public.documents(id, user_id)
  on delete set null (source_document_id);

-- ---------------------------------------------------------------------------
-- transaction_attachments (FIN-15)
-- ---------------------------------------------------------------------------
create table public.transaction_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  transaction_id uuid not null,
  document_id uuid not null,
  created_at timestamptz not null default now(),
  constraint transaction_attachments_id_user_unique unique (id, user_id),
  constraint transaction_attachments_pair_unique unique (transaction_id, document_id),
  constraint transaction_attachments_tx_fk foreign key (transaction_id, user_id)
    references public.transactions(id, user_id) on delete cascade,
  constraint transaction_attachments_doc_fk foreign key (document_id, user_id)
    references public.documents(id, user_id) on delete cascade
);

create index transaction_attachments_tx_idx
  on public.transaction_attachments (user_id, transaction_id);
create index transaction_attachments_doc_idx
  on public.transaction_attachments (user_id, document_id);

alter table public.transaction_attachments enable row level security;
alter table public.transaction_attachments force row level security;
revoke all on public.transaction_attachments from public, anon, authenticated;
grant select, insert, delete on public.transaction_attachments to authenticated;

create policy "transaction_attachments_select_own" on public.transaction_attachments
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "transaction_attachments_insert_own" on public.transaction_attachments
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "transaction_attachments_delete_own" on public.transaction_attachments
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- export_jobs (AUTH-08, ADR-13 select-only for authenticated)
-- ---------------------------------------------------------------------------
create table public.export_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending'
    constraint export_jobs_status_check check (status in ('pending', 'processing', 'ready', 'failed')),
  storage_path text null
    constraint export_jobs_path_len check (storage_path is null or char_length(storage_path) <= 512),
  file_size_bytes bigint null
    constraint export_jobs_size_nonneg check (file_size_bytes is null or file_size_bytes >= 0),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  error_code text null
    constraint export_jobs_error_len check (error_code is null or char_length(error_code) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint export_jobs_id_user_unique unique (id, user_id)
);

create index export_jobs_user_created_idx on public.export_jobs (user_id, created_at desc);

create trigger export_jobs_set_updated_at
  before update on public.export_jobs
  for each row execute function private.set_updated_at();

alter table public.export_jobs enable row level security;
alter table public.export_jobs force row level security;
revoke all on public.export_jobs from public, anon, authenticated;
grant select on public.export_jobs to authenticated;

create policy "export_jobs_select_own" on public.export_jobs for select to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Storage usage RPC (SECURITY INVOKER -> strictly enforces RLS)
-- ---------------------------------------------------------------------------
create or replace function public.user_storage_usage()
returns table (
  used_bytes bigint,
  ready_count bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    coalesce(sum(d.size_bytes), 0)::bigint as used_bytes,
    count(*)::bigint as ready_count
  from public.documents d
  where d.status = 'ready';
$$;

revoke all on function public.user_storage_usage() from public, anon;
grant execute on function public.user_storage_usage() to authenticated;

-- ---------------------------------------------------------------------------
-- Stale pending upload cleanup (service_role / pg_cron hourly)
-- ---------------------------------------------------------------------------
create or replace function private.cleanup_pending_uploads(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.documents
  set status = 'failed'
  where status = 'pending_upload'
    and created_at < (p_now - interval '1 hour');

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function private.cleanup_pending_uploads(timestamptz) from public, anon, authenticated;
grant execute on function private.cleanup_pending_uploads(timestamptz) to service_role;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if not exists (select 1 from cron.job where jobname = 'orbit_cleanup_pending_uploads') then
      perform cron.schedule(
        'orbit_cleanup_pending_uploads',
        '30 * * * *',
        'select private.cleanup_pending_uploads(now());'
      );
    end if;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Private Supabase Storage buckets & policies (ADR-13, runs safely on Supabase)
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'storage' and table_name = 'buckets'
  ) then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values
      (
        'vault',
        'vault',
        false,
        52428800,
        array[
          'application/pdf',
          'image/png',
          'image/jpeg',
          'image/webp',
          'image/gif',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
          'text/plain',
          'text/csv',
          'text/markdown'
        ]
      ),
      (
        'avatars',
        'avatars',
        false,
        2097152,
        array['image/jpeg', 'image/png', 'image/webp']
      ),
      (
        'exports',
        'exports',
        false,
        52428800,
        array['application/zip', 'application/json']
      )
    on conflict (id) do update
      set public = false,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;

    -- Read-only own-folder policies for authenticated; uploads/deletes routed via server signed tokens/service_role (ADR-13).
    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage' and tablename = 'objects' and policyname = 'orbit_vault_select_own'
    ) then
      create policy "orbit_vault_select_own"
        on storage.objects for select to authenticated
        using (
          bucket_id = 'vault'
          and (storage.foldername(name))[1] = (select auth.uid())::text
        );
    end if;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage' and tablename = 'objects' and policyname = 'orbit_avatars_select_own'
    ) then
      create policy "orbit_avatars_select_own"
        on storage.objects for select to authenticated
        using (
          bucket_id = 'avatars'
          and (storage.foldername(name))[1] = (select auth.uid())::text
        );
    end if;

    if not exists (
      select 1 from pg_policies
      where schemaname = 'storage' and tablename = 'objects' and policyname = 'orbit_exports_select_own'
    ) then
      create policy "orbit_exports_select_own"
        on storage.objects for select to authenticated
        using (
          bucket_id = 'exports'
          and (storage.foldername(name))[1] = (select auth.uid())::text
        );
    end if;
  end if;
end;
$$;
