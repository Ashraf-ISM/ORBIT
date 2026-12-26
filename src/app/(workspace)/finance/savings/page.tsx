import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { listAccountsWithBalances, listSavingsGoals } from '@/features/finance/server/queries';
import { SavingsClient } from '@/features/finance/components/savings-client';

export const metadata: Metadata = { title: 'Savings Goals' };

export default async function FinanceSavingsPage() {
  const ctx = await requireWorkspaceContext();
  const [goals, accounts] = await Promise.all([
    listSavingsGoals(),
    listAccountsWithBalances(false),
  ]);

  return (
    <SavingsClient
      goals={goals}
      accounts={accounts}
      defaultCurrency={ctx.profile.default_currency}
    />
  );
}
