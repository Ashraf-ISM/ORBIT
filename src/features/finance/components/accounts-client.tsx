'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, CreditCard, Plus, RotateCcw, Trash2, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MoneyText } from '@/components/shared/money-text';
import { EmptyState } from '@/components/shared/empty-state';
import { FieldError } from '@/components/shared/field-error';
import {
  archiveAccountAction,
  createAccountAction,
  deleteAccountAction,
} from '@/features/finance/server/actions';
import {
  ACCOUNT_TYPE_LABELS,
  ACCOUNT_TYPE_LIST,
  COMMON_CURRENCY_LIST,
} from '@/features/finance/components/finance-labels';
import { computeCreditCardDisplay } from '@/features/finance/domain/calculations';
import type { AccountWithBalance } from '@/features/finance/server/queries';
import type { AccountType } from '@/types/database';

export function AccountsClient({
  accounts,
  defaultCurrency,
  todayLocal,
  accountLimit,
}: {
  accounts: AccountWithBalance[];
  defaultCurrency: string;
  todayLocal: string;
  accountLimit: number | null;
}) {
  const router = useRouter();
  const [showForm, setShowForm] = React.useState(accounts.length === 0);
  const [showArchived, setShowArchived] = React.useState(false);

  const [name, setName] = React.useState('');
  const [type, setType] = React.useState<AccountType>('savings');
  const [currency, setCurrency] = React.useState(defaultCurrency || 'INR');
  const [openingBalance, setOpeningBalance] = React.useState('0.00');
  const [openingBalanceDate, setOpeningBalanceDate] = React.useState(todayLocal);
  const [institution, setInstitution] = React.useState('');
  const [creditLimit, setCreditLimit] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});

  const errProps = (field: string) =>
    fieldErrors[field]
      ? { 'aria-invalid': true as const, 'aria-describedby': `acc-err-${field}` }
      : {};

  const [deleteTarget, setDeleteTarget] = React.useState<AccountWithBalance | null>(null);
  const [deleting, setDeleting] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const visibleAccounts = accounts.filter((a) => (showArchived ? true : a.isActive));
  const archivedCount = accounts.filter((a) => !a.isActive).length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    const res = await createAccountAction({
      name,
      type,
      currency,
      openingBalance: openingBalance.trim().replace(/,/g, '') || '0',
      openingBalanceDate,
      institution: institution.trim() || null,
      creditLimit:
        type === 'credit_card' && creditLimit.trim() ? creditLimit.trim().replace(/,/g, '') : null,
    });
    setSaving(false);

    if (!res.ok) {
      setFieldErrors(res.error.fieldErrors ?? {});
      toast.error(res.error.message);
      return;
    }

    toast.success(`Account "${res.data.name}" created.`);
    setName('');
    setOpeningBalance('0.00');
    setInstitution('');
    setCreditLimit('');
    setShowForm(false);
    router.refresh();
  };

  const handleToggleArchive = async (acc: AccountWithBalance) => {
    setBusyId(acc.id);
    const res = await archiveAccountAction({ id: acc.id, isActive: !acc.isActive });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(
      acc.isActive
        ? `Archived "${acc.name}". Excluded from active Liquid Position & Net Worth; ledger stays viewable.`
        : `Restored "${acc.name}" to active accounts.`,
    );
    router.refresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteAccountAction({ id: deleteTarget.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      setDeleteTarget(null);
      return;
    }
    toast.success(`Deleted "${deleteTarget.name}".`);
    setDeleteTarget(null);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button type="button" size="sm" onClick={() => setShowForm((s) => !s)}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {showForm ? 'Hide form' : 'New account'}
          </Button>
          {accountLimit !== null ? (
            <span className="text-[0.8125rem] text-text-secondary">
              {accounts.length} / {accountLimit} accounts used
            </span>
          ) : null}
        </div>

        {archivedCount > 0 ? (
          <label className="inline-flex cursor-pointer items-center gap-2 text-[0.8125rem] text-text-secondary">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <span>Show archived ({archivedCount})</span>
          </label>
        ) : null}
      </div>

      {showForm ? (
        <Card className="border-primary/35">
          <CardHeader>
            <CardTitle>Create Finance Account</CardTitle>
            <CardDescription>
              Balances are computed from your opening balance plus all transactions and transfers on
              or after the opening date.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="acc-name" requiredIndicator>
                  Account name
                </Label>
                <Input
                  id="acc-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. HDFC Savings, Cash Wallet, ICICI Coral"
                  required
                  {...errProps('name')}
                />
                <FieldError id="acc-err-name" messages={fieldErrors.name} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="acc-type" requiredIndicator>
                  Account type
                </Label>
                <Select
                  id="acc-type"
                  value={type}
                  onChange={(e) => setType(e.target.value as AccountType)}
                >
                  {ACCOUNT_TYPE_LIST.map((t) => (
                    <option key={t} value={t}>
                      {ACCOUNT_TYPE_LABELS[t]}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="acc-currency" requiredIndicator>
                  Currency
                </Label>
                <Select
                  id="acc-currency"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  {COMMON_CURRENCY_LIST.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="acc-inst">Institution (optional)</Label>
                <Input
                  id="acc-inst"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="e.g. HDFC Bank, SBI, Wise"
                  {...errProps('institution')}
                />
                <FieldError id="acc-err-institution" messages={fieldErrors.institution} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="acc-opening" requiredIndicator>
                  Opening balance ({currency})
                </Label>
                <Input
                  id="acc-opening"
                  inputMode="decimal"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  placeholder="0.00"
                  required
                  {...errProps('openingBalance')}
                />
                <FieldError id="acc-err-openingBalance" messages={fieldErrors.openingBalance} />
                {type === 'credit_card' ? (
                  <p className="text-[0.75rem] text-text-secondary">
                    Enter a negative opening balance (e.g. -5000) if you already have an unpaid statement.
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="acc-open-date" requiredIndicator>
                  Opening balance date
                </Label>
                <Input
                  id="acc-open-date"
                  type="date"
                  value={openingBalanceDate}
                  onChange={(e) => setOpeningBalanceDate(e.target.value)}
                  required
                  {...errProps('openingBalanceDate')}
                />
                <FieldError id="acc-err-openingBalanceDate" messages={fieldErrors.openingBalanceDate} />
              </div>

              {type === 'credit_card' ? (
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="acc-credit-limit">Credit limit ({currency}, optional)</Label>
                  <Input
                    id="acc-credit-limit"
                    inputMode="decimal"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    placeholder="e.g. 150000"
                    {...errProps('creditLimit')}
                  />
                  <FieldError id="acc-err-creditLimit" messages={fieldErrors.creditLimit} />
                </div>
              ) : null}

              {fieldErrors._form || fieldErrors.currency || fieldErrors.type ? (
                <div className="sm:col-span-2">
                  <FieldError
                    id="acc-err-form"
                    messages={fieldErrors._form ?? fieldErrors.currency ?? fieldErrors.type}
                  />
                </div>
              ) : null}

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={saving} loadingLabel="Creating…">
                  Create account
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {visibleAccounts.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          title="No active accounts"
          description="Create your first bank, cash, wallet, or credit card account to track real-time decimal balances."
          action={
            <Button type="button" onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create account
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleAccounts.map((acc) => {
            const isCard = acc.type === 'credit_card';
            const cc = isCard ? computeCreditCardDisplay(acc.currentBalance) : null;
            return (
              <Card key={acc.id} className={!acc.isActive ? 'opacity-75' : undefined}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/finance/accounts/${acc.id}`}
                        className="flex items-center gap-2 text-[1rem] font-semibold text-text-primary hover:text-primary"
                      >
                        {isCard ? (
                          <CreditCard className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        ) : (
                          <Wallet className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        )}
                        <span className="truncate">{acc.name}</span>
                      </Link>
                      <p className="mt-0.5 text-[0.75rem] text-text-secondary">
                        {ACCOUNT_TYPE_LABELS[acc.type]}
                        {acc.institution ? ` · ${acc.institution}` : ''} · Opened{' '}
                        {acc.openingBalanceDate}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="default">{acc.currency}</Badge>
                      {!acc.isActive ? <Badge variant="warning">Archived</Badge> : null}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="rounded-[10px] bg-surface-sunken/70 px-3.5 py-2.5">
                    {isCard && cc ? (
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[0.75rem] text-text-secondary">
                          {Number(cc.outstanding) > 0 ? 'Card Outstanding' : 'Card Credit Balance'}
                        </span>
                        <MoneyText
                          amount={Number(cc.outstanding) > 0 ? cc.outstanding : cc.creditSurplus}
                          currency={acc.currency}
                          className={
                            Number(cc.outstanding) > 0
                              ? 'text-[1.125rem] font-semibold text-danger'
                              : 'text-[1.125rem] font-semibold text-success'
                          }
                        />
                      </div>
                    ) : (
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[0.75rem] text-text-secondary">Current Balance</span>
                        <MoneyText
                          amount={acc.currentBalance}
                          currency={acc.currency}
                          className="text-[1.125rem] font-semibold"
                        />
                      </div>
                    )}
                    {isCard && acc.creditLimit ? (
                      <p className="mt-1 text-[0.75rem] text-text-tertiary">
                        Credit limit: <MoneyText amount={acc.creditLimit} currency={acc.currency} />
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Link
                      href={`/finance/accounts/${acc.id}`}
                      className="text-[0.8125rem] font-medium text-primary hover:underline"
                    >
                      Open ledger &amp; settings →
                    </Link>
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busyId === acc.id}
                        onClick={() => void handleToggleArchive(acc)}
                      >
                        {acc.isActive ? (
                          <>
                            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                            Archive
                          </>
                        ) : (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            Restore
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${acc.name}`}
                        onClick={() => setDeleteTarget(acc)}
                        className="h-8 w-8 min-h-8 min-w-8 text-text-secondary hover:text-danger"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete "${deleteTarget?.name ?? ''}"?`}
        description="Accounts with existing transactions or transfers cannot be deleted — archive them instead to preserve historical ledger integrity."
        confirmLabel="Delete account"
        destructive
        isLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
