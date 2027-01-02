'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowLeftRight, Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MoneyText } from '@/components/shared/money-text';
import { QuickTransactionDialog } from '@/features/finance/components/quick-transaction-dialog';
import { ACCOUNT_TYPES } from '@/features/finance/components/finance-labels';
import { ACCOUNT_TYPE_LABELS } from '@/features/finance/components/finance-labels';
import { computeCreditCardDisplay } from '@/features/finance/domain/calculations';
import {
  archiveAccountAction,
  deleteAccountAction,
  updateAccountAction,
} from '@/features/finance/server/actions';
import type {
  AccountLedgerEntry,
  AccountWithBalance,
  CategoryRow,
} from '@/features/finance/server/queries';
import type { AccountType } from '@/types/database';

export function AccountDetailClient({
  account,
  allAccounts,
  categories,
  ledger,
  hasReferences,
  todayLocal,
}: {
  account: AccountWithBalance;
  allAccounts: AccountWithBalance[];
  categories: CategoryRow[];
  ledger: AccountLedgerEntry[];
  hasReferences: boolean;
  todayLocal: string;
}) {
  const router = useRouter();
  const [name, setName] = React.useState(account.name);
  const [type, setType] = React.useState<AccountType>(account.type);
  const [openingBalance, setOpeningBalance] = React.useState(account.openingBalance);
  const [openingBalanceDate, setOpeningBalanceDate] = React.useState(account.openingBalanceDate);
  const [institution, setInstitution] = React.useState(account.institution ?? '');
  const [creditLimit, setCreditLimit] = React.useState(account.creditLimit ?? '');
  const [saving, setSaving] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [quickOpen, setQuickOpen] = React.useState(false);

  const isCard = account.type === 'credit_card';
  const cc = isCard ? computeCreditCardDisplay(account.currentBalance) : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateAccountAction({
      id: account.id,
      name,
      type,
      currency: account.currency,
      openingBalance,
      openingBalanceDate,
      institution: institution.trim() || null,
      creditLimit: type === 'credit_card' && creditLimit.trim() ? creditLimit.trim() : null,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Account updated.');
    router.refresh();
  };

  const handleToggleArchive = async () => {
    const res = await archiveAccountAction({ id: account.id, isActive: !account.isActive });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(account.isActive ? 'Account archived.' : 'Account restored.');
    router.refresh();
  };

  const handleDelete = async () => {
    setDeleting(true);
    const res = await deleteAccountAction({ id: account.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      setDeleteOpen(false);
      return;
    }
    toast.success('Account deleted.');
    router.push('/finance/accounts');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/finance/accounts"
          className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Accounts
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {account.isActive ? (
            <Button type="button" size="sm" onClick={() => setQuickOpen(true)}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Record entry
            </Button>
          ) : null}
          <Button type="button" variant="secondary" size="sm" onClick={() => void handleToggleArchive()}>
            {account.isActive ? 'Archive account' : 'Restore account'}
          </Button>
          {!hasReferences ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete
            </Button>
          ) : null}
        </div>
      </div>

      {/* Balance Header Card */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-[1.25rem]">{account.name}</CardTitle>
                <Badge variant="default">{account.currency}</Badge>
                {!account.isActive ? <Badge variant="warning">Archived</Badge> : null}
              </div>
              <CardDescription className="mt-1">
                {ACCOUNT_TYPE_LABELS[account.type]}
                {account.institution ? ` · ${account.institution}` : ''} · Opening balance{' '}
                <MoneyText amount={account.openingBalance} currency={account.currency} /> on{' '}
                {account.openingBalanceDate}
              </CardDescription>
            </div>
            <div className="text-right">
              <p className="text-[0.75rem] text-text-secondary">
                {isCard && cc && Number(cc.outstanding) > 0 ? 'Card Outstanding' : 'Current Balance'}
              </p>
              <p className="text-[1.5rem] font-semibold">
                <MoneyText
                  amount={
                    isCard && cc && Number(cc.outstanding) > 0
                      ? cc.outstanding
                      : account.currentBalance
                  }
                  currency={account.currency}
                  className={isCard && cc && Number(cc.outstanding) > 0 ? 'text-danger' : undefined}
                />
              </p>
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Unified Ledger (Transactions + Transfers) */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Account Ledger ({ledger.length})</CardTitle>
            <CardDescription>
              Combined history of income, expenses, and account transfers affecting this balance.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {ledger.length === 0 ? (
              <p className="py-6 text-center text-[0.875rem] text-text-secondary">
                No transactions or transfers recorded on this account yet.
              </p>
            ) : (
              <ul className="divide-y divide-border/70">
                {ledger.map((entry) => (
                  <li
                    key={`${entry.kind}-${entry.id}`}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {entry.kind !== 'transaction' ? (
                          <Badge variant="default" className="gap-1">
                            <ArrowLeftRight className="h-3 w-3" aria-hidden="true" />
                            Transfer
                          </Badge>
                        ) : null}
                        {entry.href ? (
                          <Link
                            href={entry.href}
                            className="truncate text-[0.875rem] font-medium text-text-primary hover:text-primary"
                          >
                            {entry.description}
                          </Link>
                        ) : (
                          <span className="truncate text-[0.875rem] font-medium text-text-primary">
                            {entry.description}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[0.75rem] text-text-secondary">
                        {entry.date} · {entry.subtitle}
                      </p>
                    </div>
                    <MoneyText
                      amount={entry.signedDirection === 'in' ? entry.amount : `-${entry.amount}`}
                      currency={entry.currency}
                      tone={entry.signedDirection === 'in' ? 'income' : 'expense'}
                      showPlusSign={entry.signedDirection === 'in'}
                      className="shrink-0 text-[0.875rem]"
                    />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Account Settings Form */}
        <Card>
          <CardHeader>
            <CardTitle>Account Settings</CardTitle>
            <CardDescription>
              Currency ({account.currency}) is locked once entries exist.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="ed-name" requiredIndicator>
                  Name
                </Label>
                <Input id="ed-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ed-type">Type</Label>
                <Select
                  id="ed-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as AccountType)}
                >
                  {ACCOUNT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ACCOUNT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ed-inst">Institution</Label>
                <Input
                  id="ed-inst"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ed-open-bal">Opening balance ({account.currency})</Label>
                <Input
                  id="ed-open-bal"
                  inputMode="decimal"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ed-open-date">Opening balance date</Label>
                <Input
                  id="ed-open-date"
                  type="date"
                  value={openingBalanceDate}
                  onChange={(e) => setOpeningBalanceDate(e.target.value)}
                />
              </div>

              {type === 'credit_card' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="ed-cl">Credit limit ({account.currency})</Label>
                  <Input
                    id="ed-cl"
                    inputMode="decimal"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                  />
                </div>
              ) : null}

              <Button type="submit" isLoading={saving} loadingLabel="Saving…" className="w-full">
                <Save className="h-4 w-4" aria-hidden="true" />
                Save changes
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <QuickTransactionDialog
        open={quickOpen}
        onOpenChange={setQuickOpen}
        accounts={allAccounts}
        categories={categories}
        todayLocal={todayLocal}
        defaultAccountId={account.id}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete "${account.name}"?`}
        description="This permanently deletes the unused account."
        confirmLabel="Delete account"
        destructive
        isLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
