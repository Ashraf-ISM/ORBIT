import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { listLoans } from '@/features/finance/server/queries';
import { LoansClient } from '@/features/finance/components/loans-client';

export const metadata: Metadata = { title: 'Loans & Liabilities' };

export default async function FinanceLoansPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const loans = await listLoans();

  return (
    <LoansClient
      loans={loans}
      defaultCurrency={ctx.profile.default_currency}
      todayLocal={today}
    />
  );
}
