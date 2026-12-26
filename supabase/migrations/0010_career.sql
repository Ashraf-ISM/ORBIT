-- 0010_career.sql
-- Phase 4: Career & Skills — skills, skill_logs (last_practiced_on trigger),
-- projects, project_milestones, project_skills, project_attachments,
-- certifications, interview_records.
-- Applies ADR-02 deferred FKs (tasks.project_id -> projects, goal_milestones.skill_id -> skills,
-- reminders.certification_id -> certifications) and extends private.dispatch_reminders().
-- Reference: docs/database/07-database-schema.md §5.6, §8, §9.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'skill_category' and typnamespace = 'public'::regnamespace) then
    create type public.skill_category as enum ('technical', 'soft', 'language', 'domain', 'tool', 'other');
  end if;

  if not exists (select 1 from pg_type where typname = 'project_status' and typnamespace = 'public'::regnamespace) then
    create type public.project_status as enum ('planned', 'active', 'on_hold', 'completed', 'cancelled');
  end if;

  if not exists (select 1 from pg_type where typname = 'interview_stage' and typnamespace = 'public'::regnamespace) then
    create type public.interview_stage as enum (
      'applied', 'screening', 'interviewing', 'offer', 'rejected', 'withdrawn', 'accepted'
    );
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- skills & skill_logs
-- ---------------------------------------------------------------------------
create table public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    constraint skills_name_len check (char_length(btrim(name)) between 1 and 80),
  category public.skill_category not null default 'technical',
  current_level smallint not null default 1
    constraint skills_current_level_range check (current_level between 1 and 5),
  target_level smallint not null default 3
    constraint skills_target_level_range check (target_level between 1 and 5),
  notes_md text not null default ''
    constraint skills_notes_len check (char_length(notes_md) <= 20000),
  last_practiced_on date null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(notes_md, ''))
  ) stored,
  constraint skills_id_user_unique unique (id, user_id)
);

create unique index skills_user_lower_name_idx on public.skills (user_id, lower(name));
create index skills_user_category_idx on public.skills (user_id, category);
create index skills_fts_idx on public.skills using gin (fts);

create trigger skills_set_updated_at
  before update on public.skills
  for each row execute function private.set_updated_at();

alter table public.skills enable row level security;
alter table public.skills force row level security;
revoke all on public.skills from public, anon, authenticated;
grant select, insert, update, delete on public.skills to authenticated;

create policy "skills_select_own" on public.skills for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "skills_insert_own" on public.skills for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "skills_update_own" on public.skills for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "skills_delete_own" on public.skills for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.skill_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  skill_id uuid not null,
  practiced_on date not null default current_date,
  minutes smallint not null default 30
    constraint skill_logs_minutes_range check (minutes between 1 and 1440),
  note text not null default ''
    constraint skill_logs_note_len check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint skill_logs_id_user_unique unique (id, user_id),
  constraint skill_logs_skill_fk foreign key (skill_id, user_id)
    references public.skills(id, user_id) on delete cascade
);

create index skill_logs_skill_date_idx on public.skill_logs (user_id, skill_id, practiced_on desc);
create index skill_logs_user_date_idx on public.skill_logs (user_id, practiced_on desc);

create or replace function private.sync_skill_last_practiced()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_skill_id uuid := coalesce(new.skill_id, old.skill_id);
  v_user_id uuid := coalesce(new.user_id, old.user_id);
  v_latest date;
begin
  select max(practiced_on) into v_latest
  from public.skill_logs
  where skill_id = v_skill_id and user_id = v_user_id;

  update public.skills
  set last_practiced_on = v_latest
  where id = v_skill_id and user_id = v_user_id;

  return null;
end;
$$;

create trigger skill_logs_sync_last_practiced
  after insert or update of practiced_on or delete on public.skill_logs
  for each row execute function private.sync_skill_last_practiced();

create trigger skill_logs_set_updated_at
  before update on public.skill_logs
  for each row execute function private.set_updated_at();

alter table public.skill_logs enable row level security;
alter table public.skill_logs force row level security;
revoke all on public.skill_logs from public, anon, authenticated;
grant select, insert, update, delete on public.skill_logs to authenticated;

create policy "skill_logs_select_own" on public.skill_logs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "skill_logs_insert_own" on public.skill_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "skill_logs_update_own" on public.skill_logs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "skill_logs_delete_own" on public.skill_logs for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Deferred FK on goal_milestones.skill_id (ADR-02, CAR-05).
alter table public.goal_milestones
  add constraint goal_milestones_skill_fk
  foreign key (skill_id, user_id)
  references public.skills(id, user_id)
  on delete set null (skill_id);

-- ---------------------------------------------------------------------------
-- projects, project_milestones, project_skills, project_attachments
-- ---------------------------------------------------------------------------
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    constraint projects_name_len check (char_length(btrim(name)) between 1 and 120),
  description_md text not null default ''
    constraint projects_desc_len check (char_length(description_md) <= 20000),
  status public.project_status not null default 'active',
  start_date date null,
  target_date date null,
  completed_on date null,
  progress_mode text not null default 'milestones'
    constraint projects_progress_mode_check check (progress_mode in ('milestones', 'tasks', 'manual')),
  manual_progress smallint not null default 0
    constraint projects_manual_progress_range check (manual_progress between 0 and 100),
  is_portfolio boolean not null default false,
  portfolio_url text null
    constraint projects_portfolio_url_https check (
      portfolio_url is null or (portfolio_url ~ '^https://' and char_length(portfolio_url) <= 500)
    ),
  repository_url text null
    constraint projects_repo_url_https check (
      repository_url is null or (repository_url ~ '^https://' and char_length(repository_url) <= 500)
    ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(description_md, ''))
  ) stored,
  constraint projects_id_user_unique unique (id, user_id)
);

create index projects_user_status_idx on public.projects (user_id, status, updated_at desc);
create index projects_user_portfolio_idx on public.projects (user_id) where is_portfolio;
create index projects_fts_idx on public.projects using gin (fts);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function private.set_updated_at();

alter table public.projects enable row level security;
alter table public.projects force row level security;
revoke all on public.projects from public, anon, authenticated;
grant select, insert, update, delete on public.projects to authenticated;

create policy "projects_select_own" on public.projects for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "projects_insert_own" on public.projects for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "projects_update_own" on public.projects for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "projects_delete_own" on public.projects for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Deferred FK on tasks.project_id (ADR-02).
alter table public.tasks
  add constraint tasks_project_fk
  foreign key (project_id, user_id)
  references public.projects(id, user_id)
  on delete set null (project_id);

create table public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null,
  title text not null
    constraint project_milestones_title_len check (char_length(btrim(title)) between 1 and 200),
  due_date date null,
  completed_at timestamptz null,
  sort_key text collate "C" not null default 'a0',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_milestones_id_user_unique unique (id, user_id),
  constraint project_milestones_project_fk foreign key (project_id, user_id)
    references public.projects(id, user_id) on delete cascade
);

create index project_milestones_project_sort_idx
  on public.project_milestones (user_id, project_id, sort_key);

create trigger project_milestones_set_updated_at
  before update on public.project_milestones
  for each row execute function private.set_updated_at();

alter table public.project_milestones enable row level security;
alter table public.project_milestones force row level security;
revoke all on public.project_milestones from public, anon, authenticated;
grant select, insert, update, delete on public.project_milestones to authenticated;

create policy "project_milestones_select_own" on public.project_milestones for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "project_milestones_insert_own" on public.project_milestones for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "project_milestones_update_own" on public.project_milestones for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "project_milestones_delete_own" on public.project_milestones for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.project_skills (
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null,
  skill_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (project_id, skill_id),
  constraint project_skills_project_fk foreign key (project_id, user_id)
    references public.projects(id, user_id) on delete cascade,
  constraint project_skills_skill_fk foreign key (skill_id, user_id)
    references public.skills(id, user_id) on delete cascade
);

create index project_skills_user_project_idx on public.project_skills (user_id, project_id);

alter table public.project_skills enable row level security;
alter table public.project_skills force row level security;
revoke all on public.project_skills from public, anon, authenticated;
grant select, insert, delete on public.project_skills to authenticated;

create policy "project_skills_select_own" on public.project_skills for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "project_skills_insert_own" on public.project_skills for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "project_skills_delete_own" on public.project_skills for delete to authenticated
  using ((select auth.uid()) = user_id);

create table public.project_attachments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  project_id uuid not null,
  document_id uuid not null,
  created_at timestamptz not null default now(),
  constraint project_attachments_id_user_unique unique (id, user_id),
  constraint project_attachments_pair_unique unique (project_id, document_id),
  constraint project_attachments_project_fk foreign key (project_id, user_id)
    references public.projects(id, user_id) on delete cascade,
  constraint project_attachments_doc_fk foreign key (document_id, user_id)
    references public.documents(id, user_id) on delete cascade
);

create index project_attachments_project_idx on public.project_attachments (user_id, project_id);

alter table public.project_attachments enable row level security;
alter table public.project_attachments force row level security;
revoke all on public.project_attachments from public, anon, authenticated;
grant select, insert, delete on public.project_attachments to authenticated;

create policy "project_attachments_select_own" on public.project_attachments for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "project_attachments_insert_own" on public.project_attachments for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "project_attachments_delete_own" on public.project_attachments for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- certifications (CAR-03)
-- ---------------------------------------------------------------------------
create table public.certifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null
    constraint certifications_name_len check (char_length(btrim(name)) between 1 and 160),
  issuer text not null
    constraint certifications_issuer_len check (char_length(btrim(issuer)) between 1 and 120),
  issued_on date not null,
  expires_on date null,
  credential_id text null
    constraint certifications_cred_id_len check (credential_id is null or char_length(credential_id) <= 120),
  credential_url text null
    constraint certifications_cred_url_https check (
      credential_url is null or (credential_url ~ '^https://' and char_length(credential_url) <= 500)
    ),
  document_id uuid null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint certifications_id_user_unique unique (id, user_id),
  constraint certifications_expiry_order check (expires_on is null or expires_on >= issued_on),
  constraint certifications_doc_fk foreign key (document_id, user_id)
    references public.documents(id, user_id) on delete set null (document_id)
);

create index certifications_user_expires_idx on public.certifications (user_id, expires_on asc nulls last);

create trigger certifications_set_updated_at
  before update on public.certifications
  for each row execute function private.set_updated_at();

alter table public.certifications enable row level security;
alter table public.certifications force row level security;
revoke all on public.certifications from public, anon, authenticated;
grant select, insert, update, delete on public.certifications to authenticated;

create policy "certifications_select_own" on public.certifications for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "certifications_insert_own" on public.certifications for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "certifications_update_own" on public.certifications for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "certifications_delete_own" on public.certifications for delete to authenticated
  using ((select auth.uid()) = user_id);

-- Deferred FK on reminders.certification_id (ADR-02, CAR-03).
alter table public.reminders
  add constraint reminders_certification_fk
  foreign key (certification_id, user_id)
  references public.certifications(id, user_id)
  on delete cascade;

-- ---------------------------------------------------------------------------
-- interview_records (CAR-04)
-- ---------------------------------------------------------------------------
create table public.interview_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  company text not null
    constraint interview_records_company_len check (char_length(btrim(company)) between 1 and 120),
  role_title text not null
    constraint interview_records_role_len check (char_length(btrim(role_title)) between 1 and 120),
  stage public.interview_stage not null default 'applied',
  applied_on date not null default current_date,
  next_step_at timestamptz null,
  job_url text null
    constraint interview_records_job_url_https check (
      job_url is null or (job_url ~ '^https://' and char_length(job_url) <= 500)
    ),
  notes_md text not null default ''
    constraint interview_records_notes_len check (char_length(notes_md) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  fts tsvector generated always as (
    to_tsvector('simple', coalesce(company, '') || ' ' || coalesce(role_title, '') || ' ' || coalesce(notes_md, ''))
  ) stored,
  constraint interview_records_id_user_unique unique (id, user_id)
);

create index interview_records_user_stage_idx on public.interview_records (user_id, stage, applied_on desc);
create index interview_records_user_next_idx on public.interview_records (user_id, next_step_at) where next_step_at is not null;
create index interview_records_fts_idx on public.interview_records using gin (fts);

create trigger interview_records_set_updated_at
  before update on public.interview_records
  for each row execute function private.set_updated_at();

alter table public.interview_records enable row level security;
alter table public.interview_records force row level security;
revoke all on public.interview_records from public, anon, authenticated;
grant select, insert, update, delete on public.interview_records to authenticated;

create policy "interview_records_select_own" on public.interview_records for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "interview_records_insert_own" on public.interview_records for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "interview_records_update_own" on public.interview_records for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "interview_records_delete_own" on public.interview_records for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Extend private.dispatch_reminders() to also handle certification expiry reminders (CAR-03)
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
  -- 1. Task, Event, and Certification due reminders
  for v_rec in
    select
      r.id as reminder_id,
      r.user_id,
      r.task_id,
      r.event_id,
      r.certification_id,
      t.title as task_title,
      e.title as event_title,
      c.name as cert_name,
      c.expires_on as cert_expires_on,
      coalesce((s.notification_prefs ->> 'in_app')::boolean, true) as in_app_enabled
    from public.reminders r
    left join public.tasks t on t.id = r.task_id and t.user_id = r.user_id
    left join public.calendar_events e on e.id = r.event_id and e.user_id = r.user_id
    left join public.certifications c on c.id = r.certification_id and c.user_id = r.user_id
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
      elsif v_rec.certification_id is not null and v_rec.cert_name is not null then
        insert into public.notifications (user_id, kind, title, body, link_path)
        values (
          v_rec.user_id,
          'certification_expiry',
          left('Certification expiring soon: ' || v_rec.cert_name, 120),
          'Expires on ' || coalesce(v_rec.cert_expires_on::text, 'soon') || '. Plan your renewal in Career.',
          '/career/certifications'
        );
      end if;
    end if;

    update public.reminders
    set status = 'sent', sent_at = p_now
    where id = v_rec.reminder_id;

    v_dispatched := v_dispatched + 1;
  end loop;

  -- 2. Daily Habit reminders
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
