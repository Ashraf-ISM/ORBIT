import { CAREER_SUB_NAV } from '@/config/navigation';
import { PageHeader } from '@/components/shared/page-header';
import { SubNavTabs } from '@/components/shared/sub-nav-tabs';

export default function CareerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Career & Skills"
        description="Track skills and practice logs, projects and portfolio records, certifications, resumes, and interview stages."
      />
      <SubNavTabs label="Career sections" items={CAREER_SUB_NAV} />
      <div>{children}</div>
    </div>
  );
}
