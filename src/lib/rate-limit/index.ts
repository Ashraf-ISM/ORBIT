import 'server-only';
import { getServerEnv, isSupabaseConfigured } from '@/lib/env';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { OrbitError } from '@/lib/errors';

export interface RateLimitConfig {
  key: string;
  windowSec: number;
  max: number;
}

/**
 * Fixed-window Postgres rate limiter via service-role-only `internal_rate_limit_hit` (ADR-13).
 */
export async function enforceRateLimit(config: RateLimitConfig): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { SUPABASE_SECRET_KEY } = getServerEnv();
  if (!SUPABASE_SECRET_KEY || SUPABASE_SECRET_KEY.includes('REPLACE_ME')) {
    // Allow local UI development before service-role key is populated; fail-closed in production.
    if (process.env.NODE_ENV === 'production') {
      throw new OrbitError('CONFIG_ERROR', 'Rate limiting is misconfigured.');
    }
    return;
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc('internal_rate_limit_hit', {
    p_key: config.key,
    p_window_sec: config.windowSec,
    p_max: config.max,
  });

  if (error) {
    if (process.env.NODE_ENV === 'production') {
      throw new OrbitError('INTERNAL', 'Rate limit verification failed.');
    }
    return;
  }

  const row = Array.isArray(data) ? data[0] : null;
  if (row && !row.allowed) {
    throw new OrbitError('RATE_LIMITED', 'Too many requests. Please wait a moment and try again.');
  }
}
