import Decimal from 'decimal.js';
import type { DecimalString } from '@/lib/money';
import type { PeriodSummaryRow } from '@/features/finance/domain/calculations';

/**
 * Pure Dashboard financial KPI, 6-month Cash Flow chart scaling, and unified Goals
 * aggregation helpers. Uses Decimal exclusively for monetary arithmetic (zero floats).
 */

export interface MonthlyTrendInput {
  monthStart: string; // YYYY-MM-DD
  currency: string;
  income: DecimalString;
  expense: DecimalString;
  netCashflow: DecimalString;
}

export interface CashflowBarPoint {
  monthKey: string; // YYYY-MM
  label: string; // e.g. Jul, Aug, ..., Dec
  income: DecimalString;
  expense: DecimalString;
  netCashflow: DecimalString;
  incomeHeightPct: number;
  expenseHeightPct: number;
}

export interface SixMonthCashflowModel {
  currency: string;
  points: CashflowBarPoint[];
  yAxisMax: number;
  yAxisTicks: Array<{ value: number; label: string }>;
  hasActivity: boolean;
}

export interface DashboardFinanceKpiSummary {
  currency: string;
  monthShortLabel: string;
  netWorth: DecimalString;
  income: DecimalString;
  expense: DecimalString;
  savingsRatePct: number | null;
  incomeDeltaPct: number | null;
  expenseDeltaPct: number | null;
  savingsRateDeltaPp: number | null;
}

export interface HeroGoalItem {
  id: string;
  kind: 'savings' | 'growth';
  title: string;
  subtitle: string;
  percent: number;
  href: string;
  tone: 'emerald' | 'blue' | 'violet';
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function formatCompactAxisTick(value: number): string {
  if (value <= 0) return '0';
  if (value >= 10_000_000) return `${(value / 10_000_000).toFixed(value % 10_000_000 === 0 ? 0 : 1)}Cr`;
  if (value >= 100_000) return `${(value / 100_000).toFixed(value % 100_000 === 0 ? 0 : 1)}L`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(value % 1_000 === 0 ? 0 : 1)}K`;
  return String(Math.round(value));
}

function computeNiceCeiling(rawMax: number): number {
  if (rawMax <= 0) return 1000;
  const magnitude = 10 ** Math.floor(Math.log10(rawMax));
  const normalized = rawMax / magnitude;
  let nice = 10;
  if (normalized <= 1) nice = 1;
  else if (normalized <= 2) nice = 2;
  else if (normalized <= 2.5) nice = 2.5;
  else if (normalized <= 5) nice = 5;
  else if (normalized <= 8) nice = 8;
  return Math.ceil(nice * magnitude);
}

/**
 * Generates the exact 6 chronological month slots ending at `todayYmd`'s month.
 */
export function buildSixMonthCashflowSeries(
  todayYmd: string,
  trendRows: readonly MonthlyTrendInput[],
  currency: string,
): SixMonthCashflowModel {
  const [yStr, mStr] = todayYmd.split('-');
  const endYear = Number(yStr ?? 2026);
  const endMonthIndex = Number(mStr ?? 1) - 1; // 0-based

  const targetCurrency = currency.trim().toUpperCase() || 'INR';
  const rowMap = new Map<string, MonthlyTrendInput>();
  for (const row of trendRows) {
    if (row.currency.trim().toUpperCase() === targetCurrency) {
      rowMap.set(row.monthStart.slice(0, 7), row);
    }
  }

  const slots: Array<{
    monthKey: string;
    label: string;
    incomeDec: Decimal;
    expenseDec: Decimal;
    netDec: Decimal;
  }> = [];

  let maxVal = new Decimal(0);
  let hasActivity = false;

  for (let offset = 5; offset >= 0; offset -= 1) {
    const dt = new Date(Date.UTC(endYear, endMonthIndex - offset, 1));
    const y = dt.getUTCFullYear();
    const m = dt.getUTCMonth();
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    const label = SHORT_MONTHS[m] ?? 'Jan';
    const match = rowMap.get(key);

    const incomeDec = match ? new Decimal(match.income) : new Decimal(0);
    const expenseDec = match ? new Decimal(match.expense) : new Decimal(0);
    const netDec = match ? new Decimal(match.netCashflow) : incomeDec.minus(expenseDec);

    if (incomeDec.gt(0) || expenseDec.gt(0)) hasActivity = true;
    if (incomeDec.gt(maxVal)) maxVal = incomeDec;
    if (expenseDec.gt(maxVal)) maxVal = expenseDec;

    slots.push({ monthKey: key, label, incomeDec, expenseDec, netDec });
  }

  const yAxisMax = computeNiceCeiling(maxVal.toNumber());
  const yAxisTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const value = Math.round(yAxisMax * ratio);
    return { value, label: formatCompactAxisTick(value) };
  });

  const points: CashflowBarPoint[] = slots.map((slot) => ({
    monthKey: slot.monthKey,
    label: slot.label,
    income: slot.incomeDec.toFixed(4),
    expense: slot.expenseDec.toFixed(4),
    netCashflow: slot.netDec.toFixed(4),
    incomeHeightPct:
      yAxisMax > 0 && slot.incomeDec.gt(0)
        ? Math.min(100, Math.max(4, Math.round(slot.incomeDec.div(yAxisMax).mul(100).toNumber())))
        : 0,
    expenseHeightPct:
      yAxisMax > 0 && slot.expenseDec.gt(0)
        ? Math.min(100, Math.max(4, Math.round(slot.expenseDec.div(yAxisMax).mul(100).toNumber())))
        : 0,
  }));

  return {
    currency: targetCurrency,
    points,
    yAxisMax,
    yAxisTicks,
    hasActivity,
  };
}

function pctChange(current: Decimal, previous: Decimal): number | null {
  if (previous.lte(0)) return null;
  const pct = current.minus(previous).div(previous).mul(100);
  return Number(pct.toDecimalPlaces(1, Decimal.ROUND_HALF_EVEN).toFixed(1));
}

export function computeDashboardFinanceKpis(params: {
  todayYmd: string;
  preferredCurrency: string;
  netWorthByCurrency: Record<string, DecimalString>;
  monthlySummary: readonly PeriodSummaryRow[];
  trendRows: readonly MonthlyTrendInput[];
}): DashboardFinanceKpiSummary {
  const availableCurrencies = Object.keys(params.netWorthByCurrency);
  const currency =
    params.netWorthByCurrency[params.preferredCurrency] !== undefined
      ? params.preferredCurrency
      : availableCurrencies[0] ?? params.preferredCurrency;

  const monthIdx = Math.max(0, Math.min(11, Number(params.todayYmd.split('-')[1] ?? 1) - 1));
  const monthShortLabel = SHORT_MONTHS[monthIdx] ?? 'Now';

  const netWorth = params.netWorthByCurrency[currency] ?? '0.0000';
  const currentPeriod = params.monthlySummary.find((m) => m.currency === currency);
  const income = currentPeriod?.income ?? '0.0000';
  const expense = currentPeriod?.expense ?? '0.0000';
  const savingsRatePct = currentPeriod?.savingsRatePct ?? null;

  const series = buildSixMonthCashflowSeries(params.todayYmd, params.trendRows, currency);
  const prevMonth = series.points[series.points.length - 2];

  let incomeDeltaPct: number | null = null;
  let expenseDeltaPct: number | null = null;
  let savingsRateDeltaPp: number | null = null;

  if (prevMonth) {
    const prevInc = new Decimal(prevMonth.income);
    const prevExp = new Decimal(prevMonth.expense);
    incomeDeltaPct = pctChange(new Decimal(income), prevInc);
    expenseDeltaPct = pctChange(new Decimal(expense), prevExp);

    if (savingsRatePct !== null && prevInc.gt(0)) {
      const prevRate = prevInc.minus(prevExp).div(prevInc).mul(100);
      const diff = new Decimal(savingsRatePct).minus(prevRate);
      savingsRateDeltaPp = Number(diff.toDecimalPlaces(1, Decimal.ROUND_HALF_EVEN).toFixed(1));
    }
  }

  return {
    currency,
    monthShortLabel,
    netWorth,
    income,
    expense,
    savingsRatePct,
    incomeDeltaPct,
    expenseDeltaPct,
    savingsRateDeltaPp,
  };
}

export function mergeDashboardHeroGoals(params: {
  savingsGoals: ReadonlyArray<{
    id: string;
    name: string;
    currency: string;
    targetAmount: DecimalString;
    targetDate: string | null;
    progressPct: number;
  }>;
  growthGoals: ReadonlyArray<{
    id: string;
    title: string;
    targetDate: string | null;
    percent: number;
    category: string | null;
  }>;
  limit?: number;
}): HeroGoalItem[] {
  const tones: Array<'emerald' | 'blue' | 'violet'> = ['emerald', 'blue', 'violet'];
  const combined: Omit<HeroGoalItem, 'tone'>[] = [
    ...params.savingsGoals.map((g) => ({
      id: `sav-${g.id}`,
      kind: 'savings' as const,
      title: g.name,
      subtitle: `${g.currency} ${new Decimal(g.targetAmount).toFixed(0)} target${g.targetDate ? ` · by ${g.targetDate}` : ''}`,
      percent: Math.min(100, Math.max(0, Math.round(g.progressPct))),
      href: `/finance/savings/${g.id}`,
    })),
    ...params.growthGoals.map((g) => ({
      id: `grow-${g.id}`,
      kind: 'growth' as const,
      title: g.title,
      subtitle: g.targetDate
        ? `Target ${g.targetDate}${g.category ? ` · ${g.category}` : ''}`
        : g.category || 'Personal growth goal',
      percent: Math.min(100, Math.max(0, Math.round(g.percent))),
      href: `/growth/goals/${g.id}`,
    })),
  ];

  const maxItems = params.limit ?? 4;
  return combined.slice(0, maxItems).map((item, idx) => ({
    ...item,
    tone: tones[idx % tones.length] ?? 'emerald',
  }));
}
