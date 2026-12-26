'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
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
  addSavingsContributionAction,
  completeSavingsGoalAction,
  deleteSavingsContributionAction,
  deleteSavingsGoalAction,
} from '@/features/finance/server/actions';
import type { SavingsGoalStatusItem } from '@/features/finance/server/queries';
import type { DecimalString } from '@/lib/money';

export function SavingsDetailClient({
  goal,
  contributions,
  todayLocal,
}: {
  goal: SavingsGoalStatusItem;
  contributions: Array<{
    id: string;
    amount: DecimalString;
    currency: string;
    contributionDate: string;
    note: string;
    createdAt: string;
  }>;
  todayLocal: string;
}) {
  const router = useRouter();
  const [direction, setDirection] = React.useState<'deposit' | 'withdraw'>('deposit');
  const [amount, setAmount] = React.useState('');
  const [date, setDate] = React.useState(todayLocal);
  const [note, setNote] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await addSavingsContributionAction({
      goalId: goal.id,
      direction,
      amount,
      contributionDate: date,
      note,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(direction === 'deposit' ? 'Contribution logged.' : 'Withdrawal logged.');
    setAmount('');
    setNote('');
    router.refresh();
  };

  const handleStatus = async (status: 'active' | 'completed' | 'archived') => {
    const res = await completeSavingsGoalAction({ id: goal.id, status });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Goal marked as ${status}.`);
    router.refresh();
  };

  const handleDeleteContribution = async (id: string) => {
    const res = await deleteSavingsContributionAction({ id, goalId: goal.id });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Entry deleted.');
    router.refresh();
  };

  const handleDeleteGoal = async () => {
    setDeleting(true);
    const res = await deleteSavingsGoalAction({ id: goal.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      setDeleteOpen(false);
      return;
    }
    toast.success('Savings goal deleted.');
    router.push('/finance/savings');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/finance/savings"
          className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Savings Goals
        </Link>
        <div className="flex items-center gap-2">
          {goal.status !== 'completed' ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleStatus('completed')}
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Mark completed
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => void handleStatus('active')}
            >
              Reopen goal
            </Button>
          )}
          <Button type="button" variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-[1.25rem]">{goal.name}</CardTitle>
                <Badge variant={goal.status === 'completed' ? 'success' : 'primary'}>
                  {goal.status}
                </Badge>
              </div>
              <CardDescription className="mt-1">
                {goal.targetDate ? `Target date: ${goal.targetDate}` : 'Flexible target date'}
                {goal.linkedAccountName ? ` · Linked to ${goal.linkedAccountName}` : ''}
              </CardDescription>
            </div>
            <div className="text-right">
              <p className="text-[1.375rem] font-semibold">
                <MoneyText amount={goal.currentAmount} currency={goal.currency} />
              </p>
              <p className="text-[0.8125rem] text-text-secondary">
                of <MoneyText amount={goal.targetAmount} currency={goal.currency} /> ({goal.progressPct}%)
              </p>
            </div>
          </div>
          <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-surface-sunken">
            <div className="h-full rounded-full bg-success" style={{ width: `${goal.progressPct}%` }} />
          </div>
        </CardHeader>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Log Contribution / Withdrawal</CardTitle>
            <CardDescription>
              Withdrawals are guarded so net saved balance never drops below 0.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleAdd(e)} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="sc-dir">Action</Label>
                <Select
                  id="sc-dir"
                  value={direction}
                  onChange={(e) => setDirection(e.target.value as 'deposit' | 'withdraw')}
                >
                  <option value="deposit">Add contribution (+)</option>
                  <option value="withdraw">Withdraw (−)</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-amt" requiredIndicator>
                  Amount ({goal.currency})
                </Label>
                <Input
                  id="sc-amt"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="5000"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-date" requiredIndicator>
                  Date
                </Label>
                <Input
                  id="sc-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sc-note">Note (optional)</Label>
                <Input
                  id="sc-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Monthly savings transfer"
                />
              </div>
              <Button type="submit" isLoading={submitting} className="w-full">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {direction === 'deposit' ? 'Add contribution' : 'Record withdrawal'}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Contribution History ({contributions.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {contributions.length === 0 ? (
              <p className="py-4 text-[0.875rem] text-text-secondary">
                No contributions recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-border/70">
                {contributions.map((c) => {
                  const isPos = !c.amount.startsWith('-');
                  return (
                    <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div>
                        <p className="text-[0.875rem] font-medium text-text-primary">
                          {c.note || (isPos ? 'Contribution' : 'Withdrawal')}
                        </p>
                        <p className="text-[0.75rem] text-text-secondary">{c.contributionDate}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <MoneyText
                          amount={c.amount}
                          currency={c.currency}
                          tone={isPos ? 'income' : 'expense'}
                          showPlusSign={isPos}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label="Delete contribution"
                          onClick={() => void handleDeleteContribution(c.id)}
                          className="h-7 w-7 min-h-7 min-w-7 text-text-secondary hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete "${goal.name}"?`}
        description="Deletes this savings goal and its contribution log."
        confirmLabel="Delete goal"
        destructive
        isLoading={deleting}
        onConfirm={handleDeleteGoal}
      />
    </div>
  );
}
