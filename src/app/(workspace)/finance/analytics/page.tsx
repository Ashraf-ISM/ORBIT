import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { isValidLocalDate, todayLocal } from '@/lib/dates';
import {
  resolveAnalyticsPeriod,
  type AnalyticsPeriodPreset,
} from '@/features/finance/domain/calculations';
import { getFinanceAnalytics } from '@/features/finance/server/queries';
import { FinanceAnalyticsClient } from '@/features/finance/components/analytics-client';

export const metadata: Metadata = { title: 'Finance Analytics' };

const VALID_PRESETS = new Set<string>([
  'this_month',
  'last_month',
  'last_3_months',
  'last_12_months',
  'indian_fy',
]);

export default async function FinanceAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const sp = await searchParams;

  const presetParam = typeof sp.preset === 'string' ? sp.preset : 'this_month';
  const fromParam = typeof sp.from === 'string' ? sp.from : undefined;
  const toParam = typeof sp.to === 'string' ? sp.to : undefined;

  let activePreset: AnalyticsPeriodPreset | 'custom' = 'this_month';
  let from: string;
  let to: string;

  if (
    presetParam === 'custom' &&
    fromParam &&
    toParam &&
    isValidLocalDate(fromParam) &&
    isValidLocalDate(toParam) &&
    toParam >= fromParam
  ) {
    activePreset = 'custom';
    from = fromParam;
    to = toParam;
  } else {
    const preset: AnalyticsPeriodPreset = VALID_PRESETS.has(presetParam)
      ? (presetParam as AnalyticsPeriodPreset)
      : 'this_month';
    activePreset = preset;
    const resolved = resolveAnalyticsPeriod(preset, today);
    from = resolved.from;
    to = resolved.to;
  }

  const analytics = await getFinanceAnalytics(from, to, 12);

  return (
    <FinanceAnalyticsClient
      todayLocal={today}
      from={from}
      to={to}
      activePreset={activePreset}
      summary={analytics.summary}
      expenseBreakdown={analytics.expenseBreakdown}
      monthlyTrend={analytics.monthlyTrend}
      budgets={analytics.budgets}
      loans={analytics.loans}
    />
  );
}
