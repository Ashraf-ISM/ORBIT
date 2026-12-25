import * as React from 'react';
import { formatMoney, type DecimalString } from '@/lib/money';
import { cn } from '@/lib/utils/cn';

export interface MoneyTextProps {
  /** Strictly decimal string — never accepts JS `number` (D-003). */
  amount: DecimalString;
  currency: string;
  locale?: string;
  showPlusSign?: boolean;
  tone?: 'default' | 'income' | 'expense';
  className?: string;
}

export function MoneyText({
  amount,
  currency,
  locale,
  showPlusSign = false,
  tone = 'default',
  className,
}: MoneyTextProps) {
  const formatted = formatMoney({ amount, currency }, { locale, showPlusSign });

  return (
    <span
      className={cn(
        'tabular-nums font-medium',
        tone === 'income' && 'text-success',
        tone === 'expense' && 'text-text-primary',
        className,
      )}
    >
      {formatted}
    </span>
  );
}
