'use client';

import * as React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useOrbitTheme } from '@/components/shared/theme-provider';
import { cn } from '@/lib/utils/cn';

export function ThemeToggleButton({ className }: { className?: string }) {
  const { theme, resolvedSystem, setTheme } = useOrbitTheme();
  const effectiveTheme = theme === 'system' ? resolvedSystem : theme;
  const nextTheme = effectiveTheme === 'dark' ? 'light' : 'dark';

  return (
    <button
      type="button"
      onClick={() => setTheme(nextTheme)}
      aria-label={`Switch to ${nextTheme} theme`}
      title={`Switch to ${nextTheme} theme`}
      className={cn(
        'orbit-glass-pill inline-flex h-10 w-10 items-center justify-center rounded-full text-text-secondary transition-all duration-[var(--duration-fast)] hover:border-[var(--glass-border-hover)] hover:text-text-primary cursor-pointer',
        className,
      )}
    >
      <Sun className="hidden h-4 w-4 dark:block" aria-hidden="true" />
      <Moon className="block h-4 w-4 dark:hidden" aria-hidden="true" />
    </button>
  );
}
