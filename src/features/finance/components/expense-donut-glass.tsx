'use client';

import * as React from 'react';
import Decimal from 'decimal.js';
import { PieChart } from 'lucide-react';
import { MoneyText } from '@/components/shared/money-text';
import type { CategoryBreakdownItem } from '@/features/finance/server/queries';

const DONUT_COLORS = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#ec4899', '#06b6d4'] as const;

interface DonutSlice {
  key: string;
  label: string;
  amount: string;
  pct: number;
  color: string;
  dashLength: number;
  dashOffset: number;
}

export function ExpenseDonutGlass({
  items,
  currency,
}: {
  items: CategoryBreakdownItem[];
  currency: string;
}) {
  const [hoveredKey, setHoveredKey] = React.useState<string | null>(null);

  const filtered = React.useMemo(
    () =>
      items
        .filter((item) => item.currency === currency && new Decimal(item.totalAmount).gt(0))
        .sort((a, b) => new Decimal(b.totalAmount).comparedTo(new Decimal(a.totalAmount))),
    [items, currency],
  );

  const totalDecimal = React.useMemo(
    () => filtered.reduce((acc, row) => acc.plus(row.totalAmount), new Decimal(0)),
    [filtered],
  );

  const radius = 56;
  const circumference = 2 * Math.PI * radius;

  const slices = React.useMemo<DonutSlice[]>(() => {
    if (totalDecimal.lte(0)) return [];
    const top = filtered.slice(0, 4);
    const rest = filtered.slice(4);
    const grouped: Array<{ key: string; label: string; amount: Decimal }> = top.map((row) => ({
      key: row.categoryId ?? row.categoryName,
      label: row.categoryName,
      amount: new Decimal(row.totalAmount),
    }));
    if (rest.length > 0) {
      grouped.push({
        key: '__others__',
        label: 'Others',
        amount: rest.reduce((acc, r) => acc.plus(r.totalAmount), new Decimal(0)),
      });
    }

    let cursor = 0;
    return grouped.map((entry, idx) => {
      const ratio = entry.amount.div(totalDecimal).toNumber();
      const pct = Math.round(ratio * 100);
      const length = Math.max(ratio * circumference, 2);
      const slice: DonutSlice = {
        key: entry.key,
        label: entry.label,
        amount: entry.amount.toFixed(4),
        pct,
        color: DONUT_COLORS[idx % DONUT_COLORS.length]!,
        dashLength: length,
        dashOffset: -cursor,
      };
      cursor += length;
      return slice;
    });
  }, [filtered, totalDecimal, circumference]);

  const activeSlice = slices.find((s) => s.key === hoveredKey) ?? null;

  if (slices.length === 0) {
    return (
      <div className="orbit-glass-subtle flex flex-col items-center justify-center rounded-[14px] border-dashed px-4 py-10 text-center">
        <PieChart className="h-6 w-6 text-text-tertiary" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-text-primary">No expenses this month</p>
        <p className="mt-1 max-w-xs text-xs text-text-secondary">
          Record an expense in {currency} to see your live category distribution ring.
        </p>
      </div>
    );
  }

  return (
    <div className="grid items-center gap-5 sm:grid-cols-12">
      <div className="flex items-center justify-center sm:col-span-5">
        <div className="relative h-40 w-40">
          <svg
            viewBox="0 0 148 148"
            className="h-full w-full -rotate-90"
            role="img"
            aria-label={`Expense breakdown in ${currency}`}
          >
            <circle
              cx="74"
              cy="74"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="16"
              className="text-border/40"
            />
            {slices.map((slice) => (
              <circle
                key={slice.key}
                cx="74"
                cy="74"
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={hoveredKey === slice.key ? 19 : 16}
                strokeDasharray={`${Math.max(slice.dashLength - 2, 1)} ${circumference}`}
                strokeDashoffset={slice.dashOffset}
                className="transition-all duration-[var(--duration-fast)] cursor-pointer"
                onMouseEnter={() => setHoveredKey(slice.key)}
                onMouseLeave={() => setHoveredKey(null)}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
            <span className="truncate max-w-[100px] text-[0.6875rem] font-medium text-text-secondary">
              {activeSlice ? activeSlice.label : 'Total'}
            </span>
            <span className="mt-0.5 text-[0.9375rem] font-bold tabular-nums text-text-primary">
              <MoneyText
                amount={activeSlice ? activeSlice.amount : totalDecimal.toFixed(4)}
                currency={currency}
              />
            </span>
          </div>
        </div>
      </div>

      <ul className="space-y-2 sm:col-span-7">
        {slices.map((slice) => (
          <li key={slice.key}>
            <button
              type="button"
              onMouseEnter={() => setHoveredKey(slice.key)}
              onMouseLeave={() => setHoveredKey(null)}
              onFocus={() => setHoveredKey(slice.key)}
              onBlur={() => setHoveredKey(null)}
              className="flex w-full items-center justify-between gap-3 rounded-[10px] px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--glass-bg-subtle)] cursor-pointer"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: slice.color }}
                  aria-hidden="true"
                />
                <span className="truncate text-[0.8125rem] font-medium text-text-primary">
                  {slice.label}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2.5 text-[0.8125rem] tabular-nums">
                <span className="text-text-tertiary">
                  <MoneyText amount={slice.amount} currency={currency} />
                </span>
                <span className="w-9 text-right font-semibold text-text-primary">{slice.pct}%</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
