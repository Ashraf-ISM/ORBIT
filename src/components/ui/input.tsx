import * as React from 'react';
import { cn } from '@/lib/utils/cn';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = 'text', ...props }, ref) => {
    return (
      <input
        ref={ref}
        type={type}
        className={cn(
          'flex min-h-11 w-full rounded-[10px] border border-border-strong bg-surface px-3.5 py-2 text-[max(1rem,0.9375rem)] text-text-primary placeholder:text-text-tertiary transition-colors duration-[var(--duration-fast)]',
          'hover:border-text-secondary disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:opacity-60',
          'aria-[invalid=true]:border-danger aria-[invalid=true]:bg-danger-soft/30',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';
