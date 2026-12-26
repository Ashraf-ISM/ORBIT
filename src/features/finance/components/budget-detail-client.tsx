'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Save, Trash2 } from 'lucide-react';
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
  deleteBudgetAction,
  deleteBudgetLineAction,
  updateBudgetAction,
  upsertBudgetLineAction,
} from '@/features/finance/server/actions';
import type { BudgetWithStatus, CategoryRow } from '@/features/finance/server/queries';
import { cn } from '@/lib/utils/cn';

export function BudgetDetailClient({
  budget,
  expenseCategories,
}: {
  budget: BudgetWithStatus;
  expenseCategories: CategoryRow[];
}) {
  const router = useRouter();
  const [name, setName] = React.useState(budget.name);
  const [startDate, setStartDate] = React.useState(budget.startDate);
  const [endDate, setEndDate] = React.useState(budget.endDate);
  const [warningThresholdPct, setWarningThresholdPct] = React.useState(
    String(budget.warningThresholdPct),
  );
  const [savingHeader, setSavingHeader] = React.useState(false);

  const [categoryId, setCategoryId] = React.useState(expenseCategories[0]?.id ?? '');
  const [limitAmount, setLimitAmount] = React.useState('');
  const [addingLine, setAddingLine] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const handleSaveHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingHeader(true);
    const res = await updateBudgetAction({
      id: budget.id,
      name,
      startDate,
      endDate,
      warningThresholdPct: Number(warningThresholdPct) || 80,
      notes: budget.notes,
    });
    setSavingHeader(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Budget settings updated.');
    router.refresh();
  };

  const handleUpsertLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId || !limitAmount.trim()) return;
    setAddingLine(true);
    const res = await upsertBudgetLineAction({
      budgetId: budget.id,
      categoryId,
      limitAmount: limitAmount.trim(),
    });
    setAddingLine(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Category budget limit saved.');
    setLimitAmount('');
    router.refresh();
  };

  const handleRemoveLine = async (lineId: string) => {
    const res = await deleteBudgetLineAction({ lineId, budgetId: budget.id });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Category removed from budget.');
    router.refresh();
  };

  const handleDeleteBudget = async () => {
    setDeleting(true);
    const res = await deleteBudgetAction({ id: budget.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      setDeleteOpen(false);
      return;
    }
    toast.success('Budget deleted.');
    router.push('/finance/budgets');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/finance/budgets"
          className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Budgets
        </Link>
        <Button type="button" variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Delete budget
        </Button>
      </div>

      {/* Summary Banner */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CardTitle className="text-[1.25rem]">{budget.name}</CardTitle>
                <Badge variant="default">{budget.currency}</Badge>
              </div>
              <CardDescription className="mt-1">
                {budget.startDate} to {budget.endDate} · Warning at {budget.warningThresholdPct}%
              </CardDescription>
            </div>
            <div className="text-right">
              <p className="text-[0.875rem] text-text-secondary">
                Spent <MoneyText amount={budget.totalSpent} currency={budget.currency} className="text-text-primary" /> of{' '}
                <MoneyText amount={budget.totalLimit} currency={budget.currency} className="text-text-primary" />
              </p>
              <p className="mt-0.5 text-[0.8125rem] text-text-secondary">
                Remaining:{' '}
                <MoneyText
                  amount={budget.totalRemaining}
                  currency={budget.currency}
                  className={Number(budget.totalRemaining) < 0 ? 'text-danger' : 'text-success'}
                />
              </p>
            </div>
          </div>
          {budget.excludedOtherCurrencyCount > 0 ? (
            <p className="mt-2 rounded-[8px] border border-warning/40 bg-warning-soft/20 px-3 py-2 text-[0.8125rem] text-warning">
              {budget.excludedOtherCurrencyCount} matching expense transaction(s) in another currency were
              excluded from this {budget.currency} budget (D-007).
            </p>
          ) : null}
        </CardHeader>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Category Lines */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Category Limits ({budget.lines.length})</CardTitle>
            <CardDescription>
              Actual spend includes expense transactions in {budget.currency} within this period.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={(e) => void handleUpsertLine(e)} className="flex flex-wrap items-end gap-2">
              <div className="min-w-[12rem] flex-1 space-y-1">
                <Label htmlFor="bl-cat">Expense category</Label>
                <Select
                  id="bl-cat"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-40 space-y-1">
                <Label htmlFor="bl-amt">Limit ({budget.currency})</Label>
                <Input
                  id="bl-amt"
                  inputMode="decimal"
                  placeholder="10000"
                  value={limitAmount}
                  onChange={(e) => setLimitAmount(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" size="sm" isLoading={addingLine}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Set limit
              </Button>
            </form>

            {budget.lines.length === 0 ? (
              <p className="py-4 text-[0.875rem] text-text-secondary">
                Add at least one expense category limit above to start tracking budget utilization.
              </p>
            ) : (
              <ul className="space-y-3">
                {budget.lines.map((line) => (
                  <li key={line.lineId} className="rounded-[12px] border border-border p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[0.875rem] font-semibold text-text-primary">
                          {line.categoryName}
                        </span>
                        <Badge
                          variant={
                            line.state === 'over'
                              ? 'danger'
                              : line.state === 'warning'
                                ? 'warning'
                                : 'success'
                          }
                        >
                          {line.utilizationPct}%
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-[0.8125rem]">
                        <MoneyText amount={line.spentAmount} currency={budget.currency} />
                        <span className="text-text-tertiary">/</span>
                        <MoneyText amount={line.limitAmount} currency={budget.currency} />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove ${line.categoryName}`}
                          onClick={() => void handleRemoveLine(line.lineId)}
                          className="h-7 w-7 min-h-7 min-w-7 text-text-secondary hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-sunken">
                      <div
                        className={cn(
                          'h-full rounded-full',
                          line.state === 'over'
                            ? 'bg-danger'
                            : line.state === 'warning'
                              ? 'bg-warning'
                              : 'bg-primary',
                        )}
                        style={{ width: `${Math.min(line.utilizationPct, 100)}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[0.75rem] text-text-secondary">
                      {Number(line.remainingAmount) < 0 ? 'Over by ' : 'Remaining '}
                      <MoneyText
                        amount={
                          Number(line.remainingAmount) < 0
                            ? line.remainingAmount.replace(/^-/, '')
                            : line.remainingAmount
                        }
                        currency={budget.currency}
                        className={Number(line.remainingAmount) < 0 ? 'text-danger' : 'text-text-primary'}
                      />
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Edit Header */}
        <Card>
          <CardHeader>
            <CardTitle>Budget Settings</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSaveHeader(e)} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="eb-name">Name</Label>
                <Input id="eb-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="eb-start">Start date</Label>
                <Input
                  id="eb-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="eb-end">End date</Label>
                <Input
                  id="eb-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="eb-warn">Warning threshold (%)</Label>
                <Input
                  id="eb-warn"
                  type="number"
                  min={1}
                  max={100}
                  value={warningThresholdPct}
                  onChange={(e) => setWarningThresholdPct(e.target.value)}
                />
              </div>
              <Button type="submit" isLoading={savingHeader} className="w-full">
                <Save className="h-4 w-4" aria-hidden="true" />
                Save settings
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete "${budget.name}"?`}
        description="Deletes this budget and its category limits without affecting transactions."
        confirmLabel="Delete budget"
        destructive
        isLoading={deleting}
        onConfirm={handleDeleteBudget}
      />
    </div>
  );
}
