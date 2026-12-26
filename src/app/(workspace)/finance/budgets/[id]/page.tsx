import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getBudgetDetail, listCategories } from '@/features/finance/server/queries';
import { BudgetDetailClient } from '@/features/finance/components/budget-detail-client';

export const metadata: Metadata = { title: 'Budget Detail' };

export default async function FinanceBudgetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  await requireWorkspaceContext();

  const [budget, categories] = await Promise.all([
    getBudgetDetail(id),
    listCategories(false),
  ]);

  if (!budget) notFound();

  return (
    <BudgetDetailClient
      budget={budget}
      expenseCategories={categories.filter((c) => c.kind === 'expense')}
    />
  );
}
