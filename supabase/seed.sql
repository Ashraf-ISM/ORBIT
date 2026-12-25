-- supabase/seed.sql
-- LOCAL / CI DEVELOPMENT SEED ONLY — NEVER RUN IN STAGING OR PRODUCTION.
-- Creates two clearly labeled demo users (demo-a@orbit.local, demo-b@orbit.local)
-- for multi-user RLS isolation and E2E testing.

do $$
declare
  v_demo_a uuid := '00000000-0000-4000-8000-00000000000a';
  v_demo_b uuid := '00000000-0000-4000-8000-00000000000b';
begin
  -- Demo User A (consented, onboarding complete)
  if not exists (select 1 from auth.users where id = v_demo_a) then
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000',
      v_demo_a,
      'authenticated',
      'authenticated',
      'demo-a@orbit.local',
      crypt('OrbitDemoPass!2026', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"display_name":"Demo User A (Dev Only)","age_confirmed":true,"terms_version":"2026-12-v1","privacy_version":"2026-12-v1"}'::jsonb,
      now(),
      now()
    );
  end if;

  -- Demo User B (second user for cross-user RLS negative testing)
  if not exists (select 1 from auth.users where id = v_demo_b) then
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000',
      v_demo_b,
      'authenticated',
      'authenticated',
      'demo-b@orbit.local',
      crypt('OrbitDemoPass!2026', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"display_name":"Demo User B (Dev Only)","age_confirmed":true,"terms_version":"2026-12-v1","privacy_version":"2026-12-v1"}'::jsonb,
      now(),
      now()
    );
  end if;

  update public.profiles
  set onboarding_completed_at = coalesce(onboarding_completed_at, now())
  where id in (v_demo_a, v_demo_b);
end;
$$;
