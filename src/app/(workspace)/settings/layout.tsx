import { SETTINGS_NAV_ITEMS } from '@/config/navigation';
import { PageHeader } from '@/components/shared/page-header';
import { SubNavTabs } from '@/components/shared/sub-nav-tabs';
import { getSessionUser } from '@/lib/auth/session';
import { isCurrentUserAdmin } from '@/features/billing/server/admin-access';

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  const items = isCurrentUserAdmin(user?.email)
    ? [...SETTINGS_NAV_ITEMS, { id: 'admin', label: 'Owner Grants', href: '/settings/admin' }]
    : SETTINGS_NAV_ITEMS;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your profile, theme, notifications, privacy controls, security, and account data."
      />
      <SubNavTabs label="Settings sections" items={items} />
      <div>{children}</div>
    </div>
  );
}
