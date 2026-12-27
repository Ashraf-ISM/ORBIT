import type { Metadata } from 'next';
import Link from 'next/link';
import { Activity, ArrowLeftRight, Briefcase, CheckSquare, FileText, Flame, Target, Wallet } from 'lucide-react';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getDashboardData } from '@/features/dashboard/server/queries';
import { getPersonalRetentionDigest } from '@/features/analytics/server/queries';
import { listUserFxRates } from '@/features/integrations/server/queries';
import { computeConsolidatedTotals } from '@/features/finance/domain/fx';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { MoneyText } from '@/components/shared/money-text';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Analytics',
};

export default async function AnalyticsPage() {
  const ctx = await requireWorkspaceContext();
  const [data, retention, fxRates] = await Promise.all([
    getDashboardData(ctx),
    getPersonalRetentionDigest(ctx),
    listUserFxRates(),
  ]);
  const financeCurrencies = Object.keys(data.finance.netWorthByCurrency);
  const consolidatedNetWorth =
    financeCurrencies.length > 1
      ? computeConsolidatedTotals(
          financeCurrencies.map((curr) => ({
            currency: curr,
            amount: data.finance.netWorthByCurrency[curr] ?? '0.0000',
          })),
          ctx.profile.default_currency,
          fxRates.map((r) => ({
            baseCurrency: r.base_currency,
            quoteCurrency: r.quote_currency,
            rate: r.rate,
            effectiveDate: r.effective_date,
            sourceNote: r.source_note,
          })),
        )
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personal Analytics"
        description="Unified progress metrics reconciled directly with your Finance, Planner, Growth, and Vault records."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          tone="blue"
          label="Tasks Completed (7d)"
          value={String(data.plannerCounts.completedLast7Days)}
          helper={`${data.plannerCounts.openTotal} currently open (${data.plannerCounts.overdueCount} overdue)`}
          icon={<CheckSquare className="h-4 w-4" />}
        />
        <StatCard
          tone="emerald"
          label="Habit Consistency (30d)"
          value={
            data.averageHabitConsistencyPct !== null ? `${data.averageHabitConsistencyPct}%` : '—'
          }
          helper={`Longest active streak: ${data.longestActiveStreak}`}
          icon={<Flame className="h-4 w-4" />}
        />
        <StatCard
          tone="violet"
          label="Goals"
          value={`${data.completedGoalsCount} done`}
          helper={`${data.activeGoals.length} active`}
          icon={<Target className="h-4 w-4" />}
        />
        <StatCard
          tone="rose"
          label="Notes Activity (7d)"
          value={String(data.notesUpdatedLast7Days)}
          helper="Notes created or edited"
          icon={<FileText className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
                Financial Summary (This Month)
              </CardTitle>
              <Link
                href="/finance/analytics"
                className="text-[0.8125rem] font-medium text-primary hover:underline"
              >
                Finance analytics →
              </Link>
            </div>
            <CardDescription>
              Per-currency net worth, cash flow, and savings rate reconciled from your ledger.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {financeCurrencies.length === 0 ? (
              <div className="rounded-[10px] border border-dashed border-border p-4 text-center">
                <p className="text-[0.875rem] text-text-secondary">
                  Add a finance account to track net worth, cash flow, and spending trends here.
                </p>
                <Link
                  href="/finance/accounts"
                  className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'mt-3' })}
                >
                  Set up first account
                </Link>
              </div>
            ) : (
              financeCurrencies.map((curr) => {
                const nw = data.finance.netWorthByCurrency[curr] ?? '0.0000';
                const period = data.finance.monthlySummary.find((m) => m.currency === curr);
                return (
                  <div
                    key={curr}
                    className="rounded-[10px] border border-border bg-surface-sunken/40 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <Badge variant="default">{curr}</Badge>
                      <span className="text-[0.875rem] font-semibold">
                        Net worth: <MoneyText amount={nw} currency={curr} />
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[0.8125rem]">
                      <div>
                        <p className="text-[0.75rem] text-text-tertiary">Income</p>
                        <MoneyText amount={period?.income ?? '0.0000'} currency={curr} tone="income" />
                      </div>
                      <div>
                        <p className="text-[0.75rem] text-text-tertiary">Expense</p>
                        <MoneyText amount={period?.expense ?? '0.0000'} currency={curr} />
                      </div>
                      <div>
                        <p className="text-[0.75rem] text-text-tertiary">Savings Rate</p>
                        <span className="font-medium tabular-nums">
                          {period?.savingsRatePct !== null && period?.savingsRatePct !== undefined
                            ? `${period.savingsRatePct}%`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Growth &amp; Productivity Insights</CardTitle>
              <Link
                href="/growth/analytics"
                className="text-[0.8125rem] font-medium text-primary hover:underline"
              >
                Growth analytics →
              </Link>
            </div>
            <CardDescription>Computed from real recorded tasks, habits, goals, and notes.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.weeklyInsights.length === 0 ? (
              <p className="text-[0.875rem] text-text-secondary">
                Record tasks, habits, or goals to populate cross-module trends.
              </p>
            ) : (
              data.weeklyInsights.map((insight) => (
                <div
                  key={insight.id}
                  className="rounded-[10px] border border-border bg-surface-sunken/50 p-3"
                >
                  <p className="text-[0.875rem] font-semibold text-text-primary">
                    {insight.headline}
                  </p>
                  <p className="mt-0.5 text-[0.8125rem] text-text-secondary">{insight.detail}</p>
                </div>
              ))
            )}
            <div className="flex flex-wrap gap-2 pt-2">
              <Link href="/finance/analytics" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
                Finance Analytics
              </Link>
              <Link href="/career" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
                Career &amp; Skills
              </Link>
              <Link href="/journal/calendar" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
                Journal Calendar
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Briefcase className="h-4 w-4 text-primary" aria-hidden="true" />
              Career &amp; Skill Development
            </CardTitle>
            <Link
              href="/career"
              className="text-[0.8125rem] font-medium text-primary hover:underline"
            >
              Open Career →
            </Link>
          </div>
          <CardDescription>
            Live metrics across your skills, practice logs, portfolio projects, certifications, and interviews.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[10px] border border-border bg-surface-sunken/40 p-3.5">
              <p className="text-xs text-text-tertiary">Practice (30d)</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-text-primary">
                {data.career.practiceMinutes30d} min
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                Across {data.career.skillsCount} tracked skills
              </p>
            </div>
            <div className="rounded-[10px] border border-border bg-surface-sunken/40 p-3.5">
              <p className="text-xs text-text-tertiary">Projects</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-text-primary">
                {data.career.activeProjects.length} active
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                {data.career.portfolioProjects.length} portfolio · {data.career.totalProjectsCount} total
              </p>
            </div>
            <div className="rounded-[10px] border border-border bg-surface-sunken/40 p-3.5">
              <p className="text-xs text-text-tertiary">Interviews</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-text-primary">
                {data.career.activeInterviewsCount} active
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                {data.career.upcomingInterviews.length} upcoming next steps
              </p>
            </div>
            <div className="rounded-[10px] border border-border bg-surface-sunken/40 p-3.5">
              <p className="text-xs text-text-tertiary">Certifications</p>
              <p className="mt-1 text-xl font-semibold tabular-nums text-text-primary">
                {data.career.certificationsCount}
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                {data.career.expiringCerts.length > 0
                  ? `${data.career.expiringCerts.length} need renewal`
                  : 'All current'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {consolidatedNetWorth ? (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-primary" aria-hidden="true" />
                Consolidated Net Worth ({consolidatedNetWorth.targetCurrency})
              </CardTitle>
              <Link
                href="/settings/integrations"
                className="text-[0.8125rem] font-medium text-primary hover:underline"
              >
                Manage FX rates →
              </Link>
            </div>
            <CardDescription>
              Computed strictly from your documented FX rates (never estimated automatically).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-2xl font-semibold text-text-primary">
              <MoneyText
                amount={consolidatedNetWorth.convertedTotal}
                currency={consolidatedNetWorth.targetCurrency}
              />
            </div>
            {consolidatedNetWorth.missingCurrencies.length > 0 ? (
              <p className="text-xs text-warning">
                Excluded currencies without a documented rate to {consolidatedNetWorth.targetCurrency}:{' '}
                {consolidatedNetWorth.missingCurrencies.join(', ')}.
              </p>
            ) : (
              <p className="text-xs text-success">
                All {financeCurrencies.length} currencies converted using your saved FX rates.
              </p>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" aria-hidden="true" />
              Weekly Rhythm &amp; Momentum
            </CardTitle>
            <Badge
              variant={
                retention.momentumBand === 'strong'
                  ? 'success'
                  : retention.momentumBand === 'steady'
                    ? 'primary'
                    : 'default'
              }
            >
              {retention.momentumBand === 'strong'
                ? 'Strong rhythm'
                : retention.momentumBand === 'steady'
                  ? 'Steady rhythm'
                  : 'Building rhythm'}
            </Badge>
          </div>
          <CardDescription>
            Non-punitive engagement summary across your active workspace modules.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-[10px] border border-border bg-surface-sunken/40 p-3">
              <p className="text-xs text-text-tertiary">Active Days (7d)</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-text-primary">
                {retention.activeDaysLast7d} / 7 ({retention.weeklyConsistencyPct}%)
              </p>
            </div>
            <div className="rounded-[10px] border border-border bg-surface-sunken/40 p-3">
              <p className="text-xs text-text-tertiary">Active Days (30d)</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-text-primary">
                {retention.activeDaysLast30d} days
              </p>
            </div>
            <div className="rounded-[10px] border border-border bg-surface-sunken/40 p-3">
              <p className="text-xs text-text-tertiary">Active Modules (30d)</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-text-primary">
                {retention.activeModuleCount} / 4 core modules
              </p>
            </div>
          </div>

          {retention.nudges.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-3">
              {retention.nudges.map((nudge) => (
                <div
                  key={nudge.id}
                  className="flex flex-col justify-between rounded-[10px] border border-border bg-surface p-3.5"
                >
                  <div>
                    <p className="text-sm font-medium text-text-primary">{nudge.title}</p>
                    <p className="mt-1 text-xs text-text-secondary">{nudge.description}</p>
                  </div>
                  <Link
                    href={nudge.href}
                    className="mt-3 text-xs font-medium text-primary hover:underline"
                  >
                    {nudge.ctaLabel} →
                  </Link>
                </div>
              ))}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
