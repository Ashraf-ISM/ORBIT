-- 0004_growth.sql
-- Phase 2: Growth module — goals, goal_milestones, habits, habit_logs.
-- Ordered BEFORE 0005_planning so tasks.goal_id -> goals compiles directly (ADR-02).
-- Deferred FK: goal_milestones.skill_id -> skills added in Phase 4 (0010_career).
-- Reference: docs/database/07-database-schema.md §5.4, §6, §9.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'habit_schedule' and typnamespace = 'public'::regnamespace) then
    create type public.habit_schedule as enum ('daily', 'weekly_target', 'specific_days');
  end if;

  if not exists (select 1 from pg_type where typname = 'habit_log_status' and typnamespace = 'public'::regnamespace) then
    create type public.habit_log_status as enum ('done', 'skipped');
  end if;

  if not exists (select 1 from pg_type where typname = 'goal_status' and typnamespace = 'public'::regnamespace) then
    create type public.goal_status as enum ('active', 'completed', 'paused', 'archived');
  end if;

  if not exists (select 1 from pg_type where typname = 'progress_mode' and typnamespace = 'public'::regnamespace) then
    create type public.progress_mode as enum ('milestones', 'numeric', 'manual', 'tasks');
  end if;
end;
$$;

-- Helper: validates ISO weekdays array (1..7, non-empty, distinct).
create or replace function private.is_valid_weekdays(p_days smallint[])
returns boolean
language sql
immutable
strict
set search_path = ''
as $$
  select coalesce(cardinality(p_days), 0) between 1 and 7
    and not exists (
      select 1 from unnest(p_days) as d(val)
      where val is null or val < 1 or val > 7
    )
    and (select count(distinct val) from unnest(p_days) as d(val)) = cardinality(p_days);
$$;

grant execute on function private.is_valid_weekdays(smallint[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- goals
-- ---------------------------------------------------------------------------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null
    constraint goals_title_len check (char_length(btrim(title)) between 1 and 200),
  description text not null default ''
    constraint goals_description_len check (char_length(description) <= 5000),
  category text not null default 'personal'
    constraint goals_category_check check (
      category in ('personal', 'health', 'learning', 'career', 'finance', 'relationships', 'other')
    ),
  horizon text not null default 'short_term'
    constraint goals_horizon_check check (horizon in ('short_term', 'long_term')),
  target_date date null,
  status public.goal_status not null default 'active',
  progress_mode public.progress_mode not null default 'milestones',
  target_value numeric(14,4) null
    constraint goals_target_value_positive check (target_value is null or target_value > 0),
  current_value numeric(14,4) not null default 0
    constraint goals_current_value_nonneg check (current_value >= 0),
  unit text null
    constraint goals_unit_len check (unit is null or char_length(btrim(unit)) between 1 and 20),
  manual_progress smallint not null default 0
    constraint goals_manual_progress_range check (manual_progress between 0 and 100),
  reflection text not null default ''
    constraint goals_reflection_len check (char_length(reflection) <= 20000),
  completed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(description, ''))
  ) stored,
  constraint goals_id_user_unique unique (id, user_id),
  constraint goals_numeric_requires_target check (
    progress_mode <> 'numeric' or target_value is not null
  ),
  constraint goals_completed_at_sync check (
    (status = 'completed') = (completed_at is not null)
  )
);

create index goals_user_status_target_idx on public.goals (user_id, status, target_date);
create index goals_fts_idx on public.goals using gin (fts);

create trigger goals_set_updated_at
  before update on public.goals
  for each row execute function private.set_updated_at();

alter table public.goals enable row level security;
alter table public.goals force row level security;

revoke all on public.goals from public, anon, authenticated;
grant select, insert, update, delete on public.goals to authenticated;

create policy "goals_select_own" on public.goals for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "goals_insert_own" on public.goals for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "goals_update_own" on public.goals for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "goals_delete_own" on public.goals for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- goal_milestones
-- ---------------------------------------------------------------------------
create table public.goal_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  goal_id uuid not null,
  title text not null
    constraint goal_milestones_title_len check (char_length(btrim(title)) between 1 and 200),
  due_date date null,
  completed_at timestamptz null,
  sort_key text collate "C" not null default 'a0',
  -- Composite FK to skills(id, user_id) added in Phase 4 (0010_career) per ADR-02.
  skill_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint goal_milestones_id_user_unique unique (id, user_id),
  constraint goal_milestones_goal_fk foreign key (goal_id, user_id)
    references public.goals(id, user_id) on delete cascade
);

create index goal_milestones_goal_sort_idx on public.goal_milestones (user_id, goal_id, sort_key);

create trigger goal_milestones_set_updated_at
  before update on public.goal_milestones
  for each row execute function private.set_updated_at();

alter table public.goal_milestones enable row level security;
alter table public.goal_milestones force row level security;

revoke all on public.goal_milestones from public, anon, authenticated;
grant select, insert, update, delete on public.goal_milestones to authenticated;

create policy "goal_milestones_select_own" on public.goal_milestones for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "goal_milestones_insert_own" on public.goal_milestones for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "goal_milestones_update_own" on public.goal_milestones for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "goal_milestones_delete_own" on public.goal_milestones for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- habits
-- ---------------------------------------------------------------------------
create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    constraint habits_name_len check (char_length(btrim(name)) between 1 and 80),
  description text not null default ''
    constraint habits_description_len check (char_length(description) <= 1000),
  icon text not null default 'check-circle'
    constraint habits_icon_len check (char_length(icon) between 1 and 40),
  color text not null default 'chart-1'
    constraint habits_color_len check (char_length(color) between 1 and 32),
  schedule public.habit_schedule not null default 'daily',
  target_per_week smallint null
    constraint habits_target_per_week_range check (target_per_week is null or target_per_week between 1 and 7),
  days_of_week smallint[] null,
  target_count smallint not null default 1
    constraint habits_target_count_range check (target_count between 1 and 100),
  start_date date not null default current_date,
  reminder_time time null,
  last_reminded_on date null,
  goal_id uuid null,
  archived_at timestamptz null,
  sort_key text collate "C" not null default 'a0',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint habits_id_user_unique unique (id, user_id),
  constraint habits_goal_fk foreign key (goal_id, user_id)
    references public.goals(id, user_id) on delete set null (goal_id),
  constraint habits_schedule_params check (
    (schedule = 'daily' and target_per_week is null and days_of_week is null)
    or (schedule = 'weekly_target' and target_per_week is not null and days_of_week is null)
    or (schedule = 'specific_days' and target_per_week is null and days_of_week is not null and private.is_valid_weekdays(days_of_week))
  )
);

create index habits_user_active_sort_idx on public.habits (user_id, sort_key) where archived_at is null;
create index habits_user_goal_idx on public.habits (user_id, goal_id) where goal_id is not null;
create index habits_reminder_idx on public.habits (reminder_time) where archived_at is null and reminder_time is not null;

create trigger habits_set_updated_at
  before update on public.habits
  for each row execute function private.set_updated_at();

alter table public.habits enable row level security;
alter table public.habits force row level security;

revoke all on public.habits from public, anon, authenticated;
grant select, insert, update, delete on public.habits to authenticated;

create policy "habits_select_own" on public.habits for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "habits_insert_own" on public.habits for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "habits_update_own" on public.habits for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "habits_delete_own" on public.habits for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- habit_logs
-- ---------------------------------------------------------------------------
create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  habit_id uuid not null,
  log_date date not null,
  status public.habit_log_status not null default 'done',
  count smallint not null default 1
    constraint habit_logs_count_nonneg check (count >= 0),
  note text not null default ''
    constraint habit_logs_note_len check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint habit_logs_id_user_unique unique (id, user_id),
  constraint habit_logs_habit_date_unique unique (habit_id, log_date),
  constraint habit_logs_habit_fk foreign key (habit_id, user_id)
    references public.habits(id, user_id) on delete cascade
);

create index habit_logs_user_date_idx on public.habit_logs (user_id, log_date desc);
create index habit_logs_habit_date_idx on public.habit_logs (habit_id, log_date desc);

-- Enforce log_date >= habits.start_date and log_date <= local today (using owner's profile timezone).
create or replace function private.assert_valid_habit_log_date()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_start_date date;
  v_tz text;
  v_today date;
begin
  select h.start_date, p.timezone
  into v_start_date, v_tz
  from public.habits h
  join public.profiles p on p.id = h.user_id
  where h.id = new.habit_id and h.user_id = new.user_id;

  if v_start_date is null then
    raise exception 'habit_not_found' using errcode = '23503';
  end if;

  v_today := (now() at time zone coalesce(v_tz, 'Asia/Kolkata'))::date;

  if new.log_date < v_start_date then
    raise exception 'habit_log_before_start_date' using errcode = '23514';
  end if;

  if new.log_date > v_today then
    raise exception 'habit_log_in_future' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger habit_logs_assert_valid_date
  before insert or update of log_date, habit_id on public.habit_logs
  for each row execute function private.assert_valid_habit_log_date();

create trigger habit_logs_set_updated_at
  before update on public.habit_logs
  for each row execute function private.set_updated_at();

alter table public.habit_logs enable row level security;
alter table public.habit_logs force row level security;

revoke all on public.habit_logs from public, anon, authenticated;
grant select, insert, update, delete on public.habit_logs to authenticated;

create policy "habit_logs_select_own" on public.habit_logs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "habit_logs_insert_own" on public.habit_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "habit_logs_update_own" on public.habit_logs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "habit_logs_delete_own" on public.habit_logs for delete to authenticated
  using ((select auth.uid()) = user_id);
