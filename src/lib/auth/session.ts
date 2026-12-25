import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { isSupabaseConfigured } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';

export type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type UserSettingsRow = Database['public']['Tables']['user_settings']['Row'];

export interface SessionUser {
  id: string;
  email: string;
}

export interface WorkspaceContext {
  user: SessionUser;
  profile: ProfileRow;
  settings: UserSettingsRow;
  consentsComplete: boolean;
}

export function hasCompletedConsents(
  profile: Pick<ProfileRow, 'age_confirmed_at' | 'terms_accepted_at' | 'privacy_accepted_at'>,
): boolean {
  return Boolean(
    profile.age_confirmed_at && profile.terms_accepted_at && profile.privacy_accepted_at,
  );
}

/**
 * Per-request cached session lookup using local JWKS getClaims() when available,
 * falling back to getUser() (ADR-03).
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  if (!isSupabaseConfigured()) return null;

  const supabase = await createSupabaseServerClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const sub = claimsData?.claims?.sub;
  const email = typeof claimsData?.claims?.email === 'string' ? claimsData.claims.email : undefined;

  if (sub && email) {
    return { id: sub, email };
  }

  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return null;
  return {
    id: userData.user.id,
    email: userData.user.email ?? '',
  };
});

/**
 * Live Auth server verification for sensitive security mutations (password change, account deletion).
 */
export async function requireFreshAuthUser(): Promise<SessionUser> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    redirect('/login');
  }
  return { id: data.user.id, email: data.user.email ?? '' };
}

export const getWorkspaceContext = cache(async (): Promise<WorkspaceContext | null> => {
  const user = await getSessionUser();
  if (!user) return null;

  const supabase = await createSupabaseServerClient();
  const [profileRes, settingsRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', user.id).single(),
    supabase.from('user_settings').select('*').eq('user_id', user.id).single(),
  ]);

  if (profileRes.error || !profileRes.data || settingsRes.error || !settingsRes.data) {
    return null;
  }

  return {
    user,
    profile: profileRes.data,
    settings: settingsRes.data,
    consentsComplete: hasCompletedConsents(profileRes.data),
  };
});

/**
 * Guards every workspace Server Component.
 * Enforces both authentication and ADR-05 mandatory `/onboarding/consent` gate.
 */
export async function requireWorkspaceContext(options?: {
  allowMissingConsent?: boolean;
}): Promise<WorkspaceContext> {
  const ctx = await getWorkspaceContext();
  if (!ctx) {
    redirect('/login');
  }

  if (!options?.allowMissingConsent && !ctx.consentsComplete) {
    redirect('/onboarding/consent');
  }

  return ctx;
}
