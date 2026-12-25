import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { requireSupabasePublicConfig } from '@/lib/env';
import { enforceBffCookieOptions } from '@/lib/supabase/cookie-options';
import type { Database } from '@/types/database';

/**
 * User-scoped server Supabase client (ADR-03).
 * Uses the publishable key + user's httpOnly session cookie so PostgreSQL RLS ALWAYS applies.
 */
export async function createSupabaseServerClient() {
  const { url, publishableKey } = requireSupabasePublicConfig();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, enforceBffCookieOptions(options));
          });
        } catch {
          // Server Components cannot mutate response cookies directly; src/proxy.ts handles refresh.
        }
      },
    },
  });
}
