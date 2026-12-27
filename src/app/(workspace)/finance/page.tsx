import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { getFinanceOverview, listCategories } from '@/features/finance/server/queries';
import { FinanceOverviewClient } from '@/features/finance/components/finance-overview-client';

export const metadata: Metadata = { title: 'Finance' };

export default async function FinanceOverviewPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const [overview, categories] = await Promise.all([
    getFinanceOverview(today),
    listCategories(false),
  ]);

  return (
    <FinanceOverviewClient
      todayLocal={today}
      defaultCurrency={ctx.profile.default_currency}
      accounts={overview.accounts}
      activeAccounts={overview.activeAccounts}
      categories={categories}
      liquidByCurrency={overview.liquidByCurrency}
      netWorthByCurrency={overview.netWorthByCurrency}
      monthlySummary={overview.monthlySummary}
      activeBudgets={overview.activeBudgets}
      savingsGoals={overview.savingsGoals}
      activeLoans={overview.activeLoans}
      upcomingPayments={overview.upcomingPayments}
      recentTransactions={overview.recentTransactions}
      expenseBreakdown={overview.expenseBreakdown}
      monthlyTrend={overview.monthlyTrend}
    />
  );
}
