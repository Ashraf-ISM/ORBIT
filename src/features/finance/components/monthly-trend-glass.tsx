'use client';

import * as React from 'react';
import { TrendingUp } from 'lucide-react';
import { MoneyText } from '@/components/shared/money-text';
import {
  buildSixMonthCashflowSeries,
  formatCompactAxisTick,
} from '@/features/dashboard/domain/finance-metrics';
import type { MonthlyCashflowTrendItem } from '@/features/finance/server/queries';

export function MonthlyTrendGlass({
  trend,
  currency,
  todayLocal,
}: {
  trend: MonthlyCashflowTrendItem[];
  currency: string;
  todayLocal: string;
}) {
  const [activeIdx, setActiveIdx] = React.useState<number | null>(null);

  const model = React.useMemo(
    () => buildSixMonthCashflowSeries(todayLocal, trend, currency),
    [todayLocal, trend, currency],
  );

  const width = 420;
  const height = 168;
  const padX = 24;
  const padTop = 14;
  const padBottom = 26;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const coords = model.points.map((pt, idx) => {
    const x =
      padX + (model.points.length > 1 ? (idx / (model.points.length - 1)) * plotW : plotW / 2);
    const incY = padTop + plotH - (pt.incomeHeightPct / 100) * plotH;
    const expY = padTop + plotH - (pt.expenseHeightPct / 100) * plotH;
    return { ...pt, x, incY, expY };
  });

  const makePath = (points: Array<{ x: number; y: number }>) =>
    points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  const incPath = makePath(coords.map((c) => ({ x: c.x, y: c.incY })));
  const expPath = makePath(coords.map((c) => ({ x: c.x, y: c.expY })));
  const baseY = padTop + plotH;
  const incArea = `${incPath} L ${coords[coords.length - 1]?.x.toFixed(1) ?? padX} ${baseY} L ${coords[0]?.x.toFixed(1) ?? padX} ${baseY} Z`;
  const expArea = `${expPath} L ${coords[coords.length - 1]?.x.toFixed(1) ?? padX} ${baseY} L ${coords[0]?.x.toFixed(1) ?? padX} ${baseY} Z`;

  const selected = activeIdx !== null ? coords[activeIdx] : coords[coords.length - 1];

  if (!model.hasActivity) {
    return (
      <div className="orbit-glass-subtle flex flex-col items-center justify-center rounded-[14px] border-dashed px-4 py-10 text-center">
        <TrendingUp className="h-6 w-6 text-text-tertiary" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-text-primary">No 6-month trend yet</p>
        <p className="mt-1 max-w-xs text-xs text-text-secondary">
          Income and expense lines in {currency} will appear as you record transactions.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 text-text-secondary">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-400" aria-hidden="true" />
            Income
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-violet-400" aria-hidden="true" />
            Expenses
          </span>
        </div>
        {selected ? (
          <div className="orbit-glass-pill flex items-center gap-2 rounded-full px-2.5 py-0.5 text-[0.75rem] tabular-nums">
            <span className="font-semibold text-text-primary">{selected.label}</span>
            <span className="text-sky-600 dark:text-sky-300">
              <MoneyText amount={selected.income} currency={currency} />
            </span>
            <span className="text-text-tertiary">/</span>
            <span className="text-violet-600 dark:text-violet-300">
              <MoneyText amount={selected.expense} currency={currency} />
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex gap-2">
        <div
          aria-hidden="true"
          className="flex flex-col justify-between pb-6 text-right text-[0.6875rem] tabular-nums text-text-tertiary"
        >
          <span>{formatCompactAxisTick(model.yAxisMax)}</span>
          <span>{formatCompactAxisTick(model.yAxisMax / 2)}</span>
          <span>0</span>
        </div>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="h-44 w-full overflow-visible"
          role="img"
          aria-label={`Monthly income versus expense trend in ${currency}`}
        >
          <defs>
            <linearGradient id="finIncArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="finExpArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0" />
            </linearGradient>
          </defs>

          {[0, 0.5, 1].map((frac) => {
            const y = padTop + plotH * frac;
            return (
              <line
                key={frac}
                x1={padX}
                x2={width - padX}
                y1={y}
                y2={y}
                stroke="currentColor"
                strokeDasharray="3 4"
                className="text-border/45"
              />
            );
          })}

          <path d={incArea} fill="url(#finIncArea)" />
          <path d={expArea} fill="url(#finExpArea)" />
          <path
            d={incPath}
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d={expPath}
            fill="none"
            stroke="#a855f7"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {coords.map((pt, idx) => (
            <g
              key={pt.monthKey}
              onMouseEnter={() => setActiveIdx(idx)}
              onMouseLeave={() => setActiveIdx(null)}
              className="cursor-pointer"
            >
              <rect x={pt.x - 24} y={padTop} width={48} height={plotH} fill="transparent" />
              <circle
                cx={pt.x}
                cy={pt.incY}
                r={activeIdx === idx ? 5 : 3.5}
                fill="#38bdf8"
                stroke="#0f172a"
                strokeWidth="1.5"
              />
              <circle
                cx={pt.x}
                cy={pt.expY}
                r={activeIdx === idx ? 5 : 3.5}
                fill="#a855f7"
                stroke="#0f172a"
                strokeWidth="1.5"
              />
              <text
                x={pt.x}
                y={height - 6}
                textAnchor="middle"
                className="fill-text-tertiary text-[11px] font-medium"
              >
                {pt.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
