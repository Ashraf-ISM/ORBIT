import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isStripeConfigured } from '@/features/billing/server/provider';
import type { Database } from '@/types/database';

export type FxRateRow = Database['public']['Tables']['fx_rates']['Row'];
export type CalendarFeedTokenRow = Database['public']['Tables']['calendar_feed_tokens']['Row'];

export async function listUserFxRates(): Promise<FxRateRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('fx_rates')
    .select('*')
    .order('base_currency', { ascending: true });
  return (data ?? []) as FxRateRow[];
}

export async function getIntegrationsWorkspaceData() {
  const supabase = await createSupabaseServerClient();
  const [feedRes, fxRates] = await Promise.all([
    supabase
      .from('calendar_feed_tokens')
      .select('id, include_tasks, include_interviews, is_enabled, last_accessed_at, created_at, updated_at')
      .maybeSingle(),
    listUserFxRates(),
  ]);

  return {
    calendarFeed: feedRes.data ?? null,
    fxRates,
    googleOAuthEnabled: process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED === 'true',
    stripeConfigured: isStripeConfigured(),
  };
}
