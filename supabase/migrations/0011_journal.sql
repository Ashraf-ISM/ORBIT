-- 0011_journal.sql
-- Phase 4: Private Journal — journal_entries with optional neutral 5-point mood scale,
-- optimistic concurrency revision, full-text search, strict RLS, and final Phase 4
-- search_workspace() covering tasks, goals, notes, transactions, documents, projects,
-- skills, and strictly opt-in journal entries (only when user_settings.include_journal_in_search = true).
-- Reference: docs/database/07-database-schema.md §5.7, §9; docs/product/04-information-architecture.md §5.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'mood_level' and typnamespace = 'public'::regnamespace) then
    create type public.mood_level as enum ('low', 'uneasy', 'steady', 'good', 'energized');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- journal_entries
-- ---------------------------------------------------------------------------
create table public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  entry_date date not null default current_date,
  title text not null default ''
    constraint journal_entries_title_len check (char_length(title) <= 200),
  content_md text not null default ''
    constraint journal_entries_content_bytes check (octet_length(content_md) <= 1048576),
  mood public.mood_level null,
  tags text[] not null default '{}'::text[]
    constraint journal_entries_tags_valid check (private.is_valid_tags(tags)),
  is_favorite boolean not null default false,
  revision integer not null default 1
    constraint journal_entries_revision_pos check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(content_md, ''))
  ) stored,
  constraint journal_entries_id_user_unique unique (id, user_id)
);

create index journal_entries_user_date_idx
  on public.journal_entries (user_id, entry_date desc, created_at desc);
create index journal_entries_user_fav_idx
  on public.journal_entries (user_id, entry_date desc)
  where is_favorite;
create index journal_entries_fts_idx on public.journal_entries using gin (fts);
create index journal_entries_tags_idx on public.journal_entries using gin (tags);

create trigger journal_entries_set_updated_at
  before update on public.journal_entries
  for each row execute function private.set_updated_at();

alter table public.journal_entries enable row level security;
alter table public.journal_entries force row level security;
revoke all on public.journal_entries from public, anon, authenticated;
grant select, insert, update, delete on public.journal_entries to authenticated;

create policy "journal_entries_select_own" on public.journal_entries for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "journal_entries_insert_own" on public.journal_entries for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "journal_entries_update_own" on public.journal_entries for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "journal_entries_delete_own" on public.journal_entries for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Extend search_workspace() across all Phase 2-4 modules (SECURITY INVOKER)
-- Journal is strictly excluded unless user_settings.include_journal_in_search = true.
-- ---------------------------------------------------------------------------
create or replace function public.search_workspace(
  p_query text,
  p_scopes text[] default array['tasks', 'goals', 'notes', 'transactions', 'documents', 'projects', 'skills', 'journal'],
  p_include_archived boolean default false,
  p_limit integer default 24
)
returns table (
  entity_type text,
  entity_id uuid,
  title text,
  snippet text,
  href text,
  rank real,
  updated_at timestamptz
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_clean text := btrim(coalesce(p_query, ''));
  v_tsq tsquery;
  v_like text;
  v_lim integer := greatest(1, least(coalesce(p_limit, 24), 50));
  v_allow_journal boolean := false;
begin
  if char_length(v_clean) < 1 then
    return;
  end if;

  select coalesce(s.include_journal_in_search, false)
  into v_allow_journal
  from public.user_settings s
  where s.user_id = (select auth.uid());

  v_tsq := websearch_to_tsquery('simple', v_clean);
  v_like := '%' || replace(replace(replace(v_clean, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return query
  with combined as (
    -- Tasks
    select
      'task'::text as entity_type,
      t.id as entity_id,
      t.title as title,
      left(coalesce(nullif(t.description, ''), 'Status: ' || t.status::text), 180) as snippet,
      '/planner/tasks/' || t.id::text as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(t.fts, v_tsq) else 0::real end,
        case when t.title ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      t.updated_at
    from public.tasks t
    where 'tasks' = any(p_scopes)
      and (
        (v_tsq <> ''::tsquery and t.fts @@ v_tsq)
        or t.title ilike v_like escape '\'
        or t.description ilike v_like escape '\'
        or exists (select 1 from unnest(t.tags) as tg where tg ilike v_like escape '\')
      )

    union all

    -- Goals
    select
      'goal'::text as entity_type,
      g.id as entity_id,
      g.title as title,
      left(coalesce(nullif(g.description, ''), g.category || ' · ' || g.status::text), 180) as snippet,
      '/growth/goals/' || g.id::text as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(g.fts, v_tsq) else 0::real end,
        case when g.title ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      g.updated_at
    from public.goals g
    where 'goals' = any(p_scopes)
      and (p_include_archived or g.status <> 'archived')
      and (
        (v_tsq <> ''::tsquery and g.fts @@ v_tsq)
        or g.title ilike v_like escape '\'
        or g.description ilike v_like escape '\'
      )

    union all

    -- Notes
    select
      'note'::text as entity_type,
      n.id as entity_id,
      coalesce(nullif(btrim(n.title), ''), 'Untitled note') as title,
      left(coalesce(nullif(btrim(n.content_md), ''), 'Empty note'), 180) as snippet,
      '/vault/notes/' || n.id::text as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(n.fts, v_tsq) else 0::real end,
        case when n.title ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      n.updated_at
    from public.notes n
    where 'notes' = any(p_scopes)
      and (p_include_archived or n.archived_at is null)
      and (
        (v_tsq <> ''::tsquery and n.fts @@ v_tsq)
        or n.title ilike v_like escape '\'
        or n.content_md ilike v_like escape '\'
        or exists (select 1 from unnest(n.tags) as tg where tg ilike v_like escape '\')
      )

    union all

    -- Transactions
    select
      'transaction'::text as entity_type,
      tx.id as entity_id,
      coalesce(nullif(btrim(tx.description), ''), initcap(tx.type::text) || ' · ' || tx.currency || ' ' || tx.amount::text) as title,
      left(tx.transaction_date::text || ' · ' || tx.currency || ' ' || tx.amount::text || case when tx.notes <> '' then ' · ' || tx.notes else '' end, 180) as snippet,
      '/finance/transactions/' || tx.id::text as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(tx.fts, v_tsq) else 0::real end,
        case when tx.description ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      tx.updated_at
    from public.transactions tx
    where 'transactions' = any(p_scopes)
      and (
        (v_tsq <> ''::tsquery and tx.fts @@ v_tsq)
        or tx.description ilike v_like escape '\'
        or tx.notes ilike v_like escape '\'
        or exists (select 1 from unnest(tx.tags) as tg where tg ilike v_like escape '\')
      )

    union all

    -- Vault Documents (ready only)
    select
      'document'::text as entity_type,
      d.id as entity_id,
      d.name as title,
      left(d.kind || ' · ' || d.mime_type || case when d.extracted_text is not null and d.extracted_text <> '' then ' · ' || d.extracted_text else '' end, 180) as snippet,
      '/vault/documents/' || d.id::text as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(d.fts, v_tsq) else 0::real end,
        case when d.name ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      d.updated_at
    from public.documents d
    where 'documents' = any(p_scopes)
      and d.status = 'ready'
      and (
        (v_tsq <> ''::tsquery and d.fts @@ v_tsq)
        or d.name ilike v_like escape '\'
        or exists (select 1 from unnest(d.tags) as tg where tg ilike v_like escape '\')
      )

    union all

    -- Career Projects
    select
      'project'::text as entity_type,
      p.id as entity_id,
      p.name as title,
      left(coalesce(nullif(btrim(p.description_md), ''), 'Status: ' || p.status::text), 180) as snippet,
      '/career/projects/' || p.id::text as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(p.fts, v_tsq) else 0::real end,
        case when p.name ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      p.updated_at
    from public.projects p
    where 'projects' = any(p_scopes)
      and (
        (v_tsq <> ''::tsquery and p.fts @@ v_tsq)
        or p.name ilike v_like escape '\'
        or p.description_md ilike v_like escape '\'
      )

    union all

    -- Career Skills
    select
      'skill'::text as entity_type,
      sk.id as entity_id,
      sk.name as title,
      left(sk.category::text || ' · Level ' || sk.current_level::text || '/' || sk.target_level::text, 180) as snippet,
      '/career/skills' as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(sk.fts, v_tsq) else 0::real end,
        case when sk.name ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      sk.updated_at
    from public.skills sk
    where 'skills' = any(p_scopes)
      and (
        (v_tsq <> ''::tsquery and sk.fts @@ v_tsq)
        or sk.name ilike v_like escape '\'
        or sk.notes_md ilike v_like escape '\'
      )

    union all

    -- Private Journal (strictly opt-in via user_settings.include_journal_in_search)
    select
      'journal'::text as entity_type,
      j.id as entity_id,
      coalesce(nullif(btrim(j.title), ''), 'Journal · ' || j.entry_date::text) as title,
      left(coalesce(nullif(btrim(j.content_md), ''), j.entry_date::text), 180) as snippet,
      '/journal/' || j.id::text as href,
      greatest(
        case when v_tsq <> ''::tsquery then ts_rank_cd(j.fts, v_tsq) else 0::real end,
        case when j.title ilike v_like escape '\' then 0.5::real else 0.1::real end
      ) as rank,
      j.updated_at
    from public.journal_entries j
    where v_allow_journal = true
      and 'journal' = any(p_scopes)
      and (
        (v_tsq <> ''::tsquery and j.fts @@ v_tsq)
        or j.title ilike v_like escape '\'
        or j.content_md ilike v_like escape '\'
        or exists (select 1 from unnest(j.tags) as tg where tg ilike v_like escape '\')
      )
  )
  select c.entity_type, c.entity_id, c.title, c.snippet, c.href, c.rank, c.updated_at
  from combined c
  order by c.rank desc, c.updated_at desc
  limit v_lim;
end;
$$;
