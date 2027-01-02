'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Check, Pause, Play, Plus, Repeat, SkipForward, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { MoneyText } from '@/components/shared/money-text';
import { EmptyState } from '@/components/shared/empty-state';
import {
  confirmDueOccurrenceAction,
  createRecurringRuleAction,
  deleteRecurringRuleAction,
  skipDueOccurrenceAction,
  toggleRecurringRuleAction,
} from '@/features/finance/server/actions';
import { RECURRENCE_FREQS } from '@/features/finance/components/finance-labels';
import { RECURRENCE_FREQ_LABELS } from '@/features/finance/components/finance-labels';
import type { AccountWithBalance, CategoryRow } from '@/features/finance/server/queries';
import type { CashflowKind, PaymentMethod, RecurrenceFreq } from '@/types/database';
import type { DecimalString } from '@/lib/money';

export interface RecurringRuleView {
  id: string;
  accountId: string;
  accountName: string;
  currency: string;
  categoryId: string | null;
  categoryName: string;
  type: CashflowKind;
  amount: DecimalString;
  description: string;
  paymentMethod: PaymentMethod | null;
  freq: RecurrenceFreq;
  interval: number;
  byMonthDay: number | null;
  startDate: string;
  endDate: string | null;
  nextOccurrenceDate: string;
  autoPost: boolean;
  isActive: boolean;
}

export function RecurringClient({
  rules,
  accounts,
  categories,
  todayLocal,
}: {
  rules: RecurringRuleView[];
  accounts: AccountWithBalance[];
  categories: CategoryRow[];
  todayLocal: string;
}) {
  const router = useRouter();
  const activeAccounts = accounts.filter((a) => a.isActive);
  const [showForm, setShowForm] = React.useState(rules.length === 0 && activeAccounts.length > 0);

  const [type, setType] = React.useState<CashflowKind>('expense');
  const [accountId, setAccountId] = React.useState(activeAccounts[0]?.id ?? '');
  const [categoryId, setCategoryId] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [freq, setFreq] = React.useState<RecurrenceFreq>('monthly');
  const [interval, setInterval] = React.useState('1');
  const [byMonthDay, setByMonthDay] = React.useState('');
  const [startDate, setStartDate] = React.useState(todayLocal);
  const [endDate, setEndDate] = React.useState('');
  const [autoPost, setAutoPost] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<RecurringRuleView | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const filteredCategories = categories.filter((c) => !c.archived_at && c.kind === type);
  const dueRules = rules.filter((r) => r.isActive && r.nextOccurrenceDate <= todayLocal);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountId) {
      toast.error('Create an active account first.');
      return;
    }
    setSaving(true);
    const res = await createRecurringRuleAction({
      accountId,
      categoryId: categoryId || null,
      type,
      amount,
      description,
      paymentMethod: null,
      freq,
      interval: Number(interval) || 1,
      byMonthDay: byMonthDay ? Number(byMonthDay) : null,
      startDate,
      endDate: endDate || null,
      autoPost,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Recurring rule created.');
    setDescription('');
    setAmount('');
    setShowForm(false);
    router.refresh();
  };

  const handleConfirm = async (id: string) => {
    setBusyId(id);
    const res = await confirmDueOccurrenceAction({ id });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Posted occurrence for ${res.data.postedDate}. Next due ${res.data.nextOccurrenceDate}.`);
    router.refresh();
  };

  const handleSkip = async (id: string) => {
    setBusyId(id);
    const res = await skipDueOccurrenceAction({ id });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Skipped occurrence. Next due ${res.data.nextOccurrenceDate}.`);
    router.refresh();
  };

  const handleToggle = async (rule: RecurringRuleView) => {
    setBusyId(rule.id);
    const res = await toggleRecurringRuleAction({ id: rule.id, isActive: !rule.isActive });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(rule.isActive ? 'Rule paused.' : 'Rule resumed.');
    router.refresh();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await deleteRecurringRuleAction({ id: deleteTarget.id });
    setDeleting(false);
    setDeleteTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Recurring rule deleted.');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button
          type="button"
          size="sm"
          disabled={activeAccounts.length === 0}
          onClick={() => setShowForm((s) => !s)}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {showForm ? 'Hide form' : 'New recurring rule'}
        </Button>
      </div>

      {/* Due & Overdue Confirmation Banner (ADR-07) */}
      {dueRules.length > 0 ? (
        <Card className="border-warning/50 bg-warning-soft/15">
          <CardHeader className="pb-3">
            <CardTitle className="text-[1rem]">Due Today or Overdue ({dueRules.length})</CardTitle>
            <CardDescription>
              Confirm to post the transaction into your ledger or skip this occurrence.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {dueRules.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-surface p-3"
              >
                <div>
                  <p className="text-[0.875rem] font-medium text-text-primary">{r.description}</p>
                  <p className="text-[0.75rem] text-text-secondary">
                    Due {r.nextOccurrenceDate} · {r.accountName} · {r.categoryName}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <MoneyText amount={r.amount} currency={r.currency} className="mr-1" />
                  <Button
                    type="button"
                    size="sm"
                    disabled={busyId === r.id}
                    onClick={() => void handleConfirm(r.id)}
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Confirm &amp; Post
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busyId === r.id}
                    onClick={() => void handleSkip(r.id)}
                  >
                    <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                    Skip
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {showForm ? (
        <Card className="border-primary/35">
          <CardHeader>
            <CardTitle>Create Recurring Transaction Rule</CardTitle>
            <CardDescription>
              Automate rent, salary, subscriptions, or bills with optional auto-posting.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleCreate(e)} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rr-desc" requiredIndicator>
                  Description
                </Label>
                <Input
                  id="rr-desc"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Apartment Rent, Monthly Salary, Broadband"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rr-type">Type</Label>
                <Select
                  id="rr-type"
                  value={type}
                  onChange={(e) => {
                    setType(e.target.value as CashflowKind);
                    setCategoryId('');
                  }}
                >
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rr-acc" requiredIndicator>
                  Account
                </Label>
                <Select
                  id="rr-acc"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rr-cat">Category</Label>
                <Select
                  id="rr-cat"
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

              <div className="space-y-1.5">
                <Label htmlFor="rr-amt" requiredIndicator>
                  Amount
                </Label>
                <Input
                  id="rr-amt"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="15000"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="rr-freq">Frequency</Label>
                  <Select
                    id="rr-freq"
                    value={freq}
                    onChange={(e) => setFreq(e.target.value as RecurrenceFreq)}
                  >
                    {RECURRENCE_FREQS.map((f) => (
                      <option key={f} value={f}>
                        {RECURRENCE_FREQ_LABELS[f]}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rr-int">Every N</Label>
                  <Input
                    id="rr-int"
                    type="number"
                    min={1}
                    max={365}
                    value={interval}
                    onChange={(e) => setInterval(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="rr-start" requiredIndicator>
                  First / next occurrence date
                </Label>
                <Input
                  id="rr-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label htmlFor="rr-day">Month day (1-31)</Label>
                  <Input
                    id="rr-day"
                    type="number"
                    min={1}
                    max={31}
                    value={byMonthDay}
                    onChange={(e) => setByMonthDay(e.target.value)}
                    placeholder="Optional"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rr-end">End date</Label>
                  <Input
                    id="rr-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </div>

              <div className="sm:col-span-2">
                <Switch
                  id="rr-autopost"
                  label="Auto-post on due date"
                  description="When disabled, ORBIT prompts you to confirm or skip each occurrence manually."
                  checked={autoPost}
                  onCheckedChange={setAutoPost}
                />
              </div>

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" isLoading={saving} loadingLabel="Saving…">
                  Create rule
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {rules.length === 0 ? (
        <EmptyState
          icon={<Repeat className="h-6 w-6" />}
          title="No recurring transactions yet"
          description="Set up recurring bills, subscriptions, rent, or salary schedules to see upcoming payments 7 days ahead."
        />
      ) : (
        <div className="space-y-3">
          {rules.map((r) => (
            <Card key={r.id} className={!r.isActive ? 'opacity-70' : undefined}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[0.9375rem] font-semibold text-text-primary">
                      {r.description}
                    </span>
                    <Badge variant={r.isActive ? 'primary' : 'default'}>
                      {r.isActive ? 'Active' : 'Paused'}
                    </Badge>
                    <Badge variant="default">
                      {r.autoPost ? 'Auto-post' : 'Manual confirm'}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[0.8125rem] text-text-secondary">
                    Every {r.interval > 1 ? `${r.interval} ` : ''}
                    {RECURRENCE_FREQ_LABELS[r.freq].toLowerCase()} · Next: {r.nextOccurrenceDate} ·{' '}
                    {r.accountName} · {r.categoryName}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <MoneyText
                    amount={r.type === 'income' ? r.amount : `-${r.amount}`}
                    currency={r.currency}
                    tone={r.type === 'income' ? 'income' : 'expense'}
                    showPlusSign={r.type === 'income'}
                    className="mr-1"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busyId === r.id}
                    onClick={() => void handleToggle(r)}
                  >
                    {r.isActive ? (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Resume
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete ${r.description}`}
                    onClick={() => setDeleteTarget(r)}
                    className="h-8 w-8 min-h-8 min-w-8 text-text-secondary hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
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
        title={`Delete "${deleteTarget?.description ?? ''}"?`}
        description="Already-posted transactions stay in your ledger; future occurrences will stop."
        confirmLabel="Delete rule"
        destructive
        isLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
