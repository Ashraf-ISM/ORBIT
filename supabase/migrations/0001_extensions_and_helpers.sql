-- 0001_extensions_and_helpers.sql
-- Phase 1: Core extensions, private schema, reusable trigger/validation helpers, and Phase 1 enums.
-- Reference: docs/database/07-database-schema.md §1, §3, §9 (ADR-02).

create extension if not exists pgcrypto;

-- Private schema for internal tables, triggers, and service-role-only functions (not exposed by PostgREST).
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Standard updated_at trigger function.
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Validates that profiles.timezone is a real IANA timezone name from pg_timezone_names.
create or replace function private.assert_valid_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.timezone is null or not exists (
    select 1
    from pg_catalog.pg_timezone_names
    where name = new.timezone
  ) then
    raise exception 'Invalid IANA timezone: %', coalesce(new.timezone, '<null>')
      using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Reusable immutable tag validator (D-012): <= 20 tags, non-null, 1..40 chars, lowercase.
create or replace function private.is_valid_tags(p_tags text[])
returns boolean
language sql
immutable
strict
set search_path = ''
as $$
  select coalesce(cardinality(p_tags), 0) <= 20
    and not exists (
      select 1
      from unnest(p_tags) as t(val)
      where val is null
         or char_length(val) < 1
         or char_length(val) > 40
         or val <> lower(val)
    );
$$;

grant execute on function private.is_valid_tags(text[]) to authenticated, service_role;

-- Phase 1 enum types.
do $$
begin
  if not exists (select 1 from pg_type where typname = 'theme_pref' and typnamespace = 'public'::regnamespace) then
    create type public.theme_pref as enum ('light', 'dark', 'system');
  end if;

  if not exists (select 1 from pg_type where typname = 'subscription_status' and typnamespace = 'public'::regnamespace) then
    create type public.subscription_status as enum (
      'pending',
      'trialing',
      'active',
      'past_due',
      'cancelled',
      'expired'
    );
  end if;
end;
$$;
