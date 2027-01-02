'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  Leaf,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MoneyText } from '@/components/shared/money-text';
import {
  PAYMENT_METHOD_LABELS,
  PEOPLE_KIND_META,
  PEOPLE_PURPOSE_LABELS,
} from '@/features/finance/components/finance-labels';
import type { MonthlyExpenseReport } from '@/features/finance/domain/monthly-report';
import type { PeopleMonthSummary } from '@/features/finance/domain/people';
import type { PaymentMethod } from '@/types/database';
import { cn } from '@/lib/utils/cn';

const BAR_COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#64748b'];

function paymentLabel(key: string): string {
  return key === 'unspecified'
    ? 'Not specified'
    : (PAYMENT_METHOD_LABELS[key as PaymentMethod] ?? key);
}

export function MonthlyReportClient({
  report,
  peopleSummary,
  personNames,
  currencies,
  todayMonth,
  prevMonth,
  nextMonth,
  truncated,
}: {
  report: MonthlyExpenseReport;
  peopleSummary: PeopleMonthSummary;
  personNames: Record<string, string>;
  currencies: string[];
  todayMonth: string;
  prevMonth: string;
  nextMonth: string;
  truncated: boolean;
}) {
  const { range, currency } = report;
  const [activeDay, setActiveDay] = React.useState<number | null>(null);
  const selectedDay = activeDay !== null ? report.daily[activeDay - 1] : null;

  const href = (next: { month?: string; currency?: string }) => {
    const params = new URLSearchParams();
    params.set('month', next.month ?? range.month);
    params.set('currency', next.currency ?? currency);
    return `/finance/monthly?${params.toString()}`;
  };

  const exportHref = `/api/finance/transactions/export?from=${range.from}&to=${range.to}`;
  const isFutureMonth = range.month > todayMonth;

  return (
    <div className="space-y-6">
      {/* Header: month navigator + currency + export */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[1.125rem] font-semibold text-text-primary">
            <CalendarDays className="h-5 w-5 text-primary" aria-hidden="true" />
            Monthly Expense Report
          </h2>
          <p className="text-[0.875rem] text-text-secondary">
            Every rupee in and out for {range.label}, computed from your real ledger.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav
            aria-label="Select month"
            className="orbit-glass-pill inline-flex items-center gap-1 rounded-full p-0.5"
          >
            <Link
              href={href({ month: prevMonth })}
              aria-label="Previous month"
              className="flex h-9 w-9 items-center justify-center rounded-full text-text-secondary hover:text-text-primary"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Link>
            <span className="min-w-[6.5rem] px-1 text-center text-sm font-semibold tabular-nums text-text-primary">
              {range.shortLabel}
            </span>
            <Link
              href={href({ month: nextMonth })}
              aria-label="Next month"
              className="flex h-9 w-9 items-center justify-center rounded-full text-text-secondary hover:text-text-primary"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </nav>
          {range.month !== todayMonth ? (
            <Link href={href({ month: todayMonth })} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              This month
            </Link>
          ) : null}
          {currencies.length > 1 ? (
            <div
              role="group"
              aria-label="Report currency"
              className="orbit-glass-pill inline-flex items-center gap-1 rounded-full p-0.5"
            >
              {currencies.map((c) => (
                <Link
                  key={c}
                  href={href({ currency: c })}
                  aria-current={c === currency ? 'true' : undefined}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-xs font-semibold',
                    c === currency
                      ? 'orbit-nav-active text-primary dark:text-white'
                      : 'text-text-secondary hover:text-text-primary',
                  )}
                >
                  {c}
                </Link>
              ))}
            </div>
          ) : null}
          <a href={exportHref} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </a>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="orbit-glass-kpi-rose rounded-[18px] p-5">
          <p className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-text-secondary">
            <ArrowUpRight className="h-4 w-4 text-rose-500" aria-hidden="true" />
            Total spent
          </p>
          <p className="mt-1 text-[1.5rem] font-bold tabular-nums text-text-primary">
            <MoneyText amount={report.expense} currency={currency} />
          </p>
          <p className="mt-1 text-[0.75rem] text-text-secondary">{report.expenseCount} expenses</p>
        </div>
        <div className="orbit-glass-kpi-emerald rounded-[18px] p-5">
          <p className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-text-secondary">
            <ArrowDownLeft className="h-4 w-4 text-emerald-500" aria-hidden="true" />
            Total income
          </p>
          <p className="mt-1 text-[1.5rem] font-bold tabular-nums text-success">
            <MoneyText amount={report.income} currency={currency} />
          </p>
          <p className="mt-1 text-[0.75rem] text-text-secondary">
            Net{' '}
            <MoneyText amount={report.net} currency={currency} showPlusSign className="text-text-primary" />
          </p>
        </div>
        <div className="orbit-glass-kpi-blue rounded-[18px] p-5">
          <p className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-text-secondary">
            <TrendingUp className="h-4 w-4 text-sky-500" aria-hidden="true" />
            Avg per day
          </p>
          <p className="mt-1 text-[1.5rem] font-bold tabular-nums text-text-primary">
            <MoneyText amount={report.avgDailyExpense} currency={currency} />
          </p>
          <p className="mt-1 text-[0.75rem] text-text-secondary">
            {report.projectedMonthExpense ? (
              <>
                On track for <MoneyText amount={report.projectedMonthExpense} currency={currency} />
              </>
            ) : (
              `Over ${report.elapsedDays} days`
            )}
          </p>
        </div>
        <div className="orbit-glass-kpi-violet rounded-[18px] p-5">
          <p className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-text-secondary">
            <Wallet className="h-4 w-4 text-violet-500" aria-hidden="true" />
            Savings rate
          </p>
          <p className="mt-1 text-[1.5rem] font-bold tabular-nums text-text-primary">
            {report.savingsRatePct !== null ? `${report.savingsRatePct}%` : '—'}
          </p>
          <p className="mt-1 text-[0.75rem] text-text-secondary">
            {report.savingsRatePct === null ? 'No income recorded' : 'Of this month’s income'}
          </p>
        </div>
      </div>

      {isFutureMonth ? (
        <p className="orbit-glass-subtle rounded-[14px] p-4 text-sm text-text-secondary">
          {range.label} hasn’t started yet — future scheduled items will appear once recorded.
        </p>
      ) : null}

      {/* Daily spending chart */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Daily spending</CardTitle>
              <CardDescription>Tap a bar to see that day’s total.</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              {report.biggestSpendDay ? (
                <Badge variant="danger">
                  <Flame className="h-3 w-3" aria-hidden="true" />
                  Peak {report.biggestSpendDay.ymd.slice(8)}:{' '}
                  <MoneyText amount={report.biggestSpendDay.amount} currency={currency} />
                </Badge>
              ) : null}
              <Badge variant="success">
                <Leaf className="h-3 w-3" aria-hidden="true" />
                {report.noSpendDays} no-spend days
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {report.expenseCount === 0 ? (
            <p className="py-6 text-center text-sm text-text-secondary">
              No expenses recorded in {range.label}.{' '}
              <Link href="/finance/transactions" className="font-medium text-primary hover:underline">
                Add a transaction
              </Link>
            </p>
          ) : (
            <>
              <div className="flex h-44 items-end gap-[3px]" role="list" aria-label={`Daily expenses for ${range.label}`}>
                {report.daily.map((d) => {
                  const active = activeDay === d.day;
                  return (
                    <button
                      key={d.ymd}
                      type="button"
                      role="listitem"
                      aria-label={`${d.ymd}: ${d.expense} ${currency}`}
                      onClick={() => setActiveDay(active ? null : d.day)}
                      onMouseEnter={() => setActiveDay(d.day)}
                      className="group flex h-full flex-1 cursor-pointer flex-col justify-end"
                    >
                      <span
                        className={cn(
                          'block w-full rounded-t-[4px] transition-all',
                          d.heightPct === 0
                            ? 'bg-border/40'
                            : active
                              ? 'bg-gradient-to-t from-rose-500 to-amber-400'
                              : 'bg-gradient-to-t from-indigo-600 to-sky-400 group-hover:from-rose-500 group-hover:to-amber-400',
                          d.isFuture && 'opacity-30',
                        )}
                        style={{ height: `${Math.max(d.heightPct, d.heightPct === 0 ? 2 : 4)}%` }}
                      />
                    </button>
                  );
                })}
              </div>
              <div className="mt-1.5 flex justify-between text-[0.6875rem] tabular-nums text-text-tertiary">
                <span>1</span>
                <span>{Math.ceil(range.daysInMonth / 2)}</span>
                <span>{range.daysInMonth}</span>
              </div>
              <p className="mt-3 min-h-5 text-center text-sm text-text-secondary" aria-live="polite">
                {selectedDay ? (
                  <>
                    <strong className="text-text-primary">{selectedDay.ymd}</strong> · spent{' '}
                    <MoneyText amount={selectedDay.expense} currency={currency} className="text-text-primary" />
                    {Number(selectedDay.income) > 0 ? (
                      <>
                        {' '}· received{' '}
                        <MoneyText amount={selectedDay.income} currency={currency} className="text-success" />
                      </>
                    ) : null}
                  </>
                ) : (
                  'Hover or tap a day'
                )}
              </p>
            </>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Category breakdown */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Where your money went</CardTitle>
            <CardDescription>Expenses by category</CardDescription>
          </CardHeader>
          <CardContent>
            {report.byCategory.length === 0 ? (
              <p className="text-sm text-text-secondary">No expenses yet.</p>
            ) : (
              <ul className="space-y-3">
                {report.byCategory.map((row, idx) => (
                  <li key={row.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[0.875rem]">
                      <span className="flex items-center gap-2 font-medium text-text-primary">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: BAR_COLORS[idx % BAR_COLORS.length] }}
                          aria-hidden="true"
                        />
                        {row.key}
                        <span className="text-[0.75rem] text-text-tertiary">×{row.count}</span>
                      </span>
                      <span className="tabular-nums text-text-secondary">
                        <MoneyText amount={row.amount} currency={currency} />{' '}
                        <span className="text-text-tertiary">· {row.pct}%</span>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-border/40">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(row.pct, 2)}%`,
                          backgroundColor: BAR_COLORS[idx % BAR_COLORS.length],
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Week + payment method */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Week by week &amp; how you paid</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-5 gap-2">
              {report.byWeek.map((w) => (
                <div key={w.label} className="orbit-glass-subtle rounded-[12px] p-2.5 text-center">
                  <p className="text-[0.6875rem] font-medium text-text-tertiary">Days {w.label}</p>
                  <p className="mt-1 text-[0.8125rem] font-bold tabular-nums text-text-primary">
                    <MoneyText amount={w.expense} currency={currency} />
                  </p>
                  <p className="text-[0.6875rem] text-text-secondary">{w.pct}%</p>
                </div>
              ))}
            </div>
            <div>
              <p className="mb-2 text-[0.75rem] font-semibold uppercase tracking-wide text-text-tertiary">
                Payment methods
              </p>
              {report.byPaymentMethod.length === 0 ? (
                <p className="text-sm text-text-secondary">No expenses yet.</p>
              ) : (
                <ul className="space-y-1.5">
                  {report.byPaymentMethod.map((row) => (
                    <li key={row.key} className="flex items-center justify-between text-[0.875rem]">
                      <span className="text-text-primary">{paymentLabel(row.key)}</span>
                      <span className="tabular-nums text-text-secondary">
                        <MoneyText amount={row.amount} currency={currency} />{' '}
                        <span className="text-text-tertiary">· {row.pct}%</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Top expenses */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Biggest expenses</CardTitle>
              <Link
                href={`/finance/transactions?from=${range.from}&to=${range.to}&type=expense`}
                className="text-[0.8125rem] font-medium text-primary hover:underline"
              >
                All expenses →
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {report.topExpenses.length === 0 ? (
              <p className="text-sm text-text-secondary">No expenses yet.</p>
            ) : (
              <ol className="space-y-1.5">
                {report.topExpenses.map((t, idx) => (
                  <li key={t.id}>
                    <Link
                      href={`/finance/transactions/${t.id}`}
                      className="flex items-center justify-between gap-3 rounded-[12px] px-3 py-2.5 hover:bg-[var(--glass-bg-subtle)]"
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--glass-bg-subtle)] text-xs font-bold text-text-secondary">
                          {idx + 1}
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[0.875rem] font-medium text-text-primary">
                            {t.description || t.categoryName}
                          </span>
                          <span className="block text-[0.75rem] text-text-secondary">
                            {t.transactionDate} · {t.categoryName} · {t.accountName}
                          </span>
                        </span>
                      </span>
                      <MoneyText
                        amount={t.amount}
                        currency={t.currency}
                        className="shrink-0 font-semibold text-danger"
                      />
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>

        {/* People & family money */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" aria-hidden="true" />
                Family &amp; people money
              </CardTitle>
              <Link
                href={`/finance/people?month=${range.month}`}
                className="text-[0.8125rem] font-medium text-primary hover:underline"
              >
                Manage →
              </Link>
            </div>
            <CardDescription>
              Money given, lent, and received from people in {range.label}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {peopleSummary.entryCount === 0 ? (
              <p className="text-sm text-text-secondary">
                Nothing recorded.{' '}
                <Link href="/finance/people" className="font-medium text-primary hover:underline">
                  Track money sent home or given to family
                </Link>
                .
              </p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="orbit-glass-subtle rounded-[12px] p-3">
                    <p className="text-[0.75rem] text-text-secondary">Money out</p>
                    <p className="text-base font-bold tabular-nums text-danger">
                      <MoneyText amount={peopleSummary.totalOut} currency={currency} />
                    </p>
                  </div>
                  <div className="orbit-glass-subtle rounded-[12px] p-3">
                    <p className="text-[0.75rem] text-text-secondary">Money in</p>
                    <p className="text-base font-bold tabular-nums text-success">
                      <MoneyText amount={peopleSummary.totalIn} currency={currency} />
                    </p>
                  </div>
                </div>
                <ul className="space-y-1.5">
                  {peopleSummary.outByPerson.map((row) => (
                    <li key={row.key} className="flex items-center justify-between text-[0.875rem]">
                      <Link
                        href={`/finance/people?month=${range.month}&person=${row.key}`}
                        className="font-medium text-text-primary hover:text-primary"
                      >
                        {personNames[row.key] ?? 'Person'}
                      </Link>
                      <span className="tabular-nums text-text-secondary">
                        <MoneyText amount={row.amount} currency={currency} /> · {row.pct}%
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-1.5">
                  {peopleSummary.outByPurpose.slice(0, 4).map((row) => (
                    <Badge key={row.key} variant="primary">
                      {PEOPLE_PURPOSE_LABELS[row.key]} · {row.pct}%
                    </Badge>
                  ))}
                  {peopleSummary.byKind
                    .filter((k) => k.key === 'lent' || k.key === 'borrowed')
                    .map((k) => (
                      <Badge key={k.key} variant="warning">
                        {PEOPLE_KIND_META[k.key].shortLabel}:{' '}
                        <MoneyText amount={k.amount} currency={currency} />
                      </Badge>
                    ))}
                </div>
                <p className="text-[0.75rem] text-text-tertiary">
                  Entries recorded “in ledger” are already included in the totals above; loans are
                  tracked separately and never counted as spending.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {truncated ? (
        <p className="text-[0.75rem] text-warning">
          This month has more than 5,000 transactions; the report shows the first 5,000.
        </p>
      ) : null}
    </div>
  );
}
