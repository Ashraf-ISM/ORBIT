import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.75rem] font-medium leading-5 whitespace-nowrap backdrop-blur-sm',
  {
    variants: {
      variant: {
        default: 'bg-[var(--glass-bg-subtle)] text-text-secondary border border-[var(--glass-border)]',
        primary: 'bg-primary-soft text-primary border border-primary/20',
        ai: 'bg-accent-ai-soft text-accent-ai border border-accent-ai/25',
        success: 'bg-success-soft text-success border border-success/20',
        warning: 'bg-warning-soft text-warning border border-warning/20',
        danger: 'bg-danger-soft text-danger border border-danger/20',
        info: 'bg-info-soft text-info border border-info/20',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
