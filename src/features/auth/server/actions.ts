'use server';

import crypto from 'node:crypto';
import { redirect } from 'next/navigation';
import { PRIVACY_VERSION, TERMS_VERSION } from '@/config/legal';
import { defineAction } from '@/lib/actions/define-action';
import { sanitizeNextPath } from '@/lib/auth/redirects';
import { todayLocal } from '@/lib/dates';
import { getPublicEnv, isSupabaseConfigured } from '@/lib/env';
import { mapDatabaseError, OrbitError, type ActionResult } from '@/lib/errors';
import { logger } from '@/lib/logger';
import { enforceRateLimit } from '@/lib/rate-limit';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  acceptConsentsSchema,
  forgotPasswordSchema,
  onboardingSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
} from '@/features/auth/schemas';

function configMissingResult(): ActionResult<never> {
  return {
    ok: false,
    error: {
      code: 'CONFIG_ERROR',
      message:
        'Supabase is not configured yet. Copy .env.example to .env.local and add your orbit-dev project keys.',
      requestId: crypto.randomUUID(),
    },
  };
}

export async function signUpAction(rawInput: unknown): Promise<ActionResult<{ email: string }>> {
  const requestId = crypto.randomUUID();
  if (!isSupabaseConfigured()) return configMissingResult();

  const parsed = signUpSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const k = issue.path.join('.') || '_form';
      fieldErrors[k] = [...(fieldErrors[k] ?? []), issue.message];
    }
    return {
      ok: false,
      error: { code: 'VALIDATION', message: 'Please check the highlighted fields.', fieldErrors, requestId },
    };
  }

  try {
    await enforceRateLimit({
      key: `auth:signup:${parsed.data.email.toLowerCase()}`,
      max: 5,
      windowSec: 300,
    });

    const supabase = await createSupabaseServerClient();
    const { NEXT_PUBLIC_SITE_URL } = getPublicEnv();

    const { error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: `${NEXT_PUBLIC_SITE_URL}/auth/confirm`,
        data: {
          display_name: parsed.data.displayName,
          age_confirmed: true,
          terms_version: TERMS_VERSION,
          privacy_version: PRIVACY_VERSION,
        },
      },
    });

    if (error) {
      logger.warn({ action: 'auth.signup', requestId, outcome: 'auth_error' });
      return {
        ok: false,
        error: {
          code: 'VALIDATION',
          message: error.message || 'Unable to create account. Please try again.',
          requestId,
        },
      };
    }

    return { ok: true, data: { email: parsed.data.email } };
  } catch (err) {
    const mapped = mapDatabaseError(err);
    return {
      ok: false,
      error: { code: mapped.code, message: mapped.message, requestId },
    };
  }
}

export async function signInAction(rawInput: unknown): Promise<ActionResult<{ redirectTo: string }>> {
  const requestId = crypto.randomUUID();
  if (!isSupabaseConfigured()) return configMissingResult();

  const parsed = signInSchema.safeParse(rawInput);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const k = issue.path.join('.') || '_form';
      fieldErrors[k] = [...(fieldErrors[k] ?? []), issue.message];
    }
    return {
      ok: false,
      error: { code: 'VALIDATION', message: 'Please enter your email and password.', fieldErrors, requestId },
    };
  }

  try {
    await enforceRateLimit({
      key: `auth:signin:${parsed.data.email.toLowerCase()}`,
      max: 10,
      windowSec: 300,
    });

    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error) {
      // Generic message prevents user enumeration (AUTH-03).
      return {
        ok: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Invalid email or password, or your email has not been verified yet.',
          requestId,
        },
      };
    }

    return {
      ok: true,
      data: { redirectTo: sanitizeNextPath(parsed.data.next, '/dashboard') },
    };
  } catch (err) {
    const mapped = mapDatabaseError(err);
    return {
      ok: false,
      error: { code: mapped.code, message: mapped.message, requestId },
    };
  }
}

export async function signOutAction(): Promise<void> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  redirect('/login');
}

export async function requestPasswordResetAction(
  rawInput: unknown,
): Promise<ActionResult<{ sent: true }>> {
  const requestId = crypto.randomUUID();
  if (!isSupabaseConfigured()) return configMissingResult();

  const parsed = forgotPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION',
        message: 'Please enter a valid email address.',
        fieldErrors: { email: ['Please enter a valid email address.'] },
        requestId,
      },
    };
  }

  try {
    await enforceRateLimit({
      key: `auth:reset:${parsed.data.email.toLowerCase()}`,
      max: 5,
      windowSec: 600,
    });

    const supabase = await createSupabaseServerClient();
    const { NEXT_PUBLIC_SITE_URL } = getPublicEnv();
    await supabase.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${NEXT_PUBLIC_SITE_URL}/auth/confirm?next=/reset-password`,
    });

    // Always return identical success response to prevent account enumeration (AUTH-04).
    return { ok: true, data: { sent: true } };
  } catch (err) {
    const mapped = mapDatabaseError(err);
    return {
      ok: false,
      error: { code: mapped.code, message: mapped.message, requestId },
    };
  }
}

export async function updatePasswordAction(
  rawInput: unknown,
): Promise<ActionResult<{ updated: true }>> {
  const requestId = crypto.randomUUID();
  if (!isSupabaseConfigured()) return configMissingResult();

  const parsed = resetPasswordSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: 'VALIDATION',
        message: parsed.error.issues[0]?.message ?? 'Invalid password.',
        fieldErrors: { password: [parsed.error.issues[0]?.message ?? 'Invalid password.'] },
        requestId,
      },
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      throw new OrbitError('UNAUTHENTICATED', 'Your reset link has expired. Please request a new one.');
    }

    const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
    if (error) {
      return {
        ok: false,
        error: { code: 'VALIDATION', message: error.message, requestId },
      };
    }

    // Revoke all other active sessions after password change (AUTH-04).
    await supabase.auth.signOut({ scope: 'others' });

    return { ok: true, data: { updated: true } };
  } catch (err) {
    const mapped = mapDatabaseError(err);
    return { ok: false, error: { code: mapped.code, message: mapped.message, requestId } };
  }
}

export const acceptConsentsAction = defineAction({
  name: 'auth.acceptConsents',
  schema: acceptConsentsSchema,
  allowMissingConsent: true,
  revalidatePaths: ['/dashboard', '/onboarding', '/onboarding/consent'],
  handler: async ({ ctx }) => {
    const { error } = await ctx.supabase.rpc('accept_terms', {
      p_age_confirmed: true,
      p_terms_version: TERMS_VERSION,
      p_privacy_version: PRIVACY_VERSION,
    });
    if (error) throw mapDatabaseError(error);
    return { accepted: true };
  },
});

export const completeOnboardingAction = defineAction({
  name: 'auth.completeOnboarding',
  schema: onboardingSchema,
  revalidatePaths: ['/dashboard', '/settings/profile', '/finance', '/finance/accounts'],
  handler: async ({ input, ctx }) => {
    const layout = input.enabledModules.map((moduleId, idx) => ({
      widget: moduleId,
      visible: true,
      order: idx,
    }));

    let defaultAccountId: string | null = null;
    if (input.firstAccount) {
      const openDate = todayLocal(input.timezone, ctx.now);
      const { data: createdAcc, error: accErr } = await ctx.supabase
        .from('finance_accounts')
        .insert({
          user_id: ctx.user.id,
          name: input.firstAccount.name,
          type: input.firstAccount.type,
          currency: input.defaultCurrency,
          opening_balance: input.firstAccount.openingBalance,
          opening_balance_date: openDate,
        })
        .select('id')
        .single();
      if (accErr && accErr.code !== '23505') throw mapDatabaseError(accErr);
      defaultAccountId = createdAcc?.id ?? null;
    }

    const [profileRes, settingsRes] = await Promise.all([
      ctx.supabase
        .from('profiles')
        .update({
          display_name: input.displayName,
          timezone: input.timezone,
          default_currency: input.defaultCurrency,
          onboarding_completed_at: ctx.now.toISOString(),
        })
        .eq('id', ctx.user.id),
      ctx.supabase
        .from('user_settings')
        .update({
          dashboard_layout: layout,
          ...(defaultAccountId ? { default_account_id: defaultAccountId } : {}),
        })
        .eq('user_id', ctx.user.id),
    ]);

    if (profileRes.error) throw mapDatabaseError(profileRes.error);
    if (settingsRes.error) throw mapDatabaseError(settingsRes.error);

    return { completed: true };
  },
});

/**
 * Initiates server-side Google OAuth PKCE flow (AUTH-09, ADR-03, ADR-05).
 * Returns the provider authorization URL; callback sets httpOnly cookies and
 * routes new OAuth users through the mandatory `/onboarding/consent` gate.
 */
export async function signInWithGoogleAction(
  nextPath?: string,
): Promise<ActionResult<{ url: string }>> {
  const requestId = crypto.randomUUID();
  if (!isSupabaseConfigured()) return configMissingResult();

  if (process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED !== 'true') {
    return {
      ok: false,
      error: {
        code: 'CONFIG_ERROR',
        message: 'Google sign-in is not enabled on this environment yet.',
        requestId,
      },
    };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { NEXT_PUBLIC_SITE_URL } = getPublicEnv();
    const safeNext = sanitizeNextPath(nextPath, '/dashboard');
    const callbackUrl = `${NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '')}/auth/callback?next=${encodeURIComponent(safeNext)}`;

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: callbackUrl,
      },
    });

    if (error || !data.url) {
      return {
        ok: false,
        error: {
          code: 'INTERNAL',
          message: error?.message || 'Unable to start Google sign-in right now.',
          requestId,
        },
      };
    }

    return { ok: true, data: { url: data.url } };
  } catch (err) {
    const mapped = mapDatabaseError(err);
    return {
      ok: false,
      error: { code: mapped.code, message: mapped.message, requestId },
    };
  }
}
