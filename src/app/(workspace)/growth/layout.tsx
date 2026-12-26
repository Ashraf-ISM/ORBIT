import { GROWTH_SUB_NAV } from '@/config/navigation';
import { PageHeader } from '@/components/shared/page-header';
import { SubNavTabs } from '@/components/shared/sub-nav-tabs';

export default function GrowthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Growth"
        description="Build consistent habits with supportive tracking and turn long-term goals into milestones."
      />
      <SubNavTabs label="Growth sections" items={GROWTH_SUB_NAV} />
      <div>{children}</div>
    </div>
  );
}
