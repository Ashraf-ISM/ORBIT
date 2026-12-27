import * as React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils/cn';

export type StatCardTone = 'default' | 'blue' | 'emerald' | 'rose' | 'violet';

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  helper?: string;
  deltaText?: string;
  deltaDirection?: 'up' | 'down' | 'flat';
  deltaTone?: 'positive' | 'negative' | 'neutral';
  icon?: React.ReactNode;
  tone?: StatCardTone;
  className?: string;
}

const TONE_CLASS: Record<StatCardTone, string> = {
  default: 'orbit-glass orbit-glass-hover',
  blue: 'orbit-glass-kpi-blue orbit-glass-hover',
  emerald: 'orbit-glass-kpi-emerald orbit-glass-hover',
  rose: 'orbit-glass-kpi-rose orbit-glass-hover',
  violet: 'orbit-glass-kpi-violet orbit-glass-hover',
};

const ICON_BADGE_CLASS: Record<StatCardTone, string> = {
  default: 'bg-[var(--glass-bg-subtle)] text-text-secondary border-[var(--glass-border)]',
  blue: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-400/30',
  emerald: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-400/30',
  rose: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-400/30',
  violet: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-400/30',
};

export function StatCard({
  label,
  value,
  helper,
  deltaText,
  deltaDirection = 'flat',
  deltaTone = 'neutral',
  icon,
  tone = 'default',
  className,
}: StatCardProps) {
  return (
    <Card className={cn(TONE_CLASS[tone], 'rounded-[18px]', className)}>
      <CardContent className="p-5">
        <div className="flex items-start gap-3">
          {icon ? (
            <span
              className={cn(
                'flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] border backdrop-blur-sm',
                ICON_BADGE_CLASS[tone],
              )}
              aria-hidden="true"
            >
              {icon}
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <span className="block truncate text-[0.8125rem] font-medium text-text-secondary">
              {label}
            </span>
            <div className="mt-1 text-[1.625rem] font-bold leading-[1.15] tracking-tight tabular-nums text-text-primary">
              {value}
            </div>
          </div>
        </div>
        {helper ? (
          <p className="mt-2.5 text-[0.75rem] text-text-secondary">{helper}</p>
        ) : null}
        {deltaText ? (
          <div
            className={cn(
              'mt-2 inline-flex items-center gap-1 text-[0.75rem] font-medium',
              deltaTone === 'positive' && 'text-success',
              deltaTone === 'negative' && 'text-danger',
              deltaTone === 'neutral' && 'text-text-secondary',
            )}
          >
            {deltaDirection === 'up' ? (
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : deltaDirection === 'down' ? (
              <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{deltaText}</span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
