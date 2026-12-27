import type { NextRequest } from 'next/server';
import {
  buildContentSecurityPolicy,
  generateCspNonce,
  shouldNoStoreResponse,
} from '@/lib/security/csp';
import { updateSupabaseSession } from '@/lib/supabase/proxy';

/**
 * Next.js 16 request proxy (replaces middleware.ts).
 * - Generates a fresh per-request CSP nonce and forwards `x-nonce` + `Content-Security-Policy`
 *   to Next.js Server Components so hydration scripts receive the nonce automatically.
 * - Refreshes httpOnly BFF Supabase cookies (ADR-03) and guards protected workspace routes.
 * - Marks authenticated workspace & API responses `Cache-Control: private, no-store`.
 */
export async function proxy(request: NextRequest) {
  const nonce = generateCspNonce();
  const isDev = process.env.NODE_ENV !== 'production';
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? '';
  const isHttpsDeployment =
    !isDev && (request.nextUrl.protocol === 'https:' || siteUrl.startsWith('https://'));

  const csp = buildContentSecurityPolicy({
    nonce,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    isDev,
    upgradeInsecureRequests: isHttpsDeployment,
  });

  const response = await updateSupabaseSession(request, {
    'x-nonce': nonce,
    'Content-Security-Policy': csp,
  });

  response.headers.set('Content-Security-Policy', csp);

  if (shouldNoStoreResponse(request.nextUrl.pathname)) {
    response.headers.set('Cache-Control', 'private, no-store, max-age=0');
    response.headers.set('Pragma', 'no-cache');
  }

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|\\.well-known/.*|icons/.*|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
