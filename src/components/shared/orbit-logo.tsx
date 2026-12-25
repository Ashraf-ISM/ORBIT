import * as React from 'react';
import { cn } from '@/lib/utils/cn';

export interface OrbitLogoProps {
  showWordmark?: boolean;
  size?: number;
  className?: string;
}

/**
 * Original ORBIT visual identity: a thin ring with a single offset orbital body.
 */
export function OrbitLogo({ showWordmark = true, size = 24, className }: OrbitLogoProps) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0 text-primary"
      >
        <circle cx="16" cy="16" r="10.5" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="23.5" cy="8.5" r="3" fill="currentColor" />
      </svg>
      {showWordmark ? (
        <span className="text-[0.9375rem] font-semibold tracking-[0.06em] text-text-primary uppercase">
          ORBIT
        </span>
      ) : null}
    </span>
  );
}
