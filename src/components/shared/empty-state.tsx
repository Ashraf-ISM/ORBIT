import * as React from 'react';
import { cn } from '@/lib/utils/cn';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[14px] border border-dashed border-border bg-surface px-6 py-12 text-center',
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-sunken text-text-secondary"
      >
        {icon}
      </div>
      <h2 className="mt-4 text-[1.0625rem] font-semibold text-text-primary">{title}</h2>
      <p className="mt-1.5 max-w-md text-[0.875rem] text-text-secondary">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
