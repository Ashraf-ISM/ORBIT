'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils/cn';

export interface SubNavTab {
  id: string;
  label: string;
  href: string;
  exact?: boolean;
  badge?: number;
}

export function SubNavTabs({
  label,
  items,
}: {
  label: string;
  items: readonly SubNavTab[];
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label={label}
      className="orbit-glass-pill -mt-1 inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-[14px] p-1"
    >
      {items.map((tab) => {
        const active = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.id}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[10px] px-3.5 text-[0.875rem] font-medium transition-all duration-[var(--duration-fast)]',
              active
                ? 'orbit-nav-active text-primary dark:text-white'
                : 'text-text-secondary hover:bg-[var(--glass-bg-subtle)] hover:text-text-primary',
            )}
          >
            <span>{tab.label}</span>
            {typeof tab.badge === 'number' && tab.badge > 0 ? (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums',
                  active
                    ? 'bg-primary/15 text-primary dark:bg-white/20 dark:text-white'
                    : 'bg-[var(--glass-bg-subtle)] text-text-secondary',
                )}
              >
                {tab.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
