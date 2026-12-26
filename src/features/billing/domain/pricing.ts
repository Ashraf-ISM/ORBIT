import Decimal from 'decimal.js';

/**
 * Pure pricing, annual discount, GST breakdown (OQ-04), and feature-comparison helpers.
 * Uses Decimal arithmetic exclusively (zero floating-point math, D-003).
 */

export interface GstBreakdown {
  baseAmount: string;
  gstAmount: string;
  totalAmount: string;
  gstRatePct: number;
  taxInclusive: boolean;
}

export function computeGstBreakdown(
  amountStr: string,
  taxInclusive: boolean,
  gstRatePct = 18,
): GstBreakdown {
  const amount = new Decimal(amountStr);
  const rate = new Decimal(gstRatePct).div(100);

  if (taxInclusive) {
    const base = amount.div(rate.plus(1));
    const gst = amount.minus(base);
    return {
      baseAmount: base.toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN).toFixed(2),
      gstAmount: gst.toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN).toFixed(2),
      totalAmount: amount.toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN).toFixed(2),
      gstRatePct,
      taxInclusive: true,
    };
  }

  const gst = amount.mul(rate);
  const total = amount.plus(gst);
  return {
    baseAmount: amount.toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN).toFixed(2),
    gstAmount: gst.toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN).toFixed(2),
    totalAmount: total.toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN).toFixed(2),
    gstRatePct,
    taxInclusive: false,
  };
}

export function computeAnnualSavingsPct(monthlyAmountStr: string, annualAmountStr: string): number {
  const monthly = new Decimal(monthlyAmountStr);
  const annual = new Decimal(annualAmountStr);
  if (monthly.lte(0) || annual.lte(0)) return 0;
  const fullYear = monthly.mul(12);
  if (annual.gte(fullYear)) return 0;
  return fullYear
    .minus(annual)
    .div(fullYear)
    .mul(100)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
}

export interface FeatureComparisonDef {
  featureKey: string;
  label: string;
  category: 'ORBIT AI' | 'Personal Finance' | 'Vault & Planning' | 'Support';
  formatter: (enabled: boolean, limit: number | null, period: string) => string;
}

function formatBytesLimit(bytes: number | null): string {
  if (bytes === null) return 'Unlimited';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${Math.round(gb)} GB`;
  const mb = bytes / (1024 * 1024);
  return `${Math.round(mb)} MB`;
}

export const FEATURE_COMPARISON_CATALOG: readonly FeatureComparisonDef[] = [
  {
    featureKey: 'ai.messages',
    label: 'ORBIT AI chat messages',
    category: 'ORBIT AI',
    formatter: (enabled, limit) =>
      !enabled ? '—' : limit === null ? 'Unlimited' : `${limit.toLocaleString('en-IN')} / month`,
  },
  {
    featureKey: 'ai.document_actions',
    label: 'Document AI actions (summarize / Q&A)',
    category: 'ORBIT AI',
    formatter: (enabled, limit) =>
      !enabled ? '—' : limit === null ? 'Unlimited' : `${limit.toLocaleString('en-IN')} / month`,
  },
  {
    featureKey: 'ai.weekly_review',
    label: 'AI Weekly Review',
    category: 'ORBIT AI',
    formatter: (enabled) => (enabled ? 'Included' : '—'),
  },
  {
    featureKey: 'ai.monthly_report',
    label: 'AI Monthly Executive Report',
    category: 'ORBIT AI',
    formatter: (enabled) => (enabled ? 'Included' : '—'),
  },
  {
    featureKey: 'finance.accounts',
    label: 'Active Finance accounts',
    category: 'Personal Finance',
    formatter: (enabled, limit) =>
      !enabled ? '—' : limit === null ? 'Unlimited' : `Up to ${limit}`,
  },
  {
    featureKey: 'finance.csv_import',
    label: 'CSV transaction import rows',
    category: 'Personal Finance',
    formatter: (enabled, limit) =>
      !enabled ? '—' : limit === null ? 'Unlimited' : `${limit.toLocaleString('en-IN')} / month`,
  },
  {
    featureKey: 'finance.advanced_analytics',
    label: 'Advanced financial analytics',
    category: 'Personal Finance',
    formatter: (enabled) => (enabled ? 'Included' : 'Basic'),
  },
  {
    featureKey: 'vault.storage_bytes',
    label: 'Private Vault document storage',
    category: 'Vault & Planning',
    formatter: (enabled, limit) => (!enabled ? '—' : formatBytesLimit(limit)),
  },
  {
    featureKey: 'vault.max_file_bytes',
    label: 'Maximum single file size',
    category: 'Vault & Planning',
    formatter: (enabled, limit) => (!enabled ? '—' : formatBytesLimit(limit)),
  },
  {
    featureKey: 'vault.note_versions',
    label: 'Vault Note revision history',
    category: 'Vault & Planning',
    formatter: (enabled) => (enabled ? 'Included' : '—'),
  },
  {
    featureKey: 'planner.advanced',
    label: 'Advanced planning & review templates',
    category: 'Vault & Planning',
    formatter: (enabled) => (enabled ? 'Included' : 'Core'),
  },
  {
    featureKey: 'reports.export',
    label: 'Enhanced report exports',
    category: 'Vault & Planning',
    formatter: (enabled) => (enabled ? 'Included' : 'CSV / JSON / ZIP'),
  },
  {
    featureKey: 'support.priority',
    label: 'Priority support',
    category: 'Support',
    formatter: (enabled) => (enabled ? 'Priority' : 'Standard'),
  },
] as const;
