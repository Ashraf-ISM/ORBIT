'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Copy,
  Download,
  Plus,
  Search,
  Tags,
  Trash2,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MoneyText } from '@/components/shared/money-text';
import { EmptyState } from '@/components/shared/empty-state';
import { QuickTransactionDialog } from '@/features/finance/components/quick-transaction-dialog';
import { PAYMENT_METHOD_LABELS, TRANSACTION_SOURCE_LABELS } from '@/features/finance/components/finance-labels';
import {
  bulkDeleteTransactionsAction,
  bulkRecategorizeTransactionsAction,
  deleteTransferAction,
  duplicateTransactionAction,
} from '@/features/finance/server/actions';
import type {
  AccountWithBalance,
  CategoryRow,
  TransactionFilters,
  TransactionItem,
  TransferItem,
} from '@/features/finance/server/queries';
import type { DecimalString } from '@/lib/money';

export function TransactionsClient({
  items,
  nextCursor,
  totalsByCurrency,
  transfers,
  accounts,
  categories,
  initialFilters,
  todayLocal,
}: {
  items: TransactionItem[];
  nextCursor: string | null;
  totalsByCurrency: Record<
    string,
    { income: DecimalString; expense: DecimalString; net: DecimalString; count: number }
  >;
  transfers: TransferItem[];
  accounts: AccountWithBalance[];
  categories: CategoryRow[];
  initialFilters: TransactionFilters;
  todayLocal: string;
}) {
  const router = useRouter();
  const [from, setFrom] = React.useState(initialFilters.from ?? '');
  const [to, setTo] = React.useState(initialFilters.to ?? '');
  const [accountId, setAccountId] = React.useState(initialFilters.accountId ?? '');
  const [categoryId, setCategoryId] = React.useState(initialFilters.categoryId ?? '');
  const [type, setType] = React.useState(initialFilters.type ?? '');
  const [q, setQ] = React.useState(initialFilters.q ?? '');
  const [tag, setTag] = React.useState(initialFilters.tag ?? '');

  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [bulkCatId, setBulkCatId] = React.useState('');
  const [bulkBusy, setBulkBusy] = React.useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = React.useState(false);

  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [dialogMode, setDialogMode] = React.useState<'expense' | 'income' | 'transfer'>('expense');
  const [deleteTransferTarget, setDeleteTransferTarget] = React.useState<TransferItem | null>(null);
  const [deletingTransfer, setDeletingTransfer] = React.useState(false);

  const buildFilterQuery = (extraCursor?: string) => {
    const sp = new URLSearchParams();
    if (from) sp.set('from', from);
    if (to) sp.set('to', to);
    if (accountId) sp.set('accountId', accountId);
    if (categoryId) sp.set('categoryId', categoryId);
    if (type) sp.set('type', type);
    if (q.trim()) sp.set('q', q.trim());
    if (tag.trim()) sp.set('tag', tag.trim());
    if (extraCursor) sp.set('cursor', extraCursor);
    return sp.toString();
  };

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedIds(new Set());
    const qs = buildFilterQuery();
    router.push(qs ? `/finance/transactions?${qs}` : '/finance/transactions');
  };

  const clearFilters = () => {
    setFrom('');
    setTo('');
    setAccountId('');
    setCategoryId('');
    setType('');
    setQ('');
    setTag('');
    setSelectedIds(new Set());
    router.push('/finance/transactions');
  };

  const exportUrl = React.useMemo(() => {
    const sp = new URLSearchParams();
    if (initialFilters.from) sp.set('from', initialFilters.from);
    if (initialFilters.to) sp.set('to', initialFilters.to);
    if (initialFilters.accountId) sp.set('accountId', initialFilters.accountId);
    if (initialFilters.categoryId) sp.set('categoryId', initialFilters.categoryId);
    if (initialFilters.type) sp.set('type', initialFilters.type);
    if (initialFilters.q) sp.set('q', initialFilters.q);
    if (initialFilters.tag) sp.set('tag', initialFilters.tag);
    const qs = sp.toString();
    return qs ? `/api/finance/transactions/export?${qs}` : '/api/finance/transactions/export';
  }, [initialFilters]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === items.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((i) => i.id)));
    }
  };

  const handleDuplicate = async (id: string) => {
    const res = await duplicateTransactionAction({ id, transactionDate: todayLocal });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Duplicated transaction onto ${todayLocal}.`);
    router.refresh();
  };

  const handleBulkRecategorize = async () => {
    if (selectedIds.size === 0) return;
    setBulkBusy(true);
    const res = await bulkRecategorizeTransactionsAction({
      ids: [...selectedIds],
      categoryId: bulkCatId || null,
    });
    setBulkBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Updated ${res.data.updatedCount} matching transaction(s).`);
    setSelectedIds(new Set());
    router.refresh();
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    setBulkBusy(true);
    const res = await bulkDeleteTransactionsAction({ ids: [...selectedIds] });
    setBulkBusy(false);
    setBulkDeleteOpen(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Deleted ${res.data.deletedCount} transaction(s).`);
    setSelectedIds(new Set());
    router.refresh();
  };

  const handleDeleteTransfer = async () => {
    if (!deleteTransferTarget) return;
    setDeletingTransfer(true);
    const res = await deleteTransferAction({ id: deleteTransferTarget.id });
    setDeletingTransfer(false);
    setDeleteTransferTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Transfer deleted and account balances reconciled.');
    router.refresh();
  };

  const activeCategories = categories.filter((c) => !c.archived_at);
  const currencies = Object.keys(totalsByCurrency);

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setDialogMode('expense');
              setDialogOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Expense
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setDialogMode('income');
              setDialogOpen(true);
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Add Income
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={accounts.filter((a) => a.isActive).length < 2}
            onClick={() => {
              setDialogMode('transfer');
              setDialogOpen(true);
            }}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
            Record Transfer
          </Button>
        </div>

        <a
          href={exportUrl}
          className={buttonVariants({ variant: 'secondary', size: 'sm' })}
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Export CSV
        </a>
      </div>

      {/* Filter Bar */}
      <Card>
        <CardContent className="pt-5">
          <form onSubmit={applyFilters} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                aria-hidden="true"
              />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search description or notes…"
                aria-label="Search transactions"
                className="pl-9"
              />
            </div>

            <Select
              aria-label="Filter by account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
            >
              <option value="">All accounts</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.currency})
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">All categories</option>
              <option value="uncategorized">Uncategorized</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.kind})
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by type"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">All types</option>
              <option value="expense">Expenses</option>
              <option value="income">Income</option>
            </Select>

            <Input
              type="date"
              aria-label="From date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <Input
              type="date"
              aria-label="To date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />

            <div className="flex items-center gap-2">
              <Input
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Tag"
                aria-label="Filter by tag"
              />
              <Button type="submit" size="sm">
                Filter
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={clearFilters}>
                Reset
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Filtered Totals Strip per Currency (D-007) */}
      {currencies.length > 0 ? (
        <div className="flex flex-wrap gap-3">
          {currencies.map((curr) => {
            const tot = totalsByCurrency[curr]!;
            return (
              <div
                key={curr}
                className="flex flex-wrap items-center gap-3 rounded-[12px] border border-border bg-surface px-4 py-2.5 text-[0.8125rem]"
              >
                <Badge variant="default">
                  {curr} · {tot.count} tx
                </Badge>
                <span>
                  In:{' '}
                  <MoneyText amount={tot.income} currency={curr} tone="income" />
                </span>
                <span>
                  Out: <MoneyText amount={tot.expense} currency={curr} />
                </span>
                <span>
                  Net:{' '}
                  <MoneyText amount={tot.net} currency={curr} showPlusSign />
                </span>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Bulk Action Toolbar (FIN-14) */}
      {selectedIds.size > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-primary/40 bg-primary-soft/30 px-4 py-3">
          <span className="text-[0.875rem] font-medium text-text-primary">
            {selectedIds.size} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Choose category for bulk recategorize"
              value={bulkCatId}
              onChange={(e) => setBulkCatId(e.target.value)}
              className="w-48"
            >
              <option value="">Clear category (Uncategorized)</option>
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.kind})
                </option>
              ))}
            </Select>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              isLoading={bulkBusy}
              onClick={() => void handleBulkRecategorize()}
            >
              <Tags className="h-3.5 w-3.5" aria-hidden="true" />
              Recategorize
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={bulkBusy}
              onClick={() => setBulkDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete ({selectedIds.size})
            </Button>
          </div>
        </div>
      ) : null}

      {/* Transactions Table */}
      <Card>
        <CardHeader>
          <CardTitle>Transactions</CardTitle>
          <CardDescription>
            Showing {items.length} transaction{items.length === 1 ? '' : 's'} on this page. Transfers
            appear in the dedicated section below so they never inflate income or expenses.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {items.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-6 w-6" />}
              title="No matching transactions"
              description="Adjust your filters or record a new expense or income transaction."
              action={
                <Button
                  type="button"
                  onClick={() => {
                    setDialogMode('expense');
                    setDialogOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Record transaction
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[0.875rem]">
                <thead className="border-b border-border text-[0.75rem] uppercase text-text-tertiary">
                  <tr>
                    <th className="w-10 py-2.5 pr-2">
                      <input
                        type="checkbox"
                        aria-label="Select all transactions on page"
                        checked={selectedIds.size === items.length && items.length > 0}
                        onChange={toggleSelectAll}
                        className="h-4 w-4 accent-primary"
                      />
                    </th>
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 pr-3">Description</th>
                    <th className="py-2.5 pr-3">Category</th>
                    <th className="py-2.5 pr-3">Account</th>
                    <th className="py-2.5 pr-3 text-right">Amount</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {items.map((tx) => (
                    <tr key={tx.id} className="hover:bg-surface-sunken/40">
                      <td className="py-2.5 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Select transaction ${tx.description || tx.categoryName}`}
                          checked={selectedIds.has(tx.id)}
                          onChange={() => toggleSelect(tx.id)}
                          className="h-4 w-4 accent-primary"
                        />
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums text-text-secondary">
                        {tx.transactionDate}
                      </td>
                      <td className="max-w-[16rem] py-2.5 pr-3">
                        <Link
                          href={`/finance/transactions/${tx.id}`}
                          className="block truncate font-medium text-text-primary hover:text-primary"
                        >
                          {tx.description || tx.categoryName}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[0.75rem] text-text-tertiary">
                          {tx.paymentMethod ? (
                            <span>{PAYMENT_METHOD_LABELS[tx.paymentMethod]}</span>
                          ) : null}
                          {tx.source !== 'manual' ? (
                            <Badge variant="default">{TRANSACTION_SOURCE_LABELS[tx.source]}</Badge>
                          ) : null}
                          {tx.tags.slice(0, 3).map((tg) => (
                            <span key={tg}>#{tg}</span>
                          ))}
                        </div>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3">
                        <Badge variant="default">{tx.categoryName}</Badge>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 text-text-secondary">
                        <Link href={`/finance/accounts/${tx.accountId}`} className="hover:text-primary">
                          {tx.accountName}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap py-2.5 pr-3 text-right">
                        <MoneyText
                          amount={tx.type === 'income' ? tx.amount : `-${tx.amount}`}
                          currency={tx.currency}
                          tone={tx.type === 'income' ? 'income' : 'expense'}
                          showPlusSign={tx.type === 'income'}
                        />
                      </td>
                      <td className="whitespace-nowrap py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Duplicate transaction to today"
                            title="Duplicate to today"
                            onClick={() => void handleDuplicate(tx.id)}
                            className="h-8 w-8 min-h-8 min-w-8"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Link
                            href={`/finance/transactions/${tx.id}`}
                            className="text-[0.75rem] font-medium text-primary hover:underline px-1.5"
                          >
                            Edit
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {nextCursor ? (
            <div className="mt-4 flex justify-center">
              <Link
                href={`/finance/transactions?${buildFilterQuery(nextCursor)}`}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                Next page →
              </Link>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Recent Transfers Section */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-primary" aria-hidden="true" />
                Account Transfers ({transfers.length})
              </CardTitle>
              <CardDescription>
                Internal moves between your own accounts (excluded from income, expenses, and budgets).
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {transfers.length === 0 ? (
            <p className="text-[0.875rem] text-text-secondary">No transfers recorded yet.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {transfers.map((tr) => (
                <li key={tr.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[0.875rem] font-medium text-text-primary">
                      {tr.fromAccountName} → {tr.toAccountName}
                    </p>
                    <p className="text-[0.75rem] text-text-secondary">
                      {tr.transferDate}
                      {tr.description ? ` · ${tr.description}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right text-[0.875rem]">
                      <MoneyText amount={tr.fromAmount} currency={tr.fromCurrency} />
                      {tr.fromCurrency !== tr.toCurrency ? (
                        <span className="ml-1.5 text-text-secondary">
                          → <MoneyText amount={tr.toAmount} currency={tr.toCurrency} />
                        </span>
                      ) : null}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Delete transfer"
                      onClick={() => setDeleteTransferTarget(tr)}
                      className="h-8 w-8 min-h-8 min-w-8 text-text-secondary hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <QuickTransactionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        accounts={accounts}
        categories={categories}
        todayLocal={todayLocal}
        defaultMode={dialogMode}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={`Delete ${selectedIds.size} selected transaction${selectedIds.size === 1 ? '' : 's'}?`}
        description="This permanently deletes the selected transactions and recalculates affected account balances. Audit logs retain deletion records."
        confirmLabel="Delete selected"
        destructive
        isLoading={bulkBusy}
        onConfirm={handleBulkDelete}
      />

      <ConfirmDialog
        open={deleteTransferTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTransferTarget(null);
        }}
        title="Delete this transfer?"
        description="Deleting this transfer reverts both source and destination account balances."
        confirmLabel="Delete transfer"
        destructive
        isLoading={deletingTransfer}
        onConfirm={handleDeleteTransfer}
      />
    </div>
  );
}
