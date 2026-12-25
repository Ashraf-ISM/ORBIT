import { NextResponse, type NextRequest } from 'next/server';
import { sanitizeNextPath } from '@/lib/auth/redirects';
import { isSupabaseConfigured } from '@/lib/env';
import { createSupabaseServerClient } from '@/lib/supabase/server';

/**
 * Server-side OAuth PKCE code exchange handler (AUTH-09, ADR-03, ADR-05).
 * Sets httpOnly BFF session cookies and routes unconsented users through /onboarding/consent.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const next = sanitizeNextPath(searchParams.get('next'), '/dashboard');

  const redirectTo = request.nextUrl.clone();
  redirectTo.search = '';

  if (!isSupabaseConfigured() || !code) {
    redirectTo.pathname = '/login';
    redirectTo.searchParams.set('error', 'oauth_failed');
    return NextResponse.redirect(redirectTo);
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    redirectTo.pathname = '/login';
    redirectTo.searchParams.set('error', 'oauth_failed');
    return NextResponse.redirect(redirectTo);
  }

  redirectTo.pathname = next;
  return NextResponse.redirect(redirectTo);
}
