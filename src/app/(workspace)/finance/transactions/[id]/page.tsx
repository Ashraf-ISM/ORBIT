import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireWorkspaceContext } from '@/lib/auth/session';
import {
  getTransactionDetail,
  listAccountsWithBalances,
  listCategories,
} from '@/features/finance/server/queries';
import { TransactionDetailClient } from '@/features/finance/components/transaction-detail-client';

export const metadata: Metadata = { title: 'Transaction Detail' };

export default async function FinanceTransactionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireWorkspaceContext();

  const [detail, accounts, categories] = await Promise.all([
    getTransactionDetail(id),
    listAccountsWithBalances(true),
    listCategories(true),
  ]);

  if (!detail) notFound();

  return (
    <TransactionDetailClient
      transaction={detail.transaction}
      auditLogs={detail.auditLogs}
      accounts={accounts}
      categories={categories}
    />
  );
}
