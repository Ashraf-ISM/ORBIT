'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, ArrowDownLeft, ArrowUpRight, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  createTransactionAction,
  createTransferAction,
} from '@/features/finance/server/actions';
import { PAYMENT_METHODS } from '@/features/finance/components/finance-labels';
import { PAYMENT_METHOD_LABELS } from '@/features/finance/components/finance-labels';
import type { AccountWithBalance, CategoryRow } from '@/features/finance/server/queries';
import type { CashflowKind, PaymentMethod } from '@/types/database';
import { cn } from '@/lib/utils/cn';

type EntryMode = 'expense' | 'income' | 'transfer';

export function QuickTransactionDialog({
  open,
  onOpenChange,
  accounts,
  categories,
  todayLocal,
  defaultMode = 'expense',
  defaultAccountId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accounts: AccountWithBalance[];
  categories: CategoryRow[];
  todayLocal: string;
  defaultMode?: EntryMode;
  defaultAccountId?: string;
}) {
  const router = useRouter();
  const dialogRef = React.useRef<HTMLDialogElement>(null);

  const activeAccounts = React.useMemo(
    () => accounts.filter((a) => a.isActive),
    [accounts],
  );
  const firstAccId = defaultAccountId ?? activeAccounts[0]?.id ?? '';
  const secondAccId =
    activeAccounts.find((a) => a.id !== firstAccId)?.id ?? '';

  const [modeOverride, setModeOverride] = React.useState<EntryMode | null>(null);
  const mode = modeOverride ?? defaultMode;

  const [accountId, setAccountId] = React.useState(firstAccId);
  const [toAccountId, setToAccountId] = React.useState(secondAccId);
  const [categoryId, setCategoryId] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [toAmount, setToAmount] = React.useState('');
  const [date, setDate] = React.useState(todayLocal);
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod | ''>('upi');
  const [description, setDescription] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [tagsRaw, setTagsRaw] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const effectiveAccountId = accountId || firstAccId;
  const effectiveToAccountId = toAccountId || secondAccId;
  const fromAcc = activeAccounts.find((a) => a.id === effectiveAccountId);
  const toAcc = activeAccounts.find((a) => a.id === effectiveToAccountId);
  const isCrossCurrency =
    mode === 'transfer' && fromAcc && toAcc && fromAcc.currency !== toAcc.currency;

  const filteredCategories = React.useMemo(
    () =>
      categories.filter(
        (c) => !c.archived_at && c.kind === (mode === 'income' ? 'income' : 'expense'),
      ),
    [categories, mode],
  );

  const resetAndClose = () => {
    setModeOverride(null);
    setAmount('');
    setToAmount('');
    setDescription('');
    setNotes('');
    setTagsRaw('');
    setCategoryId('');
    setDate(todayLocal);
    onOpenChange(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveAccountId) {
      toast.error('Create a finance account first.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'transfer') {
        if (!effectiveToAccountId || effectiveToAccountId === effectiveAccountId) {
          toast.error('Choose two distinct accounts for a transfer.');
          return;
        }
        const res = await createTransferAction({
          fromAccountId: effectiveAccountId,
          toAccountId: effectiveToAccountId,
          fromAmount: amount,
          toAmount: isCrossCurrency ? toAmount : null,
          transferDate: date,
          description,
          notes,
        });
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        toast.success('Transfer recorded (excluded from income/expense analytics).');
        resetAndClose();
        router.refresh();
        return;
      }

      const tags = tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const res = await createTransactionAction({
        accountId: effectiveAccountId,
        categoryId: categoryId || null,
        type: mode as CashflowKind,
        amount,
        transactionDate: date,
        paymentMethod: paymentMethod || null,
        description,
        notes,
        tags,
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(mode === 'income' ? 'Income recorded.' : 'Expense recorded.');
      resetAndClose();
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="quick-tx-title"
      onCancel={(e) => {
        e.preventDefault();
        resetAndClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) resetAndClose();
      }}
      className="m-auto w-[min(95vw,32rem)] rounded-[16px] border border-border bg-surface-raised p-5 text-text-primary shadow-[var(--shadow-3)] backdrop:bg-black/45"
    >
      <div className="flex items-center justify-between">
        <h2 id="quick-tx-title" className="text-[1rem] font-semibold">
          Record Entry
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close dialog"
          onClick={resetAndClose}
          className="h-8 w-8 min-h-8 min-w-8"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-1.5" role="tablist" aria-label="Entry type">
        {(
          [
            { id: 'expense', label: 'Expense', icon: ArrowUpRight },
            { id: 'income', label: 'Income', icon: ArrowDownLeft },
            { id: 'transfer', label: 'Transfer', icon: ArrowLeftRight },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setModeOverride(tab.id);
                setCategoryId('');
              }}
              className={cn(
                'flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border text-[0.8125rem] font-medium transition-colors',
                active
                  ? 'border-primary bg-primary-soft text-primary'
                  : 'border-border bg-surface text-text-secondary hover:text-text-primary',
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeAccounts.length === 0 ? (
        <p className="mt-4 text-[0.875rem] text-text-secondary">
          You need at least one active account before recording transactions.
        </p>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="qtx-amount" requiredIndicator>
                {isCrossCurrency && fromAcc
                  ? `Amount sent (${fromAcc.currency})`
                  : fromAcc
                    ? `Amount (${fromAcc.currency})`
                    : 'Amount'}
              </Label>
              <Input
                id="qtx-amount"
                inputMode="decimal"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="qtx-date" requiredIndicator>
                Date
              </Label>
              <Input
                id="qtx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="qtx-account" requiredIndicator>
                {mode === 'transfer' ? 'From account' : 'Account'}
              </Label>
              <Select
                id="qtx-account"
                value={effectiveAccountId}
                onChange={(e) => setAccountId(e.target.value)}
              >
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </Select>
            </div>

            {mode === 'transfer' ? (
              <div className="space-y-1.5">
                <Label htmlFor="qtx-to-account" requiredIndicator>
                  To account
                </Label>
                <Select
                  id="qtx-to-account"
                  value={effectiveToAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </Select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="qtx-category">Category</Label>
                <Select
                  id="qtx-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">Uncategorized</option>
                  {filteredCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>

          {isCrossCurrency && toAcc ? (
            <div className="space-y-1.5 rounded-[10px] border border-primary/30 bg-primary-soft/30 p-3">
              <Label htmlFor="qtx-to-amount" requiredIndicator>
                Amount received in {toAcc.currency}
              </Label>
              <Input
                id="qtx-to-amount"
                inputMode="decimal"
                placeholder="Exact credited amount"
                value={toAmount}
                onChange={(e) => setToAmount(e.target.value)}
                required
              />
              <p className="text-[0.75rem] text-text-secondary">
                Cross-currency transfers record exact sent &amp; received amounts without fabricated FX rates.
              </p>
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="qtx-desc">Description</Label>
              <Input
                id="qtx-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  mode === 'transfer'
                    ? 'e.g. Credit card bill settlement'
                    : mode === 'income'
                      ? 'e.g. Monthly salary'
                      : 'e.g. Groceries at BigBasket'
                }
              />
            </div>

            {mode !== 'transfer' ? (
              <div className="space-y-1.5">
                <Label htmlFor="qtx-method">Payment method</Label>
                <Select
                  id="qtx-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | '')}
                >
                  <option value="">Unspecified</option>
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {PAYMENT_METHOD_LABELS[m]}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
          </div>

          {mode !== 'transfer' ? (
            <div className="space-y-1.5">
              <Label htmlFor="qtx-tags">Tags (comma-separated)</Label>
              <Input
                id="qtx-tags"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="groceries, home"
              />
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="qtx-notes">Notes (optional)</Label>
            <Textarea
              id="qtx-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Reference number or notes…"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={resetAndClose}>
              Cancel
            </Button>
            <Button type="submit" isLoading={submitting} loadingLabel="Saving…">
              {mode === 'transfer'
                ? 'Record transfer'
                : mode === 'income'
                  ? 'Add income'
                  : 'Add expense'}
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
