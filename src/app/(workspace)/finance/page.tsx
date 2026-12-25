import type { Metadata } from 'next';
import { ModuleComingSoon } from '@/components/shared/module-coming-soon';

export const metadata: Metadata = { title: 'Finance' };

export default function FinancePage() {
  return (
    <ModuleComingSoon
      title="Personal Finance"
      description="Fixed-precision decimal accounting for accounts, transactions, transfers, budgets, savings goals, and loans."
      phase={3}
      plannedCapabilities={[
        'Multi-account balances (cash, bank, wallet, credit card)',
        'Transactions with search, filters, audit trail & CSV import/export',
        'Transfers excluded from income/expense analytics',
        'Monthly & custom budgets, savings goals, loans & EMIs',
      ]}
    />
  );
}
