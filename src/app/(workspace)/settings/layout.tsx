import Link from 'next/link';
import { SETTINGS_NAV_ITEMS } from '@/config/navigation';
import { PageHeader } from '@/components/shared/page-header';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your profile, theme, privacy controls, security, and account data."
      />

      <nav aria-label="Settings sections" className="-mt-2 flex gap-1 overflow-x-auto border-b border-border pb-2">
        {SETTINGS_NAV_ITEMS.map((tab) => (
          <Link
            key={tab.id}
            href={tab.href}
            className="inline-flex min-h-9 shrink-0 items-center rounded-[8px] px-3 text-[0.875rem] font-medium text-text-secondary hover:bg-surface-sunken hover:text-text-primary"
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      <div>{children}</div>
    </div>
  );
}
