import type { EmailOtpType } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { sanitizeNextPath } from '@/lib/auth/redirects';
import { isSupabaseConfigured } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const ALLOWED_OTP_TYPES = new Set<EmailOtpType>([
  'signup',
  'recovery',
  'email_change',
  'invite',
  'email',
]);

/**
 * Server-side email confirmation & recovery OTP handler (AUTH-02, ADR-03).
 * Exchanges token_hash server-side so auth tokens stay exclusively in httpOnly cookies.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get('token_hash');
  const rawType = searchParams.get('type') as EmailOtpType | null;
  const next = sanitizeNextPath(searchParams.get('next'), '/onboarding');

  const redirectTo = request.nextUrl.clone();
  redirectTo.search = '';

  if (!isSupabaseConfigured() || !tokenHash || !rawType || !ALLOWED_OTP_TYPES.has(rawType)) {
    redirectTo.pathname = '/login';
    redirectTo.searchParams.set('error', 'invalid_or_expired_link');
    return NextResponse.redirect(redirectTo);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    type: rawType,
    token_hash: tokenHash,
  });

  if (error) {
    redirectTo.pathname = '/login';
    redirectTo.searchParams.set('error', 'invalid_or_expired_link');
    return NextResponse.redirect(redirectTo);
  }

  redirectTo.pathname = next;
  return NextResponse.redirect(redirectTo);
}
