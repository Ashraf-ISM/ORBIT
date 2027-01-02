import 'server-only';
import { cache } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { mapDatabaseError } from '@/lib/errors';
import type { LimitPeriod, PlanId, SubscriptionStatus } from '@/types/database';

export type FeatureKey =
  | 'ai.messages'
  | 'ai.document_actions'
  | 'ai.weekly_review'
  | 'ai.monthly_report'
  | 'finance.advanced_analytics'
  | 'finance.csv_import'
  | 'finance.accounts'
  | 'vault.storage_bytes'
  | 'vault.max_file_bytes'
  | 'vault.note_versions'
  | 'planner.advanced'
  | 'reports.export'
  | 'automations'
  | 'support.priority';

export interface FeatureEntitlement {
  enabled: boolean;
  limit: number | null;
  period: LimitPeriod;
}

export interface Entitlements {
  planId: PlanId;
  status: SubscriptionStatus;
  features: Partial<Record<FeatureKey, FeatureEntitlement>>;
}

export interface SubscriptionSnapshot {
  planId: PlanId;
  status: SubscriptionStatus;
  provider?: 'razorpay' | 'stripe' | 'manual';
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
}

/**
 * Pure deterministic plan-resolution mirror of SQL `current_entitlements()` for unit testing.
 */
export function resolveEffectivePlan(
  sub: SubscriptionSnapshot | null,
  now: Date = new Date(),
): { planId: PlanId; status: SubscriptionStatus } {
  if (!sub) return { planId: 'free', status: 'active' };

  if (sub.status === 'active' || sub.status === 'trialing') {
    if (
      sub.provider === 'manual' &&
      sub.currentPeriodEnd !== null &&
      now.getTime() > sub.currentPeriodEnd.getTime()
    ) {
      return { planId: 'free', status: 'active' };
    }
    return { planId: sub.planId, status: sub.status };
  }

  if (sub.status === 'past_due' && sub.currentPeriodEnd) {
    const graceEnd = new Date(sub.currentPeriodEnd.getTime() + 7 * 24 * 60 * 60 * 1000);
    if (now.getTime() <= graceEnd.getTime()) {
      return { planId: sub.planId, status: 'past_due' };
    }
  }

  if (sub.status === 'cancelled' && sub.cancelAtPeriodEnd && sub.currentPeriodEnd) {
    if (now.getTime() <= sub.currentPeriodEnd.getTime()) {
      return { planId: sub.planId, status: 'cancelled' };
    }
  }

  return { planId: 'free', status: 'active' };
}

export const getEntitlements = cache(async (): Promise<Entitlements> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('current_entitlements');
  if (error) {
    throw mapDatabaseError(error);
  }

  const rows = data ?? [];
  const first = rows[0];
  const features: Partial<Record<FeatureKey, FeatureEntitlement>> = {};

  for (const row of rows) {
    features[row.feature_key as FeatureKey] = {
      enabled: row.is_enabled,
      limit: row.limit_value,
      period: row.limit_period,
    };
  }

  return {
    planId: first?.plan_id ?? 'free',
    status: first?.subscription_status ?? 'active',
    features,
  };
});

export async function can(featureKey: FeatureKey): Promise<boolean> {
  const ent = await getEntitlements();
  return ent.features[featureKey]?.enabled === true;
}

export async function remaining(featureKey: FeatureKey): Promise<number | null> {
  const ent = await getEntitlements();
  const feature = ent.features[featureKey];
  if (!feature || !feature.enabled) return 0;
  if (feature.limit === null) return null;

  const supabase = await createSupabaseServerClient();
  const now = new Date();
  let periodStart = '1970-01-01';
  if (feature.period === 'day') {
    periodStart = now.toISOString().slice(0, 10);
  } else if (feature.period === 'month') {
    periodStart = `${now.toISOString().slice(0, 7)}-01`;
  }

  const { data } = await supabase
    .from('usage_records')
    .select('quantity')
    .eq('feature_key', featureKey)
    .eq('period_start', periodStart)
    .maybeSingle();

  const used = data?.quantity ?? 0;
  return Math.max(feature.limit - used, 0);
}

export async function consume(
  featureKey: FeatureKey,
  qty = 1,
): Promise<{ remaining: number | null }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('consume_usage', {
    p_feature_key: featureKey,
    p_qty: qty,
  });

  if (error) {
    throw mapDatabaseError(error);
  }

  return { remaining: data };
}
