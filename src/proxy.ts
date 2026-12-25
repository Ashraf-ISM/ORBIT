import type { NextRequest } from 'next/server';
import { updateSupabaseSession } from '@/lib/supabase/proxy';

/**
 * Next.js 16 request proxy (replaces middleware.ts).
 * Refreshes httpOnly BFF Supabase cookies (ADR-03), guards protected routes,
 * and attaches baseline CSP headers.
 */
export async function proxy(request: NextRequest) {
  const response = await updateSupabaseSession(request);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const connectSources = ["'self'", supabaseUrl].filter(Boolean).join(' ');

  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    // Dev HMR needs unsafe-eval; production strips it cleanly.
    process.env.NODE_ENV === 'production'
      ? "script-src 'self' 'unsafe-inline'"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
    `connect-src ${connectSources}`,
    "worker-src 'self'",
    "manifest-src 'self'",
  ].join('; ');

  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sw.js|icons/.*|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
