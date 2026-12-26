import { SETTINGS_NAV_ITEMS } from '@/config/navigation';
import { PageHeader } from '@/components/shared/page-header';
import { SubNavTabs } from '@/components/shared/sub-nav-tabs';

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Manage your profile, theme, notifications, privacy controls, security, and account data."
      />
      <SubNavTabs label="Settings sections" items={SETTINGS_NAV_ITEMS} />
      <div>{children}</div>
    </div>
  );
}
