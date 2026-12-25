-- 0002_identity.sql
-- Phase 1: profiles, user_settings, OAuth-safe auth.users signup bootstrap (ADR-05),
-- versioned consent RPC (accept_terms), and strict RLS + column grants (ADR-13).
-- Note (ADR-02): default_account_id FK to finance_accounts and default finance_categories
-- seeding/backfill are added in Phase 3 (0008_finance).

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'User'
    constraint profiles_display_name_len check (char_length(btrim(display_name)) between 1 and 80),
  avatar_path text null
    constraint profiles_avatar_path_len check (avatar_path is null or char_length(avatar_path) between 1 and 300),
  timezone text not null default 'Asia/Kolkata',
  locale text not null default 'en-IN'
    constraint profiles_locale_len check (char_length(locale) between 2 and 20),
  default_currency char(3) not null default 'INR'
    constraint profiles_currency_iso check (default_currency ~ '^[A-Z]{3}$'),
  week_start smallint not null default 1
    constraint profiles_week_start_range check (week_start between 1 and 7),
  -- Nullable initially for OAuth signups; enforced by server-side /onboarding/consent gate (ADR-05).
  age_confirmed_at timestamptz null,
  terms_accepted_at timestamptz null,
  terms_version text null
    constraint profiles_terms_version_len check (terms_version is null or char_length(terms_version) between 1 and 32),
  privacy_accepted_at timestamptz null,
  privacy_version text null
    constraint profiles_privacy_version_len check (privacy_version is null or char_length(privacy_version) between 1 and 32),
  onboarding_completed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_terms_pair check ((terms_accepted_at is null) = (terms_version is null)),
  constraint profiles_privacy_pair check ((privacy_accepted_at is null) = (privacy_version is null))
);

create trigger profiles_assert_valid_timezone
  before insert or update of timezone on public.profiles
  for each row execute function private.assert_valid_timezone();

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
-- Consent columns (age_confirmed_at, terms_*, privacy_*) are privileged and updated ONLY via accept_terms().
grant update (
  display_name,
  avatar_path,
  timezone,
  locale,
  default_currency,
  week_start,
  onboarding_completed_at
) on public.profiles to authenticated;

create policy "profiles_select_own"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create policy "profiles_update_own"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- ---------------------------------------------------------------------------
-- user_settings (1:1 with profiles)
-- ---------------------------------------------------------------------------
create table public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme public.theme_pref not null default 'system',
  dashboard_layout jsonb not null default '[]'::jsonb
    constraint user_settings_dashboard_layout_array check (jsonb_typeof(dashboard_layout) = 'array'),
  hide_journal_previews boolean not null default false,
  include_journal_in_search boolean not null default false,
  notification_prefs jsonb not null default '{"in_app":true,"push":false,"email":false}'::jsonb
    constraint user_settings_notification_prefs_obj check (jsonb_typeof(notification_prefs) = 'object'),
  ai_consented_at timestamptz null,
  ai_access_finance boolean not null default true,
  ai_access_planner boolean not null default true,
  ai_access_growth boolean not null default true,
  ai_access_career boolean not null default true,
  ai_access_notes boolean not null default false,
  ai_access_documents boolean not null default false,
  ai_access_journal boolean not null default false,
  ai_history_enabled boolean not null default true,
  ai_memory_enabled boolean not null default false,
  analytics_consent boolean not null default false,
  -- Composite FK to finance_accounts added in Phase 3 (0008_finance) per ADR-02.
  default_account_id uuid null,
  updated_at timestamptz not null default now()
);

create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function private.set_updated_at();

alter table public.user_settings enable row level security;
alter table public.user_settings force row level security;

revoke all on public.user_settings from public, anon, authenticated;
grant select, update on public.user_settings to authenticated;

create policy "user_settings_select_own"
  on public.user_settings
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "user_settings_update_own"
  on public.user_settings
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Signup bootstrap trigger on auth.users (OAuth-safe per ADR-05)
-- ---------------------------------------------------------------------------
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_raw_name text := btrim(coalesce(
    v_meta ->> 'display_name',
    v_meta ->> 'full_name',
    v_meta ->> 'name',
    split_part(coalesce(new.email, 'User'), '@', 1),
    'User'
  ));
  v_display_name text := left(case when char_length(v_raw_name) > 0 then v_raw_name else 'User' end, 80);
  v_age_confirmed boolean := coalesce((v_meta ->> 'age_confirmed')::boolean, false);
  v_terms_version text := nullif(btrim(coalesce(v_meta ->> 'terms_version', '')), '');
  v_privacy_version text := nullif(btrim(coalesce(v_meta ->> 'privacy_version', '')), '');
  v_now timestamptz := now();
begin
  insert into public.profiles (
    id,
    display_name,
    age_confirmed_at,
    terms_accepted_at,
    terms_version,
    privacy_accepted_at,
    privacy_version
  ) values (
    new.id,
    v_display_name,
    case when v_age_confirmed then v_now else null end,
    case when v_terms_version is not null then v_now else null end,
    case when v_terms_version is not null then left(v_terms_version, 32) else null end,
    case when v_privacy_version is not null then v_now else null end,
    case when v_privacy_version is not null then left(v_privacy_version, 32) else null end
  );

  insert into public.user_settings (user_id)
  values (new.id);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------------
-- Privileged consent acceptance RPC (ADR-05)
-- ---------------------------------------------------------------------------
create or replace function public.accept_terms(
  p_age_confirmed boolean,
  p_terms_version text,
  p_privacy_version text
)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_terms text := nullif(btrim(coalesce(p_terms_version, '')), '');
  v_privacy text := nullif(btrim(coalesce(p_privacy_version, '')), '');
  v_row public.profiles;
begin
  if v_uid is null then
    raise exception 'unauthenticated' using errcode = '28000';
  end if;

  if p_age_confirmed is distinct from true then
    raise exception 'age_confirmation_required' using errcode = '23514';
  end if;

  if v_terms is null or char_length(v_terms) > 32 then
    raise exception 'invalid_terms_version' using errcode = '23514';
  end if;

  if v_privacy is null or char_length(v_privacy) > 32 then
    raise exception 'invalid_privacy_version' using errcode = '23514';
  end if;

  update public.profiles
  set
    age_confirmed_at = coalesce(age_confirmed_at, now()),
    terms_accepted_at = now(),
    terms_version = v_terms,
    privacy_accepted_at = now(),
    privacy_version = v_privacy
  where id = v_uid
  returning * into v_row;

  if not found then
    raise exception 'profile_not_found' using errcode = 'P0002';
  end if;

  return v_row;
end;
$$;

revoke all on function public.accept_terms(boolean, text, text) from public, anon;
grant execute on function public.accept_terms(boolean, text, text) to authenticated;
