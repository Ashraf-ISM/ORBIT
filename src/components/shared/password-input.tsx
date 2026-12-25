'use client';

import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, type InputProps } from '@/components/ui/input';
import { cn } from '@/lib/utils/cn';

export interface PasswordInputProps extends Omit<InputProps, 'type'> {
  autoComplete: 'current-password' | 'new-password';
}

/**
 * Accessible password input following Modern Web Guidance:
 * - Allows pasting & password managers (never blocks paste)
 * - Explicit `autocomplete` (`current-password` vs `new-password`)
 * - Accessible Show/Hide `<button type="button" aria-pressed>` with screen-reader warning
 */
export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ className, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    const warningId = React.useId();

    return (
      <div className="relative">
        <Input
          ref={ref}
          type={visible ? 'text' : 'password'}
          spellCheck={false}
          className={cn('pr-12', className)}
          {...props}
        />
        <span id={warningId} className="visually-hidden">
          Warning: this displays your password on screen.
        </span>
        <button
          type="button"
          aria-pressed={visible}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-describedby={warningId}
          onClick={() => setVisible((prev) => !prev)}
          className="absolute top-1/2 right-1.5 inline-flex min-h-9 min-w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[8px] text-text-secondary hover:bg-surface-sunken hover:text-text-primary"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>
    );
  },
);
PasswordInput.displayName = 'PasswordInput';
