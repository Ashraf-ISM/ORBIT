import * as React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils/cn';

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  helper?: string;
  deltaText?: string;
  deltaDirection?: 'up' | 'down' | 'flat';
  deltaTone?: 'positive' | 'negative' | 'neutral';
  icon?: React.ReactNode;
  className?: string;
}

export function StatCard({
  label,
  value,
  helper,
  deltaText,
  deltaDirection = 'flat',
  deltaTone = 'neutral',
  icon,
  className,
}: StatCardProps) {
  return (
    <Card className={className}>
      <CardContent className="p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[0.8125rem] font-medium text-text-secondary">{label}</span>
          {icon ? (
            <span className="text-text-tertiary" aria-hidden="true">
              {icon}
            </span>
          ) : null}
        </div>
        <div className="mt-2 text-[1.75rem] font-semibold leading-[1.15] tracking-tight tabular-nums text-text-primary">
          {value}
        </div>
        {helper ? (
          <p className="mt-1.5 text-[0.75rem] text-text-secondary">{helper}</p>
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
