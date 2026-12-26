import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import {
  listAccountsWithBalances,
  listCategories,
  listRecurringRules,
} from '@/features/finance/server/queries';
import { RecurringClient } from '@/features/finance/components/recurring-client';

export const metadata: Metadata = { title: 'Recurring Bills & Rules' };

export default async function FinanceRecurringPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const [rules, accounts, categories] = await Promise.all([
    listRecurringRules(),
    listAccountsWithBalances(true),
    listCategories(false),
  ]);

  return (
    <RecurringClient
      rules={rules}
      accounts={accounts}
      categories={categories}
      todayLocal={today}
    />
  );
}
