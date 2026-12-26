import { JOURNAL_SUB_NAV } from '@/config/navigation';
import { PageHeader } from '@/components/shared/page-header';
import { SubNavTabs } from '@/components/shared/sub-nav-tabs';

export default function JournalLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Private Journal"
        description="A calm, date-organized reflection space excluded from AI processing and global search by default."
      />
      <SubNavTabs label="Journal sections" items={JOURNAL_SUB_NAV} />
      <div>{children}</div>
    </div>
  );
}
