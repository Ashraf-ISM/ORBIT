import * as React from 'react';
import { cn } from '@/lib/utils/cn';

export interface UsageMeterProps {
  label: string;
  used: number;
  limit: number | null;
  unit?: string;
  className?: string;
}

export function UsageMeter({ label, used, limit, unit = '', className }: UsageMeterProps) {
  const id = React.useId();
  const pct = limit && limit > 0 ? Math.min(Math.round((used / limit) * 100), 100) : 0;
  const isNearLimit = limit !== null && pct >= 80 && pct < 100;
  const isAtLimit = limit !== null && used >= limit;

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2 text-[0.8125rem]">
        <label htmlFor={id} className="font-medium text-text-primary">
          {label}
        </label>
        <span className="tabular-nums text-text-secondary">
          {used.toLocaleString('en-IN')}
          {unit ? ` ${unit}` : ''}
          {limit !== null
            ? ` / ${limit.toLocaleString('en-IN')}${unit ? ` ${unit}` : ''}`
            : ' (Unlimited)'}
        </span>
      </div>
      {limit !== null ? (
        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-sunken">
          <progress id={id} value={used} max={limit} className="visually-hidden">
            {pct}%
          </progress>
          <div
            aria-hidden="true"
            style={{ width: `${pct}%` }}
            className={cn(
              'h-full rounded-full transition-all duration-[var(--duration-base)]',
              isAtLimit ? 'bg-danger' : isNearLimit ? 'bg-warning' : 'bg-primary',
            )}
          />
        </div>
      ) : null}
    </div>
  );
}
