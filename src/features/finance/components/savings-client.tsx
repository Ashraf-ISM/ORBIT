'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PiggyBank, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { MoneyText } from '@/components/shared/money-text';
import { EmptyState } from '@/components/shared/empty-state';
import { createSavingsGoalAction } from '@/features/finance/server/actions';
import { COMMON_CURRENCIES } from '@/features/finance/components/finance-labels';
import type {
  AccountWithBalance,
  SavingsGoalStatusItem,
} from '@/features/finance/server/queries';

export function SavingsClient({
  goals,
  accounts,
  defaultCurrency,
}: {
  goals: SavingsGoalStatusItem[];
  accounts: AccountWithBalance[];
  defaultCurrency: string;
}) {
  const router = useRouter();
  const [showForm, setShowForm] = React.useState(goals.length === 0);
  const [name, setName] = React.useState('');
  const [currency, setCurrency] = React.useState(defaultCurrency || 'INR');
  const [targetAmount, setTargetAmount] = React.useState('');
  const [targetDate, setTargetDate] = React.useState('');
  const [linkedAccountId, setLinkedAccountId] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const matchingAccounts = accounts.filter((a) => a.isActive && a.currency === currency);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await createSavingsGoalAction({
      name,
      currency,
      targetAmount,
      targetDate: targetDate || null,
      linkedAccountId: linkedAccountId || null,
      notes: '',
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Savings goal created.');
    setName('');
    setTargetAmount('');
    setTargetDate('');
    setLinkedAccountId('');
    setShowForm(false);
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div>
        <Button type="button" size="sm" onClick={() => setShowForm((s) => !s)}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {showForm ? 'Hide form' : 'New savings goal'}
        </Button>
      </div>

      {showForm ? (
        <Card className="border-primary/35">
          <CardHeader>
            <CardTitle>Create Savings Goal</CardTitle>
            <CardDescription>
              Track emergency funds, travel, gadgets, or investments with contribution logs.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sg-name" requiredIndicator>
                  Goal name
                </Label>
                <Input
                  id="sg-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. 6-Month Emergency Fund"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sg-curr">Currency</Label>
                <Select
                  id="sg-curr"
                  value={currency}
                  onChange={(e) => {
                    setCurrency(e.target.value);
                    setLinkedAccountId('');
                  }}
                >
                  {COMMON_CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sg-target" requiredIndicator>
                  Target amount ({currency})
                </Label>
                <Input
                  id="sg-target"
                  inputMode="decimal"
                  value={targetAmount}
                  onChange={(e) => setTargetAmount(e.target.value)}
                  placeholder="100000"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sg-date">Target date (optional)</Label>
                <Input
                  id="sg-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="sg-acc">Linked {currency} account (optional)</Label>
                <Select
                  id="sg-acc"
                  value={linkedAccountId}
                  onChange={(e) => setLinkedAccountId(e.target.value)}
                >
                  <option value="">None (virtual bucket)</option>
                  {matchingAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={saving} loadingLabel="Creating…">
                  Create goal
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {goals.length === 0 ? (
        <EmptyState
          icon={<PiggyBank className="h-6 w-6" />}
          title="No savings goals yet"
          description="Define a savings target and log contributions or withdrawals over time."
          action={
            <Button type="button" onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create first savings goal
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {goals.map((g) => (
            <Card key={g.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/finance/savings/${g.id}`}
                      className="text-[1rem] font-semibold text-text-primary hover:text-primary"
                    >
                      {g.name}
                    </Link>
                    <p className="mt-0.5 text-[0.75rem] text-text-secondary">
                      {g.targetDate ? `Target ${g.targetDate}` : 'No target date'}
                      {g.linkedAccountName ? ` · ${g.linkedAccountName}` : ''}
                    </p>
                  </div>
                  <Badge
                    variant={
                      g.status === 'completed'
                        ? 'success'
                        : g.status === 'archived'
                          ? 'default'
                          : 'primary'
                    }
                  >
                    {g.progressPct}%
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-baseline justify-between text-[0.875rem]">
                  <MoneyText amount={g.currentAmount} currency={g.currency} className="font-semibold" />
                  <span className="text-text-secondary">
                    of <MoneyText amount={g.targetAmount} currency={g.currency} />
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                  <div className="h-full rounded-full bg-success" style={{ width: `${g.progressPct}%` }} />
                </div>
                <div className="flex items-center justify-between text-[0.75rem] text-text-secondary">
                  <span>{g.contributionCount} entries</span>
                  <Link
                    href={`/finance/savings/${g.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    Contribute &amp; history →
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
