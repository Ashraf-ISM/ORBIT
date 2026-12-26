import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireWorkspaceContext } from '@/lib/auth/session';
import {
  getTransactionDetail,
  listAccountsWithBalances,
  listCategories,
} from '@/features/finance/server/queries';
import {
  listDocuments,
  listTransactionAttachments,
} from '@/features/vault/server/documents-queries';
import { TransactionDetailClient } from '@/features/finance/components/transaction-detail-client';

export const metadata: Metadata = { title: 'Transaction Detail' };

export default async function FinanceTransactionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireWorkspaceContext();
  if (!z.string().uuid().safeParse(id).success) notFound();

  const [detail, accounts, categories, attachments, availableDocuments] = await Promise.all([
    getTransactionDetail(id),
    listAccountsWithBalances(true),
    listCategories(true),
    listTransactionAttachments(id),
    listDocuments(),
  ]);

  if (!detail) notFound();

  return (
    <TransactionDetailClient
      transaction={detail.transaction}
      auditLogs={detail.auditLogs}
      accounts={accounts}
      categories={categories}
      attachments={attachments}
      availableDocuments={availableDocuments}
    />
  );
}
