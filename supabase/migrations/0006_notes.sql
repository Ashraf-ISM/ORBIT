-- 0006_notes.sql
-- Phase 2: Vault Notes — note_folders (max depth 5, cycle guard), notes (optimistic concurrency revision),
-- and note_versions (select-only for authenticated per ADR-13, >= 5 min snapshot cooldown keeping newest 50).
-- Deferred FK (ADR-02): notes.source_document_id -> documents added in Phase 4 (0009_documents_and_storage).
-- Reference: docs/database/07-database-schema.md §5.5, §9.

-- ---------------------------------------------------------------------------
-- note_folders
-- ---------------------------------------------------------------------------
create table public.note_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  parent_id uuid null,
  name text not null
    constraint note_folders_name_len check (char_length(btrim(name)) between 1 and 80),
  sort_key text collate "C" not null default 'a0',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint note_folders_id_user_unique unique (id, user_id),
  constraint note_folders_not_self_parent check (parent_id is null or parent_id <> id),
  constraint note_folders_parent_fk foreign key (parent_id, user_id)
    references public.note_folders(id, user_id) on delete cascade
);

create unique index note_folders_unique_sibling_name_idx
  on public.note_folders (user_id, parent_id, lower(name)) nulls not distinct;
create index note_folders_user_parent_idx on public.note_folders (user_id, parent_id, sort_key);

-- Enforce max folder nesting depth <= 5 and reject cycles on insert/move.
create or replace function private.assert_note_folder_hierarchy()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_curr uuid := new.parent_id;
  v_depth int := 1;
  v_max_descendant_depth int := 0;
begin
  -- Walk ancestors to detect cycles and measure depth from root.
  while v_curr is not null loop
    if v_curr = new.id then
      raise exception 'note_folder_cycle_detected' using errcode = '23514';
    end if;

    v_depth := v_depth + 1;
    if v_depth > 5 then
      raise exception 'note_folder_max_depth_exceeded' using errcode = '23514';
    end if;

    select parent_id into v_curr
    from public.note_folders
    where id = v_curr and user_id = new.user_id;
  end loop;

  -- On reparenting an existing folder, also ensure existing subtree does not exceed depth 5.
  if tg_op = 'UPDATE' and new.parent_id is distinct from old.parent_id then
    with recursive subtree as (
      select id, 1 as rel_depth
      from public.note_folders
      where parent_id = new.id and user_id = new.user_id
      union all
      select f.id, s.rel_depth + 1
      from public.note_folders f
      join subtree s on f.parent_id = s.id
      where f.user_id = new.user_id and s.rel_depth < 6
    )
    select coalesce(max(rel_depth), 0) into v_max_descendant_depth from subtree;

    if v_depth + v_max_descendant_depth > 5 then
      raise exception 'note_folder_max_depth_exceeded' using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger note_folders_assert_hierarchy
  before insert or update of parent_id on public.note_folders
  for each row execute function private.assert_note_folder_hierarchy();

create trigger note_folders_set_updated_at
  before update on public.note_folders
  for each row execute function private.set_updated_at();

alter table public.note_folders enable row level security;
alter table public.note_folders force row level security;

revoke all on public.note_folders from public, anon, authenticated;
grant select, insert, update, delete on public.note_folders to authenticated;

create policy "note_folders_select_own" on public.note_folders for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "note_folders_insert_own" on public.note_folders for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "note_folders_update_own" on public.note_folders for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "note_folders_delete_own" on public.note_folders for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- notes
-- ---------------------------------------------------------------------------
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  folder_id uuid null,
  title text not null default ''
    constraint notes_title_len check (char_length(title) <= 200),
  content_md text not null default ''
    constraint notes_content_bytes check (octet_length(content_md) <= 1048576),
  tags text[] not null default '{}'::text[]
    constraint notes_tags_valid check (private.is_valid_tags(tags)),
  is_pinned boolean not null default false,
  is_favorite boolean not null default false,
  archived_at timestamptz null,
  revision integer not null default 1
    constraint notes_revision_positive check (revision >= 1),
  -- Composite FK to documents(id, user_id) added in Phase 4 (0009_documents_and_storage) per ADR-02.
  source_document_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(content_md, ''))
  ) stored,
  constraint notes_id_user_unique unique (id, user_id),
  constraint notes_folder_fk foreign key (folder_id, user_id)
    references public.note_folders(id, user_id) on delete set null (folder_id)
);

create index notes_user_list_idx on public.notes (user_id, is_pinned desc, updated_at desc) where archived_at is null;
create index notes_user_folder_idx on public.notes (user_id, folder_id, updated_at desc);
create index notes_user_favorite_idx on public.notes (user_id, updated_at desc) where is_favorite and archived_at is null;
create index notes_fts_idx on public.notes using gin (fts);
create index notes_tags_idx on public.notes using gin (tags);

create trigger notes_set_updated_at
  before update on public.notes
  for each row execute function private.set_updated_at();

alter table public.notes enable row level security;
alter table public.notes force row level security;

revoke all on public.notes from public, anon, authenticated;
grant select, insert, update, delete on public.notes to authenticated;

create policy "notes_select_own" on public.notes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "notes_insert_own" on public.notes for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "notes_update_own" on public.notes for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "notes_delete_own" on public.notes for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- note_versions (select-only for authenticated per ADR-13; snapshot trigger >= 5 min cooldown, keep newest 50)
-- ---------------------------------------------------------------------------
create table public.note_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  note_id uuid not null,
  revision integer not null
    constraint note_versions_revision_positive check (revision >= 1),
  title text not null default '',
  content_md text not null default '',
  created_at timestamptz not null default now(),
  constraint note_versions_note_revision_unique unique (note_id, revision),
  constraint note_versions_note_fk foreign key (note_id, user_id)
    references public.notes(id, user_id) on delete cascade
);

create index note_versions_note_created_idx on public.note_versions (user_id, note_id, created_at desc);

alter table public.note_versions enable row level security;
alter table public.note_versions force row level security;

revoke all on public.note_versions from public, anon, authenticated;
grant select on public.note_versions to authenticated;

create policy "note_versions_select_own" on public.note_versions for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function private.snapshot_note_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_last_snapshot timestamptz;
begin
  -- Only snapshot when title or content actually changed.
  if old.title is not distinct from new.title and old.content_md is not distinct from new.content_md then
    return new;
  end if;

  select max(created_at)
  into v_last_snapshot
  from public.note_versions
  where note_id = old.id;

  -- Enforce >= 5-minute cooldown per note so 1 s autosave never exhausts 50-version history (R-16 / ADR-13).
  if v_last_snapshot is not null and v_last_snapshot > (now() - interval '5 minutes') then
    return new;
  end if;

  insert into public.note_versions (user_id, note_id, revision, title, content_md)
  values (old.user_id, old.id, old.revision, old.title, old.content_md)
  on conflict (note_id, revision) do nothing;

  -- Retain newest 50 snapshots per note.
  delete from public.note_versions
  where note_id = old.id
    and id in (
      select id
      from public.note_versions
      where note_id = old.id
      order by created_at desc, revision desc
      offset 50
    );

  return new;
end;
$$;

create trigger notes_snapshot_version
  after update of title, content_md on public.notes
  for each row execute function private.snapshot_note_version();
