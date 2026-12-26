import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { listBudgetsWithStatus, listCategories } from '@/features/finance/server/queries';
import { BudgetsClient } from '@/features/finance/components/budgets-client';

export const metadata: Metadata = { title: 'Budgets' };

export default async function FinanceBudgetsPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const [budgets, categories] = await Promise.all([
    listBudgetsWithStatus(),
    listCategories(false),
  ]);

  return (
    <BudgetsClient
      budgets={budgets}
      expenseCategories={categories.filter((c) => c.kind === 'expense')}
      defaultCurrency={ctx.profile.default_currency}
      todayLocal={today}
    />
  );
}
