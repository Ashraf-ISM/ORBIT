'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Copy, PieChart, Plus, Trash2 } from 'lucide-react';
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
import {
  copyBudgetNextMonthAction,
  createBudgetAction,
  deleteBudgetAction,
} from '@/features/finance/server/actions';
import { COMMON_CURRENCIES } from '@/features/finance/components/finance-labels';
import { resolveAnalyticsPeriod } from '@/features/finance/domain/calculations';
import type { BudgetWithStatus, CategoryRow } from '@/features/finance/server/queries';
import { cn } from '@/lib/utils/cn';

export function BudgetsClient({
  budgets,
  expenseCategories,
  defaultCurrency,
  todayLocal,
}: {
  budgets: BudgetWithStatus[];
  expenseCategories: CategoryRow[];
  defaultCurrency: string;
  todayLocal: string;
}) {
  const router = useRouter();
  const thisMonth = resolveAnalyticsPeriod('this_month', todayLocal);
  const [showForm, setShowForm] = React.useState(budgets.length === 0);

  const [name, setName] = React.useState(`${todayLocal.slice(0, 7)} Budget`);
  const [periodType, setPeriodType] = React.useState<'monthly' | 'custom'>('monthly');
  const [startDate, setStartDate] = React.useState(thisMonth.from);
  const [endDate, setEndDate] = React.useState(thisMonth.to);
  const [currency, setCurrency] = React.useState(defaultCurrency || 'INR');
  const [warningThresholdPct, setWarningThresholdPct] = React.useState('80');
  const [initialCategoryId, setInitialCategoryId] = React.useState(expenseCategories[0]?.id ?? '');
  const [initialLimit, setInitialLimit] = React.useState('');
  const [saving, setSaving] = React.useState(false);

  const [copyingId, setCopyingId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<BudgetWithStatus | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const lines =
      initialCategoryId && initialLimit.trim()
        ? [{ categoryId: initialCategoryId, limitAmount: initialLimit.trim() }]
        : [];
    const res = await createBudgetAction({
      name,
      periodType,
      startDate,
      endDate,
      currency,
      warningThresholdPct: Number(warningThresholdPct) || 80,
      notes: '',
      lines,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Budget created.');
    setShowForm(false);
    router.push(`/finance/budgets/${res.data.id}`);
    router.refresh();
  };

  const handleCopyNextMonth = async (budgetId: string) => {
    setCopyingId(budgetId);
    const res = await copyBudgetNextMonthAction({ budgetId });
    setCopyingId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Copied budget lines to next month.');
    router.push(`/finance/budgets/${res.data.id}`);
    router.refresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteBudgetAction({ id: deleteTarget.id });
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Budget deleted.');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button type="button" size="sm" onClick={() => setShowForm((s) => !s)}>
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {showForm ? 'Hide form' : 'New budget'}
        </Button>
      </div>

      {showForm ? (
        <Card className="border-primary/35">
          <CardHeader>
            <CardTitle>Create Budget</CardTitle>
            <CardDescription>
              Track category expense limits in one currency. Transactions in other currencies are
              excluded and flagged clearly.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="bud-name" requiredIndicator>
                  Budget name
                </Label>
                <Input
                  id="bud-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="bud-type">Period type</Label>
                <Select
                  id="bud-type"
                  value={periodType}
                  onChange={(e) => setPeriodType(e.target.value as 'monthly' | 'custom')}
                >
                  <option value="monthly">Monthly</option>
                  <option value="custom">Custom range</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="bud-start" requiredIndicator>
                  Start date
                </Label>
                <Input
                  id="bud-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="bud-end" requiredIndicator>
                  End date
                </Label>
                <Input
                  id="bud-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="bud-curr">Currency</Label>
                <Select
                  id="bud-curr"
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
                <Label htmlFor="bud-warn">Warning threshold (%)</Label>
                <Input
                  id="bud-warn"
                  type="number"
                  min={1}
                  max={100}
                  value={warningThresholdPct}
                  onChange={(e) => setWarningThresholdPct(e.target.value)}
                />
              </div>

              {expenseCategories.length > 0 ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="bud-cat">First category limit (optional)</Label>
                    <Select
                      id="bud-cat"
                      value={initialCategoryId}
                      onChange={(e) => setInitialCategoryId(e.target.value)}
                    >
                      {expenseCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bud-limit">Category limit ({currency})</Label>
                    <Input
                      id="bud-limit"
                      inputMode="decimal"
                      placeholder="e.g. 10000"
                      value={initialLimit}
                      onChange={(e) => setInitialLimit(e.target.value)}
                    />
                  </div>
                </>
              ) : null}

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={saving} loadingLabel="Creating…">
                  Create budget
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {budgets.length === 0 ? (
        <EmptyState
          icon={<PieChart className="h-6 w-6" />}
          title="No budgets yet"
          description="Set monthly or custom spending limits per expense category to monitor utilization and warning thresholds."
          action={
            <Button type="button" onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create first budget
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {budgets.map((b) => (
            <Card key={b.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <Link
                      href={`/finance/budgets/${b.id}`}
                      className="text-[1rem] font-semibold text-text-primary hover:text-primary"
                    >
                      {b.name}
                    </Link>
                    <p className="mt-0.5 text-[0.75rem] text-text-secondary">
                      {b.startDate} to {b.endDate} · {b.lines.length} categor
                      {b.lines.length === 1 ? 'y' : 'ies'}
                    </p>
                  </div>
                  <Badge
                    variant={
                      b.overallUtilizationPct > 100
                        ? 'danger'
                        : b.overallUtilizationPct >= b.warningThresholdPct
                          ? 'warning'
                          : 'success'
                    }
                  >
                    {b.overallUtilizationPct}% used
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-baseline justify-between text-[0.875rem]">
                  <span className="text-text-secondary">
                    Spent <MoneyText amount={b.totalSpent} currency={b.currency} className="text-text-primary" />
                  </span>
                  <span className="text-text-secondary">
                    Limit <MoneyText amount={b.totalLimit} currency={b.currency} className="text-text-primary" />
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                  <div
                    className={cn(
                      'h-full rounded-full',
                      b.overallUtilizationPct > 100
                        ? 'bg-danger'
                        : b.overallUtilizationPct >= b.warningThresholdPct
                          ? 'bg-warning'
                          : 'bg-primary',
                    )}
                    style={{ width: `${Math.min(b.overallUtilizationPct, 100)}%` }}
                  />
                </div>
                {b.excludedOtherCurrencyCount > 0 ? (
                  <p className="text-[0.75rem] text-warning">
                    {b.excludedOtherCurrencyCount} expense transaction(s) in other currencies excluded.
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <Link
                    href={`/finance/budgets/${b.id}`}
                    className="text-[0.8125rem] font-medium text-primary hover:underline"
                  >
                    Manage category limits →
                  </Link>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      isLoading={copyingId === b.id}
                      onClick={() => void handleCopyNextMonth(b.id)}
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy next month
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${b.name}`}
                      onClick={() => setDeleteTarget(b)}
                      className="h-8 w-8 min-h-8 min-w-8 text-text-secondary hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Delete "${deleteTarget?.name ?? ''}"?`}
        description="This deletes the budget and its category limits. Your transactions are unaffected."
        confirmLabel="Delete budget"
        destructive
        isLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
