import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>;

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <div className="relative">
        <select
          ref={ref}
          className={cn(
            'min-h-11 w-full appearance-none rounded-[10px] border border-border-strong bg-surface py-2 pr-10 pl-3.5 text-[max(1rem,0.9375rem)] text-text-primary transition-colors',
            'hover:border-text-secondary disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:opacity-60',
            'aria-[invalid=true]:border-danger',
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-text-secondary"
          aria-hidden="true"
        />
      </div>
    );
  },
);
Select.displayName = 'Select';
