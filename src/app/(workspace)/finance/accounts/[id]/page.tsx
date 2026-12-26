import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import {
  getAccountDetailWithLedger,
  listAccountsWithBalances,
  listCategories,
} from '@/features/finance/server/queries';
import { AccountDetailClient } from '@/features/finance/components/account-detail-client';

export const metadata: Metadata = { title: 'Account Ledger' };

export default async function FinanceAccountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);

  const [detail, allAccounts, categories] = await Promise.all([
    getAccountDetailWithLedger(id),
    listAccountsWithBalances(true),
    listCategories(false),
  ]);

  if (!detail) notFound();

  return (
    <AccountDetailClient
      account={detail.account}
      allAccounts={allAccounts}
      categories={categories}
      ledger={detail.ledger}
      hasReferences={detail.hasReferences}
      todayLocal={today}
    />
  );
}
