-- 0005_planning.sql
-- Phase 2: Planning module — tasks, subtasks, calendar_events, calendar_event_exceptions,
-- reminders, notifications, focus_sessions, planning_reviews, planning_review_tasks.
-- Deferred FKs (ADR-02): tasks.project_id -> projects and reminders.certification_id -> certifications
-- are added in Phase 4 (0010_career).
-- Reference: docs/database/07-database-schema.md §5.3, §9.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'task_status' and typnamespace = 'public'::regnamespace) then
    create type public.task_status as enum ('todo', 'in_progress', 'blocked', 'done', 'cancelled');
  end if;

  if not exists (select 1 from pg_type where typname = 'task_priority' and typnamespace = 'public'::regnamespace) then
    create type public.task_priority as enum ('none', 'low', 'medium', 'high', 'urgent');
  end if;
end;
$$;

-- Validates restricted recurrence JSON object: { freq, interval, by_weekday?, by_month_day?, until? }
create or replace function private.is_valid_recurrence(p_rec jsonb)
returns boolean
language sql
immutable
strict
set search_path = ''
as $$
  select jsonb_typeof(p_rec) = 'object'
    and (p_rec ->> 'freq') in ('daily', 'weekly', 'monthly', 'yearly')
    and (p_rec ? 'interval')
    and (p_rec ->> 'interval') ~ '^[0-9]+$'
    and ((p_rec ->> 'interval')::int between 1 and 365)
    and not exists (
      select 1
      from jsonb_object_keys(p_rec) as k(key)
      where key not in ('freq', 'interval', 'by_weekday', 'by_month_day', 'until')
    );
$$;

grant execute on function private.is_valid_recurrence(jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- tasks
-- ---------------------------------------------------------------------------
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null
    constraint tasks_title_len check (char_length(btrim(title)) between 1 and 300),
  description text not null default ''
    constraint tasks_description_len check (char_length(description) <= 10000),
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'none',
  due_date date null,
  due_at timestamptz null,
  start_date date null,
  scheduled_date date null,
  tags text[] not null default '{}'::text[]
    constraint tasks_tags_valid check (private.is_valid_tags(tags)),
  -- Composite FK to projects(id, user_id) added in Phase 4 (0010_career) per ADR-02.
  project_id uuid null,
  goal_id uuid null,
  recurrence jsonb null
    constraint tasks_recurrence_valid check (recurrence is null or private.is_valid_recurrence(recurrence)),
  recurrence_series_id uuid null,
  completed_at timestamptz null,
  sort_key text collate "C" not null default 'a0',
  client_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, ''))
  ) stored,
  constraint tasks_id_user_unique unique (id, user_id),
  constraint tasks_goal_fk foreign key (goal_id, user_id)
    references public.goals(id, user_id) on delete set null (goal_id),
  constraint tasks_completed_at_sync check ((status = 'done') = (completed_at is not null))
);

create unique index tasks_user_client_id_unique on public.tasks (user_id, client_id) where client_id is not null;
create index tasks_user_status_due_idx on public.tasks (user_id, status, due_date);
create index tasks_user_scheduled_idx on public.tasks (user_id, scheduled_date) where scheduled_date is not null;
create index tasks_user_completed_idx on public.tasks (user_id, completed_at desc) where completed_at is not null;
create index tasks_user_goal_idx on public.tasks (user_id, goal_id) where goal_id is not null;
create index tasks_user_project_idx on public.tasks (user_id, project_id) where project_id is not null;
create index tasks_user_board_idx on public.tasks (user_id, status, sort_key);
create index tasks_fts_idx on public.tasks using gin (fts);
create index tasks_tags_idx on public.tasks using gin (tags);

create trigger tasks_set_updated_at
  before update on public.tasks
  for each row execute function private.set_updated_at();

alter table public.tasks enable row level security;
alter table public.tasks force row level security;

revoke all on public.tasks from public, anon, authenticated;
grant select, insert, update, delete on public.tasks to authenticated;

create policy "tasks_select_own" on public.tasks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "tasks_insert_own" on public.tasks for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "tasks_update_own" on public.tasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "tasks_delete_own" on public.tasks for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- subtasks
-- ---------------------------------------------------------------------------
create table public.subtasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid not null,
  title text not null
    constraint subtasks_title_len check (char_length(btrim(title)) between 1 and 300),
  is_done boolean not null default false,
  completed_at timestamptz null,
  sort_key text collate "C" not null default 'a0',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint subtasks_id_user_unique unique (id, user_id),
  constraint subtasks_task_fk foreign key (task_id, user_id)
    references public.tasks(id, user_id) on delete cascade,
  constraint subtasks_done_sync check (is_done = (completed_at is not null))
);

create index subtasks_task_sort_idx on public.subtasks (user_id, task_id, sort_key);

create trigger subtasks_set_updated_at
  before update on public.subtasks
  for each row execute function private.set_updated_at();

alter table public.subtasks enable row level security;
alter table public.subtasks force row level security;

revoke all on public.subtasks from public, anon, authenticated;
grant select, insert, update, delete on public.subtasks to authenticated;

create policy "subtasks_select_own" on public.subtasks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "subtasks_insert_own" on public.subtasks for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "subtasks_update_own" on public.subtasks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "subtasks_delete_own" on public.subtasks for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- calendar_events
-- ---------------------------------------------------------------------------
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null
    constraint calendar_events_title_len check (char_length(btrim(title)) between 1 and 200),
  description text not null default ''
    constraint calendar_events_description_len check (char_length(description) <= 5000),
  location text not null default ''
    constraint calendar_events_location_len check (char_length(location) <= 200),
  all_day boolean not null default false,
  start_at timestamptz null,
  end_at timestamptz null,
  start_date date null,
  end_date date null,
  timezone text not null default 'Asia/Kolkata',
  recurrence jsonb null
    constraint calendar_events_recurrence_valid check (recurrence is null or private.is_valid_recurrence(recurrence)),
  color text not null default 'chart-1'
    constraint calendar_events_color_len check (char_length(color) between 1 and 32),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_events_id_user_unique unique (id, user_id),
  constraint calendar_events_time_bounds check (
    (all_day and start_date is not null and end_date is not null and end_date >= start_date and start_at is null and end_at is null)
    or (not all_day and start_at is not null and end_at is not null and end_at > start_at)
  )
);

create index calendar_events_user_timed_idx on public.calendar_events (user_id, start_at, end_at) where not all_day;
create index calendar_events_user_allday_idx on public.calendar_events (user_id, start_date, end_date) where all_day;
create index calendar_events_user_recurring_idx on public.calendar_events (user_id) where recurrence is not null;

create trigger calendar_events_assert_valid_timezone
  before insert or update of timezone on public.calendar_events
  for each row execute function private.assert_valid_timezone();

create trigger calendar_events_set_updated_at
  before update on public.calendar_events
  for each row execute function private.set_updated_at();

alter table public.calendar_events enable row level security;
alter table public.calendar_events force row level security;

revoke all on public.calendar_events from public, anon, authenticated;
grant select, insert, update, delete on public.calendar_events to authenticated;

create policy "calendar_events_select_own" on public.calendar_events for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "calendar_events_insert_own" on public.calendar_events for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "calendar_events_update_own" on public.calendar_events for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "calendar_events_delete_own" on public.calendar_events for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- calendar_event_exceptions
-- ---------------------------------------------------------------------------
create table public.calendar_event_exceptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_id uuid not null,
  original_start text not null
    constraint calendar_event_exceptions_orig_len check (char_length(original_start) between 10 and 40),
  is_cancelled boolean not null default false,
  title text null
    constraint calendar_event_exceptions_title_len check (title is null or char_length(btrim(title)) between 1 and 200),
  start_at timestamptz null,
  end_at timestamptz null,
  start_date date null,
  end_date date null,
  location text null
    constraint calendar_event_exceptions_loc_len check (location is null or char_length(location) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint calendar_event_exceptions_id_user_unique unique (id, user_id),
  constraint calendar_event_exceptions_event_orig_unique unique (event_id, original_start),
  constraint calendar_event_exceptions_event_fk foreign key (event_id, user_id)
    references public.calendar_events(id, user_id) on delete cascade,
  constraint calendar_event_exceptions_timed_order check (start_at is null or end_at is null or end_at > start_at),
  constraint calendar_event_exceptions_date_order check (start_date is null or end_date is null or end_date >= start_date)
);

create index calendar_event_exceptions_event_idx on public.calendar_event_exceptions (user_id, event_id);

create trigger calendar_event_exceptions_set_updated_at
  before update on public.calendar_event_exceptions
  for each row execute function private.set_updated_at();

alter table public.calendar_event_exceptions enable row level security;
alter table public.calendar_event_exceptions force row level security;

revoke all on public.calendar_event_exceptions from public, anon, authenticated;
grant select, insert, update, delete on public.calendar_event_exceptions to authenticated;

create policy "calendar_event_exceptions_select_own" on public.calendar_event_exceptions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "calendar_event_exceptions_insert_own" on public.calendar_event_exceptions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "calendar_event_exceptions_update_own" on public.calendar_event_exceptions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "calendar_event_exceptions_delete_own" on public.calendar_event_exceptions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- reminders
-- ---------------------------------------------------------------------------
create table public.reminders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid null,
  event_id uuid null,
  -- Composite FK to certifications(id, user_id) added in Phase 4 (0010_career) per ADR-02.
  certification_id uuid null,
  remind_at timestamptz not null,
  channel text not null default 'in_app'
    constraint reminders_channel_check check (channel in ('in_app', 'push', 'email')),
  status text not null default 'pending'
    constraint reminders_status_check check (status in ('pending', 'sent', 'dismissed', 'failed')),
  sent_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reminders_id_user_unique unique (id, user_id),
  constraint reminders_single_target check (num_nonnulls(task_id, event_id, certification_id) = 1),
  constraint reminders_task_fk foreign key (task_id, user_id)
    references public.tasks(id, user_id) on delete cascade,
  constraint reminders_event_fk foreign key (event_id, user_id)
    references public.calendar_events(id, user_id) on delete cascade
);

create index reminders_pending_due_idx on public.reminders (remind_at) where status = 'pending';
create index reminders_user_task_idx on public.reminders (user_id, task_id) where task_id is not null;
create index reminders_user_event_idx on public.reminders (user_id, event_id) where event_id is not null;

create trigger reminders_set_updated_at
  before update on public.reminders
  for each row execute function private.set_updated_at();

alter table public.reminders enable row level security;
alter table public.reminders force row level security;

revoke all on public.reminders from public, anon, authenticated;
grant select, insert, update, delete on public.reminders to authenticated;

create policy "reminders_select_own" on public.reminders for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "reminders_insert_own" on public.reminders for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "reminders_update_own" on public.reminders for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "reminders_delete_own" on public.reminders for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- notifications (system-inserted only; users may select, update read_at, delete per ADR-13)
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null
    constraint notifications_kind_len check (char_length(btrim(kind)) between 1 and 40),
  title text not null
    constraint notifications_title_len check (char_length(btrim(title)) between 1 and 120),
  body text not null default ''
    constraint notifications_body_len check (char_length(body) <= 500),
  link_path text null
    constraint notifications_link_path_safe check (
      link_path is null or (link_path like '/%' and link_path not like '//%' and char_length(link_path) <= 250)
    ),
  read_at timestamptz null,
  created_at timestamptz not null default now(),
  constraint notifications_id_user_unique unique (id, user_id)
);

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_user_unread_idx on public.notifications (user_id) where read_at is null;

alter table public.notifications enable row level security;
alter table public.notifications force row level security;

revoke all on public.notifications from public, anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "notifications_select_own" on public.notifications for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "notifications_update_own" on public.notifications for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "notifications_delete_own" on public.notifications for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- focus_sessions
-- ---------------------------------------------------------------------------
create table public.focus_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid null,
  started_at timestamptz not null default now(),
  ended_at timestamptz null,
  planned_minutes smallint not null default 25
    constraint focus_sessions_planned_range check (planned_minutes between 1 and 240),
  actual_seconds integer not null default 0
    constraint focus_sessions_actual_nonneg check (actual_seconds >= 0),
  status text not null default 'in_progress'
    constraint focus_sessions_status_check check (status in ('in_progress', 'completed', 'abandoned')),
  note text not null default ''
    constraint focus_sessions_note_len check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint focus_sessions_id_user_unique unique (id, user_id),
  constraint focus_sessions_task_fk foreign key (task_id, user_id)
    references public.tasks(id, user_id) on delete set null (task_id)
);

create index focus_sessions_user_started_idx on public.focus_sessions (user_id, started_at desc);

create trigger focus_sessions_set_updated_at
  before update on public.focus_sessions
  for each row execute function private.set_updated_at();

alter table public.focus_sessions enable row level security;
alter table public.focus_sessions force row level security;

revoke all on public.focus_sessions from public, anon, authenticated;
grant select, insert, update, delete on public.focus_sessions to authenticated;

create policy "focus_sessions_select_own" on public.focus_sessions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "focus_sessions_insert_own" on public.focus_sessions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "focus_sessions_update_own" on public.focus_sessions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "focus_sessions_delete_own" on public.focus_sessions for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- planning_reviews & planning_review_tasks (join table replacing uuid[] per F-26)
-- ---------------------------------------------------------------------------
create table public.planning_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  period text not null
    constraint planning_reviews_period_check check (period in ('day', 'week')),
  period_start date not null,
  notes text not null default ''
    constraint planning_reviews_notes_len check (char_length(notes) <= 20000),
  completed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint planning_reviews_id_user_unique unique (id, user_id),
  constraint planning_reviews_user_period_unique unique (user_id, period, period_start)
);

create trigger planning_reviews_set_updated_at
  before update on public.planning_reviews
  for each row execute function private.set_updated_at();

alter table public.planning_reviews enable row level security;
alter table public.planning_reviews force row level security;

revoke all on public.planning_reviews from public, anon, authenticated;
grant select, insert, update, delete on public.planning_reviews to authenticated;

create policy "planning_reviews_select_own" on public.planning_reviews for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "planning_reviews_insert_own" on public.planning_reviews for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "planning_reviews_update_own" on public.planning_reviews for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "planning_reviews_delete_own" on public.planning_reviews for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.planning_review_tasks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  review_id uuid not null,
  task_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (review_id, task_id),
  constraint planning_review_tasks_review_fk foreign key (review_id, user_id)
    references public.planning_reviews(id, user_id) on delete cascade,
  constraint planning_review_tasks_task_fk foreign key (task_id, user_id)
    references public.tasks(id, user_id) on delete cascade
);

create index planning_review_tasks_user_review_idx on public.planning_review_tasks (user_id, review_id);

alter table public.planning_review_tasks enable row level security;
alter table public.planning_review_tasks force row level security;

revoke all on public.planning_review_tasks from public, anon, authenticated;
grant select, insert, delete on public.planning_review_tasks to authenticated;

create policy "planning_review_tasks_select_own" on public.planning_review_tasks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "planning_review_tasks_insert_own" on public.planning_review_tasks for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "planning_review_tasks_delete_own" on public.planning_review_tasks for delete to authenticated
  using ((select auth.uid()) = user_id);
