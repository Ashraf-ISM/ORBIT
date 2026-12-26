import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { isValidLocalDate, todayLocal } from '@/lib/dates';
import {
  listAccountsWithBalances,
  listCategories,
  listTransactions,
  listTransfers,
  type TransactionFilters,
} from '@/features/finance/server/queries';
import { TransactionsClient } from '@/features/finance/components/transactions-client';

export const metadata: Metadata = { title: 'Transactions' };

export default async function FinanceTransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const sp = await searchParams;

  const str = (key: string) => {
    const val = sp[key];
    return typeof val === 'string' && val.trim() ? val.trim() : undefined;
  };

  const fromRaw = str('from');
  const toRaw = str('to');
  const typeRaw = str('type');

  const filters: TransactionFilters = {
    from: fromRaw && isValidLocalDate(fromRaw) ? fromRaw : undefined,
    to: toRaw && isValidLocalDate(toRaw) ? toRaw : undefined,
    accountId: str('accountId'),
    categoryId: str('categoryId'),
    type: typeRaw === 'income' || typeRaw === 'expense' ? typeRaw : undefined,
    q: str('q'),
    tag: str('tag'),
    cursor: str('cursor'),
    limit: 50,
  };

  const [txResult, transfers, accounts, categories] = await Promise.all([
    listTransactions(filters),
    listTransfers(30),
    listAccountsWithBalances(true),
    listCategories(true),
  ]);

  return (
    <TransactionsClient
      items={txResult.items}
      nextCursor={txResult.nextCursor}
      totalsByCurrency={txResult.totalsByCurrency}
      transfers={transfers}
      accounts={accounts}
      categories={categories}
      initialFilters={filters}
      todayLocal={today}
    />
  );
}
