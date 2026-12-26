'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Decimal from 'decimal.js';
import { ArrowLeft, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MoneyText } from '@/components/shared/money-text';
import {
  closeLoanAction,
  deleteLoanAction,
  deleteLoanPaymentAction,
  recordLoanPaymentAction,
} from '@/features/finance/server/actions';
import type {
  AccountWithBalance,
  CategoryRow,
  LoanStatusItem,
} from '@/features/finance/server/queries';
import type { DecimalString } from '@/lib/money';

export function LoanDetailClient({
  loan,
  payments,
  sameCurrencyAccounts,
  expenseCategories,
  todayLocal,
}: {
  loan: LoanStatusItem;
  payments: Array<{
    id: string;
    paymentDate: string;
    amount: DecimalString;
    currency: string;
    principalComponent: DecimalString;
    interestComponent: DecimalString;
    feesComponent: DecimalString;
    transactionId: string | null;
    note: string;
    createdAt: string;
  }>;
  sameCurrencyAccounts: AccountWithBalance[];
  expenseCategories: CategoryRow[];
  todayLocal: string;
}) {
  const router = useRouter();
  const defaultDebtCat =
    expenseCategories.find((c) => c.is_debt_repayment)?.id ?? expenseCategories[0]?.id ?? '';

  const [paymentDate, setPaymentDate] = React.useState(todayLocal);
  const [principal, setPrincipal] = React.useState(loan.emiAmount ?? '');
  const [interest, setInterest] = React.useState('0.00');
  const [fees, setFees] = React.useState('0.00');
  const [nextDueDate, setNextDueDate] = React.useState('');
  const [note, setNote] = React.useState('');
  const [createLinkedTx, setCreateLinkedTx] = React.useState(sameCurrencyAccounts.length > 0);
  const [txAccountId, setTxAccountId] = React.useState(sameCurrencyAccounts[0]?.id ?? '');
  const [txCategoryId, setTxCategoryId] = React.useState(defaultDebtCat);
  const [submitting, setSubmitting] = React.useState(false);

  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const liveTotal = React.useMemo(() => {
    try {
      const p = new Decimal(principal.trim() || '0');
      const i = new Decimal(interest.trim() || '0');
      const f = new Decimal(fees.trim() || '0');
      return p.plus(i).plus(f).toFixed(4);
    } catch {
      return '0.0000';
    }
  }, [principal, interest, fees]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await recordLoanPaymentAction({
      loanId: loan.id,
      paymentDate,
      principalComponent: principal.trim() || '0',
      interestComponent: interest.trim() || '0',
      feesComponent: fees.trim() || '0',
      note,
      nextDueDate: nextDueDate || null,
      createLinkedTransaction: createLinkedTx && Boolean(txAccountId),
      txAccountId: createLinkedTx ? txAccountId || null : null,
      txCategoryId: createLinkedTx ? txCategoryId || null : null,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(
      createLinkedTx
        ? 'Loan payment & linked expense transaction recorded atomically.'
        : 'Loan payment recorded.',
    );
    setNote('');
    setNextDueDate('');
    router.refresh();
  };

  const handleToggleStatus = async () => {
    const nextStatus = loan.status === 'active' ? 'closed' : 'active';
    const res = await closeLoanAction({ id: loan.id, status: nextStatus });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(nextStatus === 'closed' ? 'Loan marked closed.' : 'Loan reopened.');
    router.refresh();
  };

  const handleDeletePayment = async (id: string) => {
    const res = await deleteLoanPaymentAction({ id, loanId: loan.id });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Payment entry deleted.');
    router.refresh();
  };

  const handleDeleteLoan = async () => {
    setDeleting(true);
    const res = await deleteLoanAction({ id: loan.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      setDeleteOpen(false);
      return;
    }
    toast.success('Loan deleted.');
    router.push('/finance/loans');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/finance/loans"
          className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Loans
        </Link>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void handleToggleStatus()}
          >
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {loan.status === 'active' ? 'Mark closed' : 'Reopen loan'}
          </Button>
          <Button type="button" variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      {/* Loan Summary */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-[1.25rem]">{loan.name}</CardTitle>
                <Badge variant={loan.status === 'closed' ? 'success' : 'warning'}>
                  {loan.status}
                </Badge>
              </div>
              <CardDescription className="mt-1">
                {loan.lender} · {loan.interestRateAnnualPct}% p.a. · {loan.tenureMonths} months
                {loan.nextDueDate ? ` · Next due ${loan.nextDueDate}` : ''}
              </CardDescription>
            </div>
            <div className="text-right">
              <p className="text-[0.75rem] text-text-secondary">Remaining Outstanding</p>
              <p className="text-[1.5rem] font-semibold">
                <MoneyText amount={loan.outstandingAmount} currency={loan.currency} />
              </p>
              <p className="text-[0.75rem] text-text-secondary">
                Repaid <MoneyText amount={loan.principalRepaid} currency={loan.currency} /> ·
                Interest paid <MoneyText amount={loan.interestPaid} currency={loan.currency} />
              </p>
            </div>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-surface-sunken">
            <div className="h-full rounded-full bg-primary" style={{ width: `${loan.progressPct}%` }} />
          </div>
        </CardHeader>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Record Loan Payment */}
        <Card>
          <CardHeader>
            <CardTitle>Record EMI / Payment</CardTitle>
            <CardDescription>
              Split principal, interest, and fees. Optionally create a linked {loan.currency} expense
              transaction atomically.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleRecordPayment(e)} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="lp-date" requiredIndicator>
                  Payment date
                </Label>
                <Input
                  id="lp-date"
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="lp-prin">Principal</Label>
                  <Input
                    id="lp-prin"
                    inputMode="decimal"
                    value={principal}
                    onChange={(e) => setPrincipal(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lp-int">Interest</Label>
                  <Input
                    id="lp-int"
                    inputMode="decimal"
                    value={interest}
                    onChange={(e) => setInterest(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="lp-fees">Fees</Label>
                  <Input
                    id="lp-fees"
                    inputMode="decimal"
                    value={fees}
                    onChange={(e) => setFees(e.target.value)}
                  />
                </div>
              </div>

              <div className="rounded-[10px] bg-surface-sunken px-3 py-2 text-[0.8125rem] flex justify-between">
                <span className="text-text-secondary">Total payment</span>
                <MoneyText amount={liveTotal} currency={loan.currency} className="font-semibold" />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lp-next">Update next due date (optional)</Label>
                <Input
                  id="lp-next"
                  type="date"
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lp-note">Note (optional)</Label>
                <Input
                  id="lp-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="EMI #12"
                />
              </div>

              <div className="space-y-2.5 rounded-[10px] border border-border p-3">
                <label className="flex cursor-pointer items-center gap-2 text-[0.8125rem] font-medium">
                  <input
                    type="checkbox"
                    checked={createLinkedTx}
                    disabled={sameCurrencyAccounts.length === 0}
                    onChange={(e) => setCreateLinkedTx(e.target.checked)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>Also record linked {loan.currency} expense transaction</span>
                </label>

                {sameCurrencyAccounts.length === 0 ? (
                  <p className="text-[0.75rem] text-text-secondary">
                    No active {loan.currency} account available for linked expense entry.
                  </p>
                ) : createLinkedTx ? (
                  <div className="space-y-2 pt-1">
                    <Select
                      aria-label="Account for linked expense"
                      value={txAccountId}
                      onChange={(e) => setTxAccountId(e.target.value)}
                    >
                      {sameCurrencyAccounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.currency})
                        </option>
                      ))}
                    </Select>
                    <Select
                      aria-label="Category for linked expense"
                      value={txCategoryId}
                      onChange={(e) => setTxCategoryId(e.target.value)}
                    >
                      <option value="">Uncategorized</option>
                      {expenseCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                          {c.is_debt_repayment ? ' (Debt EMI)' : ''}
                        </option>
                      ))}
                    </Select>
                  </div>
                ) : null}
              </div>

              <Button type="submit" isLoading={submitting} className="w-full">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Record payment
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Payment History */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Payment History ({payments.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {payments.length === 0 ? (
              <p className="py-4 text-[0.875rem] text-text-secondary">No payments logged yet.</p>
            ) : (
              <ul className="divide-y divide-border/70">
                {payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div>
                      <p className="text-[0.875rem] font-medium text-text-primary">
                        {p.paymentDate}
                        {p.note ? ` · ${p.note}` : ''}
                      </p>
                      <p className="text-[0.75rem] text-text-secondary">
                        Principal <MoneyText amount={p.principalComponent} currency={p.currency} /> ·
                        Interest <MoneyText amount={p.interestComponent} currency={p.currency} />
                        {Number(p.feesComponent) > 0 ? (
                          <>
                            {' '}
                            · Fees <MoneyText amount={p.feesComponent} currency={p.currency} />
                          </>
                        ) : null}
                        {p.transactionId ? (
                          <>
                            {' '}
                            ·{' '}
                            <Link
                              href={`/finance/transactions/${p.transactionId}`}
                              className="text-primary hover:underline"
                            >
                              Linked tx
                            </Link>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <MoneyText amount={p.amount} currency={p.currency} className="font-semibold" />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Delete payment"
                        onClick={() => void handleDeletePayment(p.id)}
                        className="h-7 w-7 min-h-7 min-w-7 text-text-secondary hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete "${loan.name}"?`}
        description="Deletes this loan and its payment log. Any previously linked expense transactions remain in your account ledger."
        confirmLabel="Delete loan"
        destructive
        isLoading={deleting}
        onConfirm={handleDeleteLoan}
      />
    </div>
  );
}
