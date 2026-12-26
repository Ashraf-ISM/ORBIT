import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getEntitlements, remaining } from '@/lib/entitlements';
import { isSupabaseConfigured } from '@/lib/env';
import { isRazorpayConfigured } from '@/features/billing/server/provider';
import { evaluateOverQuotaAccess } from '@/features/billing/domain/state-machine';
import { getVaultStorageUsage } from '@/features/vault/server/documents-queries';
import type { Database, LimitPeriod, PlanId } from '@/types/database';

export type PlanRow = Database['public']['Tables']['plans']['Row'];
export type PlanPriceRow = Database['public']['Tables']['plan_prices']['Row'];
export type PlanFeatureRow = Database['public']['Tables']['plan_features']['Row'];
export type SubscriptionRow = Database['public']['Tables']['subscriptions']['Row'];
export type PaymentRow = Database['public']['Tables']['payments']['Row'];

export interface PublicPricingPlan {
  id: PlanId;
  name: string;
  description: string;
  sortOrder: number;
  monthlyPrice: PlanPriceRow | null;
  annualPrice: PlanPriceRow | null;
  features: Record<string, { enabled: boolean; limit: number | null; period: LimitPeriod }>;
}

const FALLBACK_PUBLIC_PLANS: PublicPricingPlan[] = [
  {
    id: 'free',
    name: 'Free',
    description: 'Core personal workspace with essential finance, planner, growth, notes, and starter AI.',
    sortOrder: 1,
    monthlyPrice: null,
    annualPrice: null,
    features: {
      'ai.messages': { enabled: true, limit: 30, period: 'month' },
      'ai.document_actions': { enabled: true, limit: 3, period: 'month' },
      'ai.weekly_review': { enabled: false, limit: 0, period: 'none' },
      'ai.monthly_report': { enabled: false, limit: 0, period: 'none' },
      'finance.accounts': { enabled: true, limit: 10, period: 'lifetime' },
      'finance.csv_import': { enabled: true, limit: 500, period: 'month' },
      'finance.advanced_analytics': { enabled: false, limit: 0, period: 'none' },
      'vault.storage_bytes': { enabled: true, limit: 524288000, period: 'lifetime' },
      'vault.max_file_bytes': { enabled: true, limit: 10485760, period: 'none' },
      'vault.note_versions': { enabled: false, limit: 0, period: 'none' },
      'planner.advanced': { enabled: false, limit: 0, period: 'none' },
      'reports.export': { enabled: false, limit: 0, period: 'none' },
      'support.priority': { enabled: false, limit: 0, period: 'none' },
    },
  },
  {
    id: 'plus',
    name: 'Plus',
    description: 'Advanced analytics, higher AI limits, weekly reviews, and expanded storage.',
    sortOrder: 2,
    monthlyPrice: {
      id: '00000000-0000-4000-8000-000000000101',
      plan_id: 'plus',
      interval: 'month',
      currency: 'INR',
      amount: '199.0000',
      tax_inclusive: true,
      provider: 'razorpay',
      provider_plan_id: 'plan_orbit_plus_monthly_inr',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    annualPrice: {
      id: '00000000-0000-4000-8000-000000000102',
      plan_id: 'plus',
      interval: 'year',
      currency: 'INR',
      amount: '1990.0000',
      tax_inclusive: true,
      provider: 'razorpay',
      provider_plan_id: 'plan_orbit_plus_annual_inr',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    features: {
      'ai.messages': { enabled: true, limit: 400, period: 'month' },
      'ai.document_actions': { enabled: true, limit: 50, period: 'month' },
      'ai.weekly_review': { enabled: true, limit: null, period: 'none' },
      'ai.monthly_report': { enabled: false, limit: 0, period: 'none' },
      'finance.accounts': { enabled: true, limit: null, period: 'lifetime' },
      'finance.csv_import': { enabled: true, limit: 10000, period: 'month' },
      'finance.advanced_analytics': { enabled: true, limit: null, period: 'none' },
      'vault.storage_bytes': { enabled: true, limit: 5368709120, period: 'lifetime' },
      'vault.max_file_bytes': { enabled: true, limit: 26214400, period: 'none' },
      'vault.note_versions': { enabled: true, limit: null, period: 'none' },
      'planner.advanced': { enabled: true, limit: null, period: 'none' },
      'reports.export': { enabled: true, limit: null, period: 'none' },
      'support.priority': { enabled: false, limit: 0, period: 'none' },
    },
  },
  {
    id: 'pro',
    name: 'Pro',
    description: 'Highest AI and storage limits, monthly reports, automations, and priority support.',
    sortOrder: 3,
    monthlyPrice: {
      id: '00000000-0000-4000-8000-000000000201',
      plan_id: 'pro',
      interval: 'month',
      currency: 'INR',
      amount: '399.0000',
      tax_inclusive: true,
      provider: 'razorpay',
      provider_plan_id: 'plan_orbit_pro_monthly_inr',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    annualPrice: {
      id: '00000000-0000-4000-8000-000000000202',
      plan_id: 'pro',
      interval: 'year',
      currency: 'INR',
      amount: '3990.0000',
      tax_inclusive: true,
      provider: 'razorpay',
      provider_plan_id: 'plan_orbit_pro_annual_inr',
      is_active: true,
      created_at: '',
      updated_at: '',
    },
    features: {
      'ai.messages': { enabled: true, limit: 1500, period: 'month' },
      'ai.document_actions': { enabled: true, limit: 200, period: 'month' },
      'ai.weekly_review': { enabled: true, limit: null, period: 'none' },
      'ai.monthly_report': { enabled: true, limit: null, period: 'none' },
      'finance.accounts': { enabled: true, limit: null, period: 'lifetime' },
      'finance.csv_import': { enabled: true, limit: 50000, period: 'month' },
      'finance.advanced_analytics': { enabled: true, limit: null, period: 'none' },
      'vault.storage_bytes': { enabled: true, limit: 21474836480, period: 'lifetime' },
      'vault.max_file_bytes': { enabled: true, limit: 52428800, period: 'none' },
      'vault.note_versions': { enabled: true, limit: null, period: 'none' },
      'planner.advanced': { enabled: true, limit: null, period: 'none' },
      'reports.export': { enabled: true, limit: null, period: 'none' },
      'support.priority': { enabled: true, limit: null, period: 'none' },
    },
  },
];

export async function listPublicPricingCatalog(
  currency: 'INR' | 'USD' = 'INR',
): Promise<{
  plans: PublicPricingPlan[];
  source: 'database' | 'fallback';
}> {
  const buildUsdFallback = (): PublicPricingPlan[] =>
    FALLBACK_PUBLIC_PLANS.map((plan) => {
      if (plan.id === 'plus') {
        return {
          ...plan,
          monthlyPrice: {
            id: '00000000-0000-4000-8000-000000000301',
            plan_id: 'plus',
            interval: 'month',
            currency: 'USD',
            amount: '4.9900',
            tax_inclusive: false,
            provider: 'stripe',
            provider_plan_id: 'price_orbit_plus_monthly_usd',
            is_active: true,
            created_at: '',
            updated_at: '',
          },
          annualPrice: {
            id: '00000000-0000-4000-8000-000000000302',
            plan_id: 'plus',
            interval: 'year',
            currency: 'USD',
            amount: '49.0000',
            tax_inclusive: false,
            provider: 'stripe',
            provider_plan_id: 'price_orbit_plus_annual_usd',
            is_active: true,
            created_at: '',
            updated_at: '',
          },
        };
      }
      if (plan.id === 'pro') {
        return {
          ...plan,
          monthlyPrice: {
            id: '00000000-0000-4000-8000-000000000401',
            plan_id: 'pro',
            interval: 'month',
            currency: 'USD',
            amount: '9.9900',
            tax_inclusive: false,
            provider: 'stripe',
            provider_plan_id: 'price_orbit_pro_monthly_usd',
            is_active: true,
            created_at: '',
            updated_at: '',
          },
          annualPrice: {
            id: '00000000-0000-4000-8000-000000000402',
            plan_id: 'pro',
            interval: 'year',
            currency: 'USD',
            amount: '99.0000',
            tax_inclusive: false,
            provider: 'stripe',
            provider_plan_id: 'price_orbit_pro_annual_usd',
            is_active: true,
            created_at: '',
            updated_at: '',
          },
        };
      }
      return plan;
    });

  const fallback = currency === 'USD' ? buildUsdFallback() : FALLBACK_PUBLIC_PLANS;
  if (!isSupabaseConfigured()) {
    return { plans: fallback, source: 'fallback' };
  }

  try {
    const supabase = await createSupabaseServerClient();
    const [plansRes, pricesRes, featuresRes] = await Promise.all([
      supabase.from('plans').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
      supabase.from('plan_prices').select('*').eq('is_active', true).eq('currency', currency),
      supabase.from('plan_features').select('*'),
    ]);

    if (plansRes.error || !plansRes.data || plansRes.data.length === 0) {
      return { plans: fallback, source: 'fallback' };
    }

    const prices = pricesRes.data ?? [];
    if (prices.length === 0) {
      return { plans: fallback, source: 'fallback' };
    }
    const features = featuresRes.data ?? [];

    const mapped: PublicPricingPlan[] = plansRes.data.map((p) => {
      const planPrices = prices.filter((pr) => pr.plan_id === p.id);
      const featureMap: PublicPricingPlan['features'] = {};
      for (const f of features.filter((row) => row.plan_id === p.id)) {
        featureMap[f.feature_key] = {
          enabled: f.is_enabled,
          limit: f.limit_value,
          period: f.limit_period,
        };
      }
      return {
        id: p.id,
        name: p.name,
        description: p.description,
        sortOrder: p.sort_order,
        monthlyPrice: planPrices.find((pr) => pr.interval === 'month') ?? null,
        annualPrice: planPrices.find((pr) => pr.interval === 'year') ?? null,
        features: featureMap,
      };
    });

    return { plans: mapped, source: 'database' };
  } catch {
    return { plans: fallback, source: 'fallback' };
  }
}

export async function listMultiCurrencyPricingCatalog(): Promise<{
  inr: PublicPricingPlan[];
  usd: PublicPricingPlan[];
}> {
  const [inrRes, usdRes] = await Promise.all([
    listPublicPricingCatalog('INR'),
    listPublicPricingCatalog('USD'),
  ]);
  return { inr: inrRes.plans, usd: usdRes.plans };
}

export async function getBillingWorkspaceData() {
  const supabase = await createSupabaseServerClient();

  const [
    catalog,
    entitlements,
    aiMsgsRem,
    aiDocsRem,
    csvRowsRem,
    storageUsage,
    subsRes,
    paymentsRes,
    accountsCountRes,
  ] = await Promise.all([
    listPublicPricingCatalog(),
    getEntitlements(),
    remaining('ai.messages'),
    remaining('ai.document_actions'),
    remaining('finance.csv_import'),
    getVaultStorageUsage(),
    supabase
      .from('subscriptions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(10),
    supabase
      .from('payments')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(25),
    supabase
      .from('finance_accounts')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true),
  ]);

  const subscriptions = subsRes.data ?? [];
  const currentSubscription =
    subscriptions.find((s) => ['active', 'trialing', 'past_due', 'cancelled', 'pending'].includes(s.status)) ??
    subscriptions[0] ??
    null;

  const activeAccountsCount = accountsCountRes.count ?? 0;
  const accountsLimit = entitlements.features['finance.accounts']?.limit ?? 10;
  const aiMsgsLimit = entitlements.features['ai.messages']?.limit ?? 30;
  const aiDocsLimit = entitlements.features['ai.document_actions']?.limit ?? 3;
  const csvLimit = entitlements.features['finance.csv_import']?.limit ?? 500;

  const overQuota = evaluateOverQuotaAccess({
    storageUsedBytes: storageUsage.usedBytes,
    storageLimitBytes: storageUsage.quotaBytes,
    activeAccountsCount,
    accountsLimit,
  });

  return {
    razorpayConfigured: isRazorpayConfigured(),
    plans: catalog.plans,
    entitlements,
    currentSubscription,
    payments: paymentsRes.data ?? [],
    usage: {
      aiMessagesUsed:
        aiMsgsLimit !== null && aiMsgsRem !== null ? Math.max(aiMsgsLimit - aiMsgsRem, 0) : 0,
      aiMessagesLimit: aiMsgsLimit,
      aiDocsUsed:
        aiDocsLimit !== null && aiDocsRem !== null ? Math.max(aiDocsLimit - aiDocsRem, 0) : 0,
      aiDocsLimit: aiDocsLimit,
      csvRowsUsed:
        csvLimit !== null && csvRowsRem !== null ? Math.max(csvLimit - csvRowsRem, 0) : 0,
      csvRowsLimit: csvLimit,
      activeAccountsCount,
      accountsLimit,
      storageUsedBytes: storageUsage.usedBytes,
      storageLimitBytes: storageUsage.quotaBytes,
    },
    overQuota,
  };
}
