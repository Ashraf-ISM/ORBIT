import * as React from 'react';
import { cn } from '@/lib/utils/cn';

export interface OrbitLogoProps {
  showWordmark?: boolean;
  size?: number;
  className?: string;
}

/**
 * Original ORBIT visual identity: luminous cyan-indigo-violet orbital ring.
 */
export function OrbitLogo({ showWordmark = true, size = 24, className }: OrbitLogoProps) {
  const gradId = React.useId();

  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_0_8px_rgb(99_102_241/0.45)]"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="55%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <circle cx="16" cy="16" r="10.5" stroke={`url(#${gradId})`} strokeWidth="2.8" />
        <circle cx="23.5" cy="8.5" r="3" fill={`url(#${gradId})`} />
      </svg>
      {showWordmark ? (
        <span className="text-[1rem] font-bold tracking-[0.08em] text-text-primary uppercase">
          ORBIT
        </span>
      ) : null}
    </span>
  );
}
