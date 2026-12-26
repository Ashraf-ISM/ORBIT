'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Decimal from 'decimal.js';
import { BarChart3, PieChart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { MoneyText } from '@/components/shared/money-text';
import { EmptyState } from '@/components/shared/empty-state';
import { chartColorVar } from '@/features/finance/components/finance-labels';
import {
  resolveAnalyticsPeriod,
  type AnalyticsPeriodPreset,
  type PeriodSummaryRow,
} from '@/features/finance/domain/calculations';
import type { BudgetWithStatus, LoanStatusItem } from '@/features/finance/server/queries';
import type { DecimalString } from '@/lib/money';
import { cn } from '@/lib/utils/cn';

const PRESETS: Array<{ id: AnalyticsPeriodPreset; label: string }> = [
  { id: 'this_month', label: 'This Month' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'last_3_months', label: 'Last 3M' },
  { id: 'last_12_months', label: 'Last 12M' },
  { id: 'indian_fy', label: 'Indian FY (Apr–Mar)' },
];

export function FinanceAnalyticsClient({
  todayLocal,
  from,
  to,
  activePreset,
  summary,
  expenseBreakdown,
  monthlyTrend,
  budgets,
  loans,
}: {
  todayLocal: string;
  from: string;
  to: string;
  activePreset: AnalyticsPeriodPreset | 'custom';
  summary: PeriodSummaryRow[];
  expenseBreakdown: Array<{
    currency: string;
    categoryId: string | null;
    categoryName: string;
    categoryColor: string;
    isDebtRepayment: boolean;
    totalAmount: DecimalString;
    txCount: number;
  }>;
  monthlyTrend: Array<{
    monthStart: string;
    currency: string;
    income: DecimalString;
    expense: DecimalString;
    netCashflow: DecimalString;
  }>;
  budgets: BudgetWithStatus[];
  loans: LoanStatusItem[];
}) {
  const router = useRouter();
  const [customFrom, setCustomFrom] = React.useState(from);
  const [customTo, setCustomTo] = React.useState(to);
  const [excludeDebt, setExcludeDebt] = React.useState(false);

  const currencies = React.useMemo(() => {
    const set = new Set<string>();
    for (const s of summary) set.add(s.currency);
    for (const m of monthlyTrend) set.add(m.currency);
    return [...set].sort();
  }, [summary, monthlyTrend]);

  const [selectedCurrency, setSelectedCurrency] = React.useState(currencies[0] ?? 'INR');
  const activeCurrency = currencies.includes(selectedCurrency)
    ? selectedCurrency
    : (currencies[0] ?? 'INR');

  const selectPreset = (preset: AnalyticsPeriodPreset) => {
    const range = resolveAnalyticsPeriod(preset, todayLocal);
    setCustomFrom(range.from);
    setCustomTo(range.to);
    router.push(`/finance/analytics?preset=${preset}&from=${range.from}&to=${range.to}`);
  };

  const applyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customFrom || !customTo) return;
    router.push(`/finance/analytics?preset=custom&from=${customFrom}&to=${customTo}`);
  };

  const activeSummary = summary.find((s) => s.currency === activeCurrency);
  const filteredBreakdown = expenseBreakdown
    .filter((b) => b.currency === activeCurrency && (!excludeDebt || !b.isDebtRepayment));

  const totalBreakdownAmount = filteredBreakdown.reduce(
    (acc, item) => acc.plus(item.totalAmount),
    new Decimal(0),
  );

  const currencyTrend = monthlyTrend.filter((m) => m.currency === activeCurrency);
  const maxTrendVal = currencyTrend.reduce((mx, row) => {
    const inc = Number(row.income);
    const exp = Number(row.expense);
    return Math.max(mx, inc, exp);
  }, 1);

  return (
    <div className="space-y-6">
      {/* Period Selector & Indian FY Presets */}
      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {PRESETS.map((p) => (
                <Button
                  key={p.id}
                  type="button"
                  size="sm"
                  variant={activePreset === p.id ? 'primary' : 'secondary'}
                  onClick={() => selectPreset(p.id)}
                >
                  {p.label}
                </Button>
              ))}
            </div>

            {currencies.length > 1 ? (
              <div className="flex items-center gap-1.5">
                {currencies.map((c) => (
                  <Button
                    key={c}
                    type="button"
                    size="sm"
                    variant={activeCurrency === c ? 'primary' : 'secondary'}
                    onClick={() => setSelectedCurrency(c)}
                  >
                    {c}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/70 pt-3">
            <form onSubmit={applyCustom} className="flex flex-wrap items-center gap-2">
              <Input
                type="date"
                aria-label="Analytics start date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="w-40"
              />
              <span className="text-[0.8125rem] text-text-secondary">to</span>
              <Input
                type="date"
                aria-label="Analytics end date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="w-40"
              />
              <Button type="submit" size="sm" variant="secondary">
                Apply range
              </Button>
            </form>

            <Switch
              id="anl-excl-debt"
              label="Exclude debt repayment"
              checked={excludeDebt}
              onCheckedChange={setExcludeDebt}
            />
          </div>
        </CardContent>
      </Card>

      {currencies.length === 0 ? (
        <EmptyState
          icon={<BarChart3 className="h-6 w-6" />}
          title="No financial data in this period"
          description="Record income and expense transactions to view cash flow trends, savings rates, and category distributions."
        />
      ) : (
        <>
          {/* Summary Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Income ({activeCurrency})</CardDescription>
                <CardTitle className="text-[1.375rem]">
                  <MoneyText
                    amount={activeSummary?.income ?? '0.0000'}
                    currency={activeCurrency}
                    tone="income"
                  />
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-[0.75rem] text-text-secondary">
                {from} to {to}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>
                  {excludeDebt ? 'Operating Expense' : 'Total Expense'} ({activeCurrency})
                </CardDescription>
                <CardTitle className="text-[1.375rem]">
                  <MoneyText
                    amount={
                      excludeDebt
                        ? (activeSummary?.expenseExclDebt ?? '0.0000')
                        : (activeSummary?.expense ?? '0.0000')
                    }
                    currency={activeCurrency}
                  />
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-[0.75rem] text-text-secondary">
                Transfers strictly excluded
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Net Cash Flow ({activeCurrency})</CardDescription>
                <CardTitle className="text-[1.375rem]">
                  <MoneyText
                    amount={activeSummary?.netCashflow ?? '0.0000'}
                    currency={activeCurrency}
                    showPlusSign
                  />
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-[0.75rem] text-text-secondary">
                Income minus total expenses
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Savings Rate ({activeCurrency})</CardDescription>
                <CardTitle className="text-[1.375rem] tabular-nums">
                  {activeSummary?.savingsRatePct !== null && activeSummary?.savingsRatePct !== undefined
                    ? `${activeSummary.savingsRatePct}%`
                    : '—'}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-[0.75rem] text-text-secondary">
                {activeSummary?.savingsRatePct === null || activeSummary?.savingsRatePct === undefined
                  ? 'No income recorded in period'
                  : '(Income − Expense) / Income'}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Category Expense Distribution */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PieChart className="h-4 w-4 text-primary" aria-hidden="true" />
                  Expense by Category ({activeCurrency})
                </CardTitle>
                <CardDescription>
                  Exact decimal totals grouped by category ({from} to {to}).
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {filteredBreakdown.length === 0 ? (
                  <p className="py-4 text-[0.875rem] text-text-secondary">
                    No {activeCurrency} expenses in this range.
                  </p>
                ) : (
                  filteredBreakdown.map((item) => {
                    const pct = totalBreakdownAmount.gt(0)
                      ? Number(
                          new Decimal(item.totalAmount)
                            .div(totalBreakdownAmount)
                            .times(100)
                            .toFixed(1),
                        )
                      : 0;
                    return (
                      <div key={item.categoryId ?? 'uncat'} className="space-y-1">
                        <div className="flex items-center justify-between gap-2 text-[0.875rem]">
                          <span className="flex items-center gap-2 font-medium text-text-primary">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: chartColorVar(item.categoryColor) }}
                              aria-hidden="true"
                            />
                            {item.categoryName}
                            <span className="text-[0.75rem] font-normal text-text-tertiary">
                              ({item.txCount})
                            </span>
                          </span>
                          <span className="tabular-nums text-[0.8125rem]">
                            <MoneyText amount={item.totalAmount} currency={activeCurrency} />{' '}
                            <span className="text-text-tertiary">({pct}%)</span>
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(pct, 100)}%`,
                              backgroundColor: chartColorVar(item.categoryColor),
                            }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            {/* Monthly Income vs Expense Trend */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
                  Monthly Cash Flow Trend ({activeCurrency})
                </CardTitle>
                <CardDescription>Up to 12 most recent months with activity.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {currencyTrend.length === 0 ? (
                  <p className="py-4 text-[0.875rem] text-text-secondary">
                    No monthly trend data yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center gap-4 text-[0.75rem] text-text-secondary">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-success" aria-hidden="true" />
                        Income
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-sm bg-primary" aria-hidden="true" />
                        Expense
                      </span>
                    </div>
                    {currencyTrend.map((m) => {
                      const incPct = Math.round((Number(m.income) / maxTrendVal) * 100);
                      const expPct = Math.round((Number(m.expense) / maxTrendVal) * 100);
                      return (
                        <div key={m.monthStart} className="space-y-1">
                          <div className="flex items-center justify-between text-[0.75rem]">
                            <span className="font-medium tabular-nums text-text-primary">
                              {m.monthStart.slice(0, 7)}
                            </span>
                            <span className="text-text-secondary">
                              Net <MoneyText amount={m.netCashflow} currency={activeCurrency} showPlusSign />
                            </span>
                          </div>
                          <div className="space-y-1">
                            <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                              <div
                                className="h-full rounded-full bg-success"
                                style={{ width: `${Math.min(incPct, 100)}%` }}
                              />
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${Math.min(expPct, 100)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Budgets & Loans Summary Row */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Budget Utilization</CardTitle>
                  <Link href="/finance/budgets" className="text-[0.75rem] text-primary hover:underline">
                    Manage →
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {budgets.length === 0 ? (
                  <p className="text-[0.875rem] text-text-secondary">No budgets configured.</p>
                ) : (
                  budgets.slice(0, 4).map((b) => (
                    <Link key={b.id} href={`/finance/budgets/${b.id}`} className="block space-y-1">
                      <div className="flex items-center justify-between text-[0.875rem]">
                        <span className="font-medium text-text-primary">{b.name}</span>
                        <Badge
                          variant={
                            b.overallUtilizationPct > 100
                              ? 'danger'
                              : b.overallUtilizationPct >= b.warningThresholdPct
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {b.overallUtilizationPct}%
                        </Badge>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                        <div
                          className={cn(
                            'h-full rounded-full',
                            b.overallUtilizationPct > 100
                              ? 'bg-danger'
                              : b.overallUtilizationPct >= b.warningThresholdPct
                                ? 'bg-warning'
                                : 'bg-primary',
                          )}
                          style={{ width: `${Math.min(b.overallUtilizationPct, 100)}%` }}
                        />
                      </div>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Loan Repayment Progress</CardTitle>
                  <Link href="/finance/loans" className="text-[0.75rem] text-primary hover:underline">
                    Manage →
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                {loans.length === 0 ? (
                  <p className="text-[0.875rem] text-text-secondary">No loans tracked.</p>
                ) : (
                  loans.slice(0, 4).map((l) => (
                    <Link key={l.id} href={`/finance/loans/${l.id}`} className="block space-y-1">
                      <div className="flex items-center justify-between text-[0.875rem]">
                        <span className="font-medium text-text-primary">{l.name}</span>
                        <span className="text-[0.8125rem] text-text-secondary">
                          <MoneyText amount={l.outstandingAmount} currency={l.currency} /> left ({l.progressPct}%)
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${l.progressPct}%` }} />
                      </div>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
