import { FINANCE_SUB_NAV } from '@/config/navigation';
import { PageHeader } from '@/components/shared/page-header';
import { SubNavTabs } from '@/components/shared/sub-nav-tabs';

export default function FinanceLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Personal Finance"
        description="Fixed-precision multi-currency accounts, transactions, transfers, budgets, savings goals, loans, and analytics."
      />
      <SubNavTabs label="Finance views" items={FINANCE_SUB_NAV} />
      <div>{children}</div>
    </div>
  );
}
