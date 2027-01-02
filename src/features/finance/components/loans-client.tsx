'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Landmark, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { MoneyText } from '@/components/shared/money-text';
import { EmptyState } from '@/components/shared/empty-state';
import { createLoanAction } from '@/features/finance/server/actions';
import { COMMON_CURRENCIES } from '@/features/finance/components/finance-labels';
import type { LoanStatusItem } from '@/features/finance/server/queries';

export function LoansClient({
  loans,
  defaultCurrency,
  todayLocal,
}: {
  loans: LoanStatusItem[];
  defaultCurrency: string;
  todayLocal: string;
}) {
  const router = useRouter();
  const [showForm, setShowForm] = React.useState(loans.length === 0);

  const [name, setName] = React.useState('');
  const [lender, setLender] = React.useState('');
  const [currency, setCurrency] = React.useState(defaultCurrency || 'INR');
  const [principalAmount, setPrincipalAmount] = React.useState('');
  const [openingOutstanding, setOpeningOutstanding] = React.useState('');
  const [interestRateAnnualPct, setInterestRateAnnualPct] = React.useState('9.5');
  const [emiAmount, setEmiAmount] = React.useState('');
  const [tenureMonths, setTenureMonths] = React.useState('36');
  const [startDate, setStartDate] = React.useState(todayLocal);
  const [nextDueDate, setNextDueDate] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await createLoanAction({
      name,
      lender,
      currency,
      principalAmount,
      openingOutstanding: openingOutstanding.trim() || principalAmount,
      trackingStartDate: todayLocal,
      interestRateAnnualPct: interestRateAnnualPct || '0',
      emiAmount: emiAmount.trim() || null,
      startDate,
      tenureMonths: Number(tenureMonths) || 12,
      nextDueDate: nextDueDate || null,
      notes: '',
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Loan added.');
    setName('');
    setLender('');
    setPrincipalAmount('');
    setOpeningOutstanding('');
    setEmiAmount('');
    setShowForm(false);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <Button type="button" size="sm" onClick={() => setShowForm((s) => !s)}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {showForm ? 'Hide form' : 'Add loan / liability'}
        </Button>
      </div>

      {showForm ? (
        <Card className="border-primary/35">
          <CardHeader>
            <CardTitle>Add Loan or Liability</CardTitle>
            <CardDescription>
              Active loans reduce your per-currency Net Worth automatically by remaining principal
              outstanding.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="ln-name" requiredIndicator>
                  Loan name
                </Label>
                <Input
                  id="ln-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Education Loan, Bike EMI"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ln-lender" requiredIndicator>
                  Lender
                </Label>
                <Input
                  id="ln-lender"
                  value={lender}
                  onChange={(e) => setLender(e.target.value)}
                  placeholder="e.g. SBI, HDFC Bank"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ln-curr">Currency</Label>
                <Select
                  id="ln-curr"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                >
                  {COMMON_CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ln-rate">Annual interest rate (%)</Label>
                <Input
                  id="ln-rate"
                  inputMode="decimal"
                  value={interestRateAnnualPct}
                  onChange={(e) => setInterestRateAnnualPct(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ln-principal" requiredIndicator>
                  Original principal ({currency})
                </Label>
                <Input
                  id="ln-principal"
                  inputMode="decimal"
                  value={principalAmount}
                  onChange={(e) => setPrincipalAmount(e.target.value)}
                  placeholder="500000"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ln-open">Current outstanding today ({currency})</Label>
                <Input
                  id="ln-open"
                  inputMode="decimal"
                  value={openingOutstanding}
                  onChange={(e) => setOpeningOutstanding(e.target.value)}
                  placeholder="Leave blank if equal to principal"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ln-emi">Monthly EMI ({currency}, optional)</Label>
                <Input
                  id="ln-emi"
                  inputMode="decimal"
                  value={emiAmount}
                  onChange={(e) => setEmiAmount(e.target.value)}
                  placeholder="15000"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ln-tenure">Tenure (months)</Label>
                <Input
                  id="ln-tenure"
                  type="number"
                  min={1}
                  max={600}
                  value={tenureMonths}
                  onChange={(e) => setTenureMonths(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ln-start">Loan start date</Label>
                <Input
                  id="ln-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="ln-due">Next EMI due date (optional)</Label>
                <Input
                  id="ln-due"
                  type="date"
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                />
              </div>

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={saving} loadingLabel="Saving…">
                  Add loan
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {loans.length === 0 ? (
        <EmptyState
          icon={<Landmark className="h-6 w-6" />}
          title="No loans tracked"
          description="Record education loans, personal loans, or EMIs to track principal vs interest paid and accurate Net Worth."
          action={
            <Button type="button" onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add first loan
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {loans.map((l) => (
            <Card key={l.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/finance/loans/${l.id}`}
                      className="text-[1rem] font-semibold text-text-primary hover:text-primary"
                    >
                      {l.name}
                    </Link>
                    <p className="mt-0.5 text-[0.75rem] text-text-secondary">
                      {l.lender} · {l.interestRateAnnualPct}% p.a.
                      {l.nextDueDate ? ` · Next due ${l.nextDueDate}` : ''}
                    </p>
                  </div>
                  <Badge variant={l.status === 'closed' ? 'success' : 'warning'}>
                    {l.status === 'closed' ? 'Closed' : `${l.progressPct}% repaid`}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-baseline justify-between text-[0.875rem]">
                  <span className="text-text-secondary">
                    Outstanding{' '}
                    <MoneyText
                      amount={l.outstandingAmount}
                      currency={l.currency}
                      className="font-semibold text-text-primary"
                    />
                  </span>
                  <span className="text-text-secondary">
                    of <MoneyText amount={l.principalAmount} currency={l.currency} />
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${l.progressPct}%` }} />
                </div>
                <div className="flex items-center justify-between text-[0.75rem] text-text-secondary">
                  <span>
                    {l.emiAmount ? (
                      <>
                        EMI <MoneyText amount={l.emiAmount} currency={l.currency} />
                      </>
                    ) : (
                      `${l.paymentCount} payment(s)`
                    )}
                  </span>
                  <Link
                    href={`/finance/loans/${l.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    Record payment &amp; history →
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
