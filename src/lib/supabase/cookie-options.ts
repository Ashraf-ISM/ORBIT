import type { CookieOptions } from '@supabase/ssr';

/**
 * ADR-03: Server-only Backend-for-Frontend (BFF) auth cookies.
 * Forces `httpOnly: true` on every Supabase session cookie so auth tokens
 * are never readable from `document.cookie` or `localStorage`.
 */
export function enforceBffCookieOptions(options?: CookieOptions): CookieOptions {
  return {
    ...options,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  };
}
