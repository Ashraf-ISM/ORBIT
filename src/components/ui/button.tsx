import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-[10px] font-medium transition-colors duration-[var(--duration-fast)] ease-[var(--ease-standard)] select-none disabled:pointer-events-none disabled:opacity-50 cursor-pointer whitespace-nowrap',
  {
    variants: {
      variant: {
        primary:
          'bg-primary text-primary-foreground hover:opacity-92 active:opacity-85 shadow-[var(--shadow-1)]',
        secondary:
          'bg-surface text-text-primary border border-border hover:bg-surface-sunken active:bg-surface-sunken',
        ghost: 'bg-transparent text-text-secondary hover:bg-surface-sunken hover:text-text-primary',
        destructive:
          'bg-danger text-danger-foreground hover:opacity-92 active:opacity-85 shadow-[var(--shadow-1)]',
        ai: 'bg-accent-ai text-accent-ai-foreground hover:opacity-92 active:opacity-85 shadow-[var(--shadow-1)]',
        link: 'bg-transparent text-primary underline-offset-4 hover:underline px-0 min-h-0',
      },
      size: {
        sm: 'min-h-9 px-3 text-[0.8125rem]',
        md: 'min-h-10 px-4 text-[0.875rem]',
        lg: 'min-h-11 px-5 text-[0.9375rem]',
        icon: 'min-h-10 min-w-10 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
  loadingLabel?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      isLoading = false,
      loadingLabel,
      disabled,
      type = 'button',
      children,
      ...props
    },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        aria-busy={isLoading || undefined}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{loadingLabel ?? children}</span>
          </>
        ) : (
          children
        )}
      </button>
    );
  },
);
Button.displayName = 'Button';
