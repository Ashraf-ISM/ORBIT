import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getServerEnv, requireSupabasePublicConfig } from '@/lib/env';
import type { Database } from '@/types/database';

/**
 * Privileged service-role Supabase client.
 * ESLint restricts imports of this module to the allowlist in docs/architecture/06-software-architecture.md §2.1.
 * Every call MUST verify ownership from an authenticated session (or verified webhook signature) first.
 */
export function createSupabaseAdminClient() {
  const { url } = requireSupabasePublicConfig();
  const { SUPABASE_SECRET_KEY } = getServerEnv();

  if (!SUPABASE_SECRET_KEY || SUPABASE_SECRET_KEY.includes('REPLACE_ME')) {
    throw new Error(
      'SUPABASE_SECRET_KEY is not configured. Set the server-only secret key in .env.local.',
    );
  }

  return createClient<Database>(url, SUPABASE_SECRET_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
