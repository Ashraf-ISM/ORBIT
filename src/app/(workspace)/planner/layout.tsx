import { PLANNER_SUB_NAV } from '@/config/navigation';
import { PageHeader } from '@/components/shared/page-header';
import { SubNavTabs } from '@/components/shared/sub-nav-tabs';

export default function PlannerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Planner"
        description="Plan your day, organize tasks across lists and Kanban, schedule calendar events, and run focus sessions."
      />
      <SubNavTabs label="Planner views" items={PLANNER_SUB_NAV} />
      <div>{children}</div>
    </div>
  );
}
