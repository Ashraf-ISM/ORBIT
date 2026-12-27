'use client';

import * as React from 'react';
import Link from 'next/link';
import { BarChart3, Plus } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';
import { MoneyText } from '@/components/shared/money-text';
import type { SixMonthCashflowModel } from '@/features/dashboard/domain/finance-metrics';
import { cn } from '@/lib/utils/cn';

/**
 * Glassmorphism 6-Month Cash Flow grouped bar chart (Reference Image 4).
 * Powered strictly by real PostgreSQL `finance_monthly_trend` data with interactive
 * hover/focus inspection and honest empty state when no transactions exist.
 */
export function CashflowGlassChart({
  model,
  locale,
}: {
  model: SixMonthCashflowModel;
  locale: string;
}) {
  const [activeMonthKey, setActiveMonthKey] = React.useState<string | null>(null);

  const selectedPoint =
    model.points.find((p) => p.monthKey === activeMonthKey) ??
    model.points[model.points.length - 1] ??
    null;

  return (
    <Card className="orbit-glass-hover flex h-full flex-col justify-between">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2 text-[1.0625rem]">
            <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Cash Flow (Last 6 Months)</span>
          </CardTitle>
          <div className="flex items-center gap-4 text-xs font-medium text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-blue-500 to-sky-400 shadow-[0_0_8px_rgb(56_189_248/0.7)]"
              />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full bg-gradient-to-tr from-violet-600 to-fuchsia-400 shadow-[0_0_8px_rgb(192_132_252/0.7)]"
              />
              Expenses
            </span>
          </div>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-2">
        {!model.hasActivity ? (
          <div className="flex min-h-[210px] flex-col items-center justify-center rounded-[14px] border border-dashed border-border/70 bg-surface-sunken/30 px-4 py-8 text-center">
            <p className="text-sm font-medium text-text-primary">
              No cash flow recorded in the last 6 months ({model.currency})
            </p>
            <p className="mt-1 max-w-sm text-xs text-text-secondary">
              Add income or expense transactions to visualize your monthly inflows and outflows here.
            </p>
            <Link
              href="/finance/transactions"
              className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'mt-4' })}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add first transaction
            </Link>
          </div>
        ) : (
          <>
            {/* Selected month compact readout pill */}
            {selectedPoint ? (
              <div
                aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-border/50 bg-surface-sunken/35 px-3 py-2 text-xs"
              >
                <span className="font-semibold text-text-primary">{selectedPoint.label}</span>
                <div className="flex flex-wrap items-center gap-3 text-text-secondary">
                  <span>
                    In:{' '}
                    <MoneyText
                      amount={selectedPoint.income}
                      currency={model.currency}
                      locale={locale}
                      className="font-semibold text-sky-500 dark:text-sky-300"
                    />
                  </span>
                  <span>
                    Out:{' '}
                    <MoneyText
                      amount={selectedPoint.expense}
                      currency={model.currency}
                      locale={locale}
                      className="font-semibold text-violet-500 dark:text-violet-300"
                    />
                  </span>
                  <span>
                    Net:{' '}
                    <MoneyText
                      amount={selectedPoint.netCashflow}
                      currency={model.currency}
                      locale={locale}
                      showPlusSign
                      className="font-semibold text-text-primary"
                    />
                  </span>
                </div>
              </div>
            ) : null}

            {/* Grouped Bar Chart */}
            <div className="relative flex h-[196px] gap-3 pt-2">
              {/* Y-Axis Ticks */}
              <div
                aria-hidden="true"
                className="flex flex-col-reverse justify-between pb-6 text-right font-mono text-[0.6875rem] text-text-tertiary"
              >
                {model.yAxisTicks.map((tick) => (
                  <span key={tick.value} className="leading-none">
                    {tick.label}
                  </span>
                ))}
              </div>

              {/* Plot Grid & Bars */}
              <div className="relative flex flex-1 flex-col">
                <div className="relative flex flex-1 items-end justify-between gap-2 sm:gap-4">
                  {/* Horizontal subtle grid lines */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex flex-col justify-between"
                  >
                    {model.yAxisTicks.map((tick) => (
                      <div key={tick.value} className="w-full border-t border-border/35" />
                    ))}
                  </div>

                  {model.points.map((point) => {
                    const active = selectedPoint?.monthKey === point.monthKey;
                    return (
                      <button
                        key={point.monthKey}
                        type="button"
                        onMouseEnter={() => setActiveMonthKey(point.monthKey)}
                        onFocus={() => setActiveMonthKey(point.monthKey)}
                        onClick={() => setActiveMonthKey(point.monthKey)}
                        aria-label={`${point.label}: Income ${point.income} ${model.currency}, Expenses ${point.expense} ${model.currency}`}
                        className={cn(
                          'group relative z-10 flex h-full flex-1 cursor-pointer items-end justify-center gap-1.5 rounded-[10px] px-1 pt-2 transition-colors',
                          active ? 'bg-primary-soft/25' : 'hover:bg-surface-sunken/30',
                        )}
                      >
                        {/* Income Bar (Sky -> Blue Glow) */}
                        <div className="flex h-full w-3.5 items-end sm:w-5">
                          <div
                            className={cn(
                              'w-full rounded-t-[6px] bg-gradient-to-t from-blue-600 via-blue-500 to-sky-400 transition-all duration-300',
                              point.incomeHeightPct > 0 &&
                                'shadow-[0_0_16px_-2px_rgb(56_189_248/0.55)] group-hover:brightness-110',
                            )}
                            style={{ height: `${point.incomeHeightPct}%` }}
                          />
                        </div>

                        {/* Expense Bar (Violet -> Fuchsia Glow) */}
                        <div className="flex h-full w-3.5 items-end sm:w-5">
                          <div
                            className={cn(
                              'w-full rounded-t-[6px] bg-gradient-to-t from-indigo-600 via-violet-500 to-fuchsia-400 transition-all duration-300',
                              point.expenseHeightPct > 0 &&
                                'shadow-[0_0_16px_-2px_rgb(168_85_247/0.55)] group-hover:brightness-110',
                            )}
                            style={{ height: `${point.expenseHeightPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* X-Axis Month Labels */}
                <div className="mt-2 flex items-center justify-between gap-2 sm:gap-4">
                  {model.points.map((point) => {
                    const active = selectedPoint?.monthKey === point.monthKey;
                    return (
                      <span
                        key={point.monthKey}
                        className={cn(
                          'flex-1 text-center text-[0.75rem] font-medium transition-colors',
                          active ? 'text-text-primary' : 'text-text-tertiary',
                        )}
                      >
                        {point.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
