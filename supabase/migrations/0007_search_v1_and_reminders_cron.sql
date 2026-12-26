-- 0007_search_v1_and_reminders_cron.sql
-- Phase 2: Global Search v1 (tasks, goals, notes via SECURITY INVOKER + simple FTS)
-- and private.dispatch_reminders() (+ optional pg_cron schedule when extension is enabled).
-- Reference: docs/database/07-database-schema.md §7, §9.

-- ---------------------------------------------------------------------------
-- Global Workspace Search v1 (SECURITY INVOKER -> strictly enforces RLS)
-- ---------------------------------------------------------------------------
create or replace function public.search_workspace(
  p_query text,
  p_scopes text[] default array['tasks', 'goals', 'notes'],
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
begin
  if char_length(v_clean) < 1 then
    return;
  end if;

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
  )
  select c.entity_type, c.entity_id, c.title, c.snippet, c.href, c.rank, c.updated_at
  from combined c
  order by c.rank desc, c.updated_at desc
  limit v_lim;
end;
$$;

revoke all on function public.search_workspace(text, text[], boolean, integer) from public, anon;
grant execute on function public.search_workspace(text, text[], boolean, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Reminder Dispatcher (private schema — service_role / pg_cron only)
-- ---------------------------------------------------------------------------
create or replace function private.dispatch_reminders(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dispatched integer := 0;
  v_rec record;
begin
  -- 1. Task & Event due reminders
  for v_rec in
    select
      r.id as reminder_id,
      r.user_id,
      r.task_id,
      r.event_id,
      t.title as task_title,
      e.title as event_title,
      coalesce((s.notification_prefs ->> 'in_app')::boolean, true) as in_app_enabled
    from public.reminders r
    left join public.tasks t on t.id = r.task_id and t.user_id = r.user_id
    left join public.calendar_events e on e.id = r.event_id and e.user_id = r.user_id
    left join public.user_settings s on s.user_id = r.user_id
    where r.status = 'pending'
      and r.remind_at <= p_now
    for update of r skip locked
  loop
    if v_rec.in_app_enabled then
      if v_rec.task_id is not null and v_rec.task_title is not null then
        insert into public.notifications (user_id, kind, title, body, link_path)
        values (
          v_rec.user_id,
          'task_reminder',
          left('Reminder: ' || v_rec.task_title, 120),
          'Scheduled task reminder is due.',
          '/planner/tasks/' || v_rec.task_id::text
        );
      elsif v_rec.event_id is not null and v_rec.event_title is not null then
        insert into public.notifications (user_id, kind, title, body, link_path)
        values (
          v_rec.user_id,
          'event_reminder',
          left('Upcoming event: ' || v_rec.event_title, 120),
          'Your calendar event reminder is due.',
          '/planner/calendar'
        );
      end if;
    end if;

    update public.reminders
    set status = 'sent', sent_at = p_now
    where id = v_rec.reminder_id;

    v_dispatched := v_dispatched + 1;
  end loop;

  -- 2. Daily Habit reminders (deduped via habits.last_reminded_on per profile local date)
  for v_rec in
    select
      h.id as habit_id,
      h.user_id,
      h.name as habit_name,
      (p_now at time zone p.timezone)::date as local_today,
      coalesce((s.notification_prefs ->> 'in_app')::boolean, true) as in_app_enabled
    from public.habits h
    join public.profiles p on p.id = h.user_id
    left join public.user_settings s on s.user_id = h.user_id
    where h.archived_at is null
      and h.reminder_time is not null
      and (p_now at time zone p.timezone)::date >= h.start_date
      and (h.last_reminded_on is null or h.last_reminded_on < (p_now at time zone p.timezone)::date)
      and (p_now at time zone p.timezone)::time >= h.reminder_time
      and not exists (
        select 1 from public.habit_logs hl
        where hl.habit_id = h.id
          and hl.log_date = (p_now at time zone p.timezone)::date
      )
    for update of h skip locked
  loop
    if v_rec.in_app_enabled then
      insert into public.notifications (user_id, kind, title, body, link_path)
      values (
        v_rec.user_id,
        'habit_reminder',
        left('Habit check-in: ' || v_rec.habit_name, 120),
        'Take a moment to check in or skip intentionally for today.',
        '/growth/habits/' || v_rec.habit_id::text
      );
    end if;

    update public.habits
    set last_reminded_on = v_rec.local_today
    where id = v_rec.habit_id;

    v_dispatched := v_dispatched + 1;
  end loop;

  return v_dispatched;
end;
$$;

revoke all on function private.dispatch_reminders(timestamptz) from public, anon, authenticated;
grant execute on function private.dispatch_reminders(timestamptz) to service_role;

-- Optional pg_cron registration (executes safely if pg_cron is installed in the target database).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if not exists (select 1 from cron.job where jobname = 'orbit_dispatch_reminders') then
      perform cron.schedule(
        'orbit_dispatch_reminders',
        '* * * * *',
        'select private.dispatch_reminders(now());'
      );
    end if;
  end if;
end;
$$;
