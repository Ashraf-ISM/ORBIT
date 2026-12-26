import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { remaining } from '@/lib/entitlements';
import {
  listAccountsWithBalances,
  listCategories,
  listImportBatches,
} from '@/features/finance/server/queries';
import { ImportClient } from '@/features/finance/components/import-client';

export const metadata: Metadata = { title: 'Import Transactions CSV' };

export default async function FinanceImportPage() {
  await requireWorkspaceContext();
  const [accounts, categories, batches, remainingQuota] = await Promise.all([
    listAccountsWithBalances(true),
    listCategories(false),
    listImportBatches(),
    remaining('finance.csv_import'),
  ]);

  return (
    <ImportClient
      accounts={accounts}
      categories={categories}
      batches={batches}
      remainingQuotaInitial={remainingQuota}
      serverNowIso={new Date().toISOString()}
    />
  );
}
