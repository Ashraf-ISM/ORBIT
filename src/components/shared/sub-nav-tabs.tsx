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
      className="-mt-2 flex gap-1 overflow-x-auto border-b border-border pb-2"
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
              'inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-[8px] px-3 text-[0.875rem] font-medium transition-colors',
              active
                ? 'bg-primary-soft text-primary'
                : 'text-text-secondary hover:bg-surface-sunken hover:text-text-primary',
            )}
          >
            <span>{tab.label}</span>
            {typeof tab.badge === 'number' && tab.badge > 0 ? (
              <span className="rounded-full bg-surface-raised px-1.5 py-0.5 text-[0.6875rem] font-semibold tabular-nums text-text-secondary">
                {tab.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
