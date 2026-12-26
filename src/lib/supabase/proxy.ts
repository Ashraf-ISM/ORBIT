import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isSupabaseConfigured, requireSupabasePublicConfig } from '@/lib/env';
import { isStatelessApiPath } from '@/lib/security/csp';
import { enforceBffCookieOptions } from '@/lib/supabase/cookie-options';
import type { Database } from '@/types/database';

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/finance',
  '/planner',
  '/growth',
  '/vault',
  '/career',
  '/journal',
  '/ai',
  '/analytics',
  '/notifications',
  '/settings',
  '/onboarding',
] as const;

const AUTH_ROUTES = ['/login', '/signup', '/forgot-password'] as const;

export function isProtectedWorkspacePath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function isAuthEntryPath(pathname: string): boolean {
  return AUTH_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

function buildForwardedHeaders(
  request: NextRequest,
  extraHeaders?: Record<string, string>,
): Headers {
  const headers = new Headers(request.headers);
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      headers.set(key, value);
    }
  }
  return headers;
}

export async function updateSupabaseSession(
  request: NextRequest,
  extraRequestHeaders?: Record<string, string>,
): Promise<NextResponse> {
  let response = NextResponse.next({
    request: { headers: buildForwardedHeaders(request, extraRequestHeaders) },
  });

  if (isStatelessApiPath(request.nextUrl.pathname)) {
    return response;
  }

  if (!isSupabaseConfigured()) {
    // Allow public marketing, offline, and /design-system preview before Supabase keys are set,
    // while redirecting protected workspace routes to /login with a clear setup notice.
    if (isProtectedWorkspacePath(request.nextUrl.pathname)) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/login';
      loginUrl.searchParams.set('next', request.nextUrl.pathname);
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const { url, publishableKey } = requireSupabasePublicConfig();

  const supabase = createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({
          request: { headers: buildForwardedHeaders(request, extraRequestHeaders) },
        });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, enforceBffCookieOptions(options));
        });
      },
    },
  });

  // Verify token / trigger refresh via getClaims() (asymmetric JWKS local verify when enabled)
  // falling back cleanly to getUser() if needed.
  let isAuthenticated = false;
  try {
    const { data: claimsData } = await supabase.auth.getClaims();
    if (claimsData?.claims?.sub) {
      isAuthenticated = true;
    } else {
      const { data: userData } = await supabase.auth.getUser();
      isAuthenticated = Boolean(userData.user);
    }
  } catch {
    isAuthenticated = false;
  }

  const { pathname, search } = request.nextUrl;

  if (isProtectedWorkspacePath(pathname) && !isAuthenticated) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthEntryPath(pathname) && isAuthenticated) {
    const dashUrl = request.nextUrl.clone();
    dashUrl.pathname = '/dashboard';
    dashUrl.search = '';
    return NextResponse.redirect(dashUrl);
  }

  return response;
}
