import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { getEntitlements } from '@/lib/entitlements';
import { listAccountsWithBalances } from '@/features/finance/server/queries';
import { AccountsClient } from '@/features/finance/components/accounts-client';

export const metadata: Metadata = { title: 'Finance Accounts' };

export default async function FinanceAccountsPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const [accounts, entitlements] = await Promise.all([
    listAccountsWithBalances(true),
    getEntitlements(),
  ]);

  return (
    <AccountsClient
      accounts={accounts}
      defaultCurrency={ctx.profile.default_currency}
      todayLocal={today}
      accountLimit={entitlements.features['finance.accounts']?.limit ?? null}
    />
  );
}
