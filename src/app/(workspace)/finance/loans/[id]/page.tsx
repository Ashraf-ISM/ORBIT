import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import {
  getLoanDetail,
  listAccountsWithBalances,
  listCategories,
} from '@/features/finance/server/queries';
import { LoanDetailClient } from '@/features/finance/components/loan-detail-client';

export const metadata: Metadata = { title: 'Loan Detail' };

export default async function FinanceLoanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);

  const [detail, accounts, categories] = await Promise.all([
    getLoanDetail(id),
    listAccountsWithBalances(false),
    listCategories(false),
  ]);

  if (!detail) notFound();

  const sameCurrencyAccounts = accounts.filter((a) => a.currency === detail.loan.currency);
  const expenseCategories = categories.filter((c) => c.kind === 'expense');

  return (
    <LoanDetailClient
      loan={detail.loan}
      payments={detail.payments}
      sameCurrencyAccounts={sameCurrencyAccounts}
      expenseCategories={expenseCategories}
      todayLocal={today}
    />
  );
}
