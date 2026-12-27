'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  Sparkles,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { MarkdownPreview } from '@/features/vault/components/markdown-preview';
import {
  confirmAiProposalAction,
  rejectAiProposalAction,
} from '@/features/ai/server/actions';
import type { AiProposalRow } from '@/features/ai/server/queries';

const TOOL_TITLES: Record<AiProposalRow['tool_name'], string> = {
  propose_transaction: 'Transaction Draft',
  propose_tasks: 'Task Checklist Draft',
  propose_event: 'Calendar Event Draft',
  propose_note: 'Vault Note Draft',
  propose_budget_adjustment: 'Budget Adjustment Draft',
  propose_habit_log: 'Habit Check-In Draft',
};

function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

export function AiProposalCard({
  proposal,
  onStatusChange,
}: {
  proposal: AiProposalRow;
  onStatusChange?: (proposalId: string, nextStatus: AiProposalRow['status'], href?: string) => void;
}) {
  const router = useRouter();
  const payload = asRecord(proposal.payload);
  const preview = asRecord(proposal.preview);

  const [status, setStatus] = React.useState<AiProposalRow['status']>(proposal.status);
  const [resultHref, setResultHref] = React.useState<string | null>(
    proposal.status === 'confirmed' && proposal.result_id
      ? proposal.tool_name === 'propose_transaction'
        ? `/finance/transactions/${proposal.result_id}`
        : proposal.tool_name === 'propose_note'
          ? `/vault/notes/${proposal.result_id}`
          : proposal.tool_name === 'propose_budget_adjustment'
            ? `/finance/budgets/${proposal.result_id}`
            : null
      : null,
  );
  const [submitting, setSubmitting] = React.useState(false);

  // Editable overrides for propose_transaction
  const [txAmount, setTxAmount] = React.useState(
    typeof payload.amount === 'string' ? Number(payload.amount).toFixed(2) : '',
  );
  const [txDate, setTxDate] = React.useState(typeof payload.date === 'string' ? payload.date : '');
  const [txDesc, setTxDesc] = React.useState(
    typeof payload.description === 'string' ? payload.description : '',
  );
  const [txAccountId, setTxAccountId] = React.useState(
    typeof payload.accountId === 'string' ? payload.accountId : '',
  );
  const [txCategoryId, setTxCategoryId] = React.useState(
    typeof payload.categoryId === 'string' ? payload.categoryId : '',
  );

  // Editable task checkboxes for propose_tasks
  const rawTasks = Array.isArray(payload.tasks)
    ? (payload.tasks as Array<Record<string, unknown>>)
    : [];
  const [selectedTaskIndexes, setSelectedTaskIndexes] = React.useState<number[]>(() =>
    rawTasks.map((_t, idx) => idx),
  );

  const accountOptions = Array.isArray(preview.accountOptions)
    ? (preview.accountOptions as Array<{ id: string; name: string; currency: string }>)
    : [];
  const categoryOptions = Array.isArray(preview.categoryOptions)
    ? (preview.categoryOptions as Array<{ id: string; name: string }>)
    : [];
  const warnings = Array.isArray(preview.warnings)
    ? (preview.warnings as string[])
    : [];

  const handleConfirm = async () => {
    setSubmitting(true);
    let overrides: Record<string, unknown> | undefined;

    if (proposal.tool_name === 'propose_transaction') {
      overrides = {
        amount: txAmount,
        date: txDate,
        description: txDesc,
        accountId: txAccountId || null,
        categoryId: txCategoryId || null,
      };
    } else if (proposal.tool_name === 'propose_tasks') {
      const selectedSet = new Set(selectedTaskIndexes);
      overrides = {
        tasks: rawTasks.map((t, idx) => ({ ...t, selected: selectedSet.has(idx) })),
      };
    }

    const res = await confirmAiProposalAction({
      proposalId: proposal.id,
      overrides,
    });
    setSubmitting(false);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }

    setStatus('confirmed');
    setResultHref(res.data.href);
    onStatusChange?.(proposal.id, 'confirmed', res.data.href);
    toast.success(res.data.summary);
    router.refresh();
  };

  const handleReject = async () => {
    setSubmitting(true);
    const res = await rejectAiProposalAction({ proposalId: proposal.id });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setStatus('rejected');
    onStatusChange?.(proposal.id, 'rejected');
    toast.info('Draft dismissed — nothing was saved.');
    router.refresh();
  };

  const isPending = status === 'pending';

  return (
    <Card className="orbit-glass-kpi-violet border-violet-400/45 shadow-[0_0_28px_-8px_rgb(139_92_246/0.32)]">
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-violet-400/35 bg-violet-500/15 text-accent-ai"
            aria-hidden="true"
          >
            <Sparkles className="h-4 w-4" />
          </span>
          <CardTitle className="text-[1rem]">{TOOL_TITLES[proposal.tool_name]}</CardTitle>
        </div>
        <Badge
          variant={
            status === 'confirmed'
              ? 'success'
              : status === 'rejected' || status === 'expired'
                ? 'default'
                : status === 'failed'
                  ? 'danger'
                  : 'ai'
          }
        >
          {status === 'pending'
            ? 'Awaiting confirmation'
            : status === 'confirmed'
              ? 'Saved'
              : status}
        </Badge>
      </CardHeader>

      <CardContent className="space-y-4">
        {warnings.length > 0 && isPending ? (
          <div className="space-y-1 rounded-[10px] border border-warning/40 bg-warning-soft/50 p-3 text-xs text-warning">
            {warnings.map((w, i) => (
              <p key={i} className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{w}</span>
              </p>
            ))}
          </div>
        ) : null}

        {proposal.tool_name === 'propose_transaction' ? (
          <div className="space-y-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={payload.type === 'income' ? 'success' : 'default'}>
                {payload.type === 'income' ? 'Income' : 'Expense'}
              </Badge>
              <span className="text-xs text-text-secondary">
                {typeof preview.extractor === 'string' && preview.extractor === 'local_parser'
                  ? 'Parsed locally (no LLM quota used)'
                  : 'Extracted by ORBIT AI'}
              </span>
            </div>

            {isPending ? (
              <div className="orbit-glass-subtle grid gap-3 rounded-[14px] p-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor={`prop-amt-${proposal.id}`}>
                    Amount ({String(payload.currency ?? 'INR')})
                  </Label>
                  <Input
                    id={`prop-amt-${proposal.id}`}
                    inputMode="decimal"
                    value={txAmount}
                    onChange={(e) => setTxAmount(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`prop-date-${proposal.id}`}>Date</Label>
                  <Input
                    id={`prop-date-${proposal.id}`}
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor={`prop-desc-${proposal.id}`}>Description</Label>
                  <Input
                    id={`prop-desc-${proposal.id}`}
                    value={txDesc}
                    onChange={(e) => setTxDesc(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`prop-acct-${proposal.id}`}>Account</Label>
                  <Select
                    id={`prop-acct-${proposal.id}`}
                    value={txAccountId}
                    onChange={(e) => setTxAccountId(e.target.value)}
                  >
                    <option value="">Select account…</option>
                    {accountOptions.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({a.currency})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`prop-cat-${proposal.id}`}>Category</Label>
                  <Select
                    id={`prop-cat-${proposal.id}`}
                    value={txCategoryId}
                    onChange={(e) => setTxCategoryId(e.target.value)}
                  >
                    <option value="">Uncategorized</option>
                    {categoryOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            ) : (
              <p className="text-text-secondary">
                <strong className="text-text-primary">
                  {String(payload.currency ?? 'INR')} {txAmount}
                </strong>{' '}
                — {txDesc} ({txDate})
              </p>
            )}
          </div>
        ) : null}

        {proposal.tool_name === 'propose_tasks' ? (
          <ul className="space-y-2 text-sm">
            {rawTasks.map((t, idx) => {
              const checked = selectedTaskIndexes.includes(idx);
              return (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-[10px] border border-border bg-surface p-2.5"
                >
                  <input
                    type="checkbox"
                    disabled={!isPending}
                    checked={checked}
                    onChange={() =>
                      setSelectedTaskIndexes((prev) =>
                        prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
                      )
                    }
                    className="mt-1 h-4 w-4 accent-primary"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-text-primary">{String(t.title ?? '')}</p>
                    <p className="text-xs text-text-secondary">
                      Priority: {String(t.priority ?? 'medium')}
                      {t.dueDate ? ` · Due ${String(t.dueDate)}` : ''}
                      {t.scheduledDate ? ` · Scheduled ${String(t.scheduledDate)}` : ''}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : null}

        {proposal.tool_name === 'propose_event' ? (
          <div className="rounded-[10px] border border-border bg-surface p-3 text-sm space-y-1">
            <p className="font-medium text-text-primary">{String(payload.title ?? '')}</p>
            <p className="text-xs text-text-secondary">
              {String(payload.startAt ?? '')} → {String(payload.endAt ?? '')}
            </p>
            {payload.location ? (
              <p className="text-xs text-text-secondary">Location: {String(payload.location)}</p>
            ) : null}
          </div>
        ) : null}

        {proposal.tool_name === 'propose_note' ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-text-primary">{String(payload.title ?? '')}</p>
            <div className="max-h-48 overflow-y-auto rounded-[10px] border border-border bg-surface p-3">
              <MarkdownPreview markdown={String(payload.contentMd ?? '')} />
            </div>
          </div>
        ) : null}

        {proposal.tool_name === 'propose_budget_adjustment' ? (
          <div className="overflow-x-auto rounded-[10px] border border-border bg-surface">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-sunken text-text-secondary">
                <tr>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">Current limit</th>
                  <th className="px-3 py-2">Proposed limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(Array.isArray(payload.lines)
                  ? (payload.lines as Array<Record<string, unknown>>)
                  : []
                ).map((l, idx) => (
                  <tr key={idx}>
                    <td className="px-3 py-2 font-medium text-text-primary">
                      {String(l.categoryName ?? '')}
                    </td>
                    <td className="px-3 py-2 tabular-nums text-text-secondary">
                      {l.oldLimit ? `${String(payload.currency ?? '')} ${Number(l.oldLimit).toFixed(2)}` : '—'}
                    </td>
                    <td className="px-3 py-2 font-medium tabular-nums text-primary">
                      {String(payload.currency ?? '')} {Number(l.newLimit ?? 0).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {proposal.tool_name === 'propose_habit_log' ? (
          <div className="rounded-[10px] border border-border bg-surface p-3 text-sm">
            Log <strong className="text-text-primary">{String(payload.habitName ?? '')}</strong> as{' '}
            <Badge variant="primary">{String(payload.status ?? 'done')}</Badge> for{' '}
            <span className="tabular-nums">{String(payload.logDate ?? '')}</span>.
          </div>
        ) : null}

        {isPending ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-xs text-text-tertiary">
              Nothing is saved until you click Confirm.
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={submitting}
                onClick={() => void handleReject()}
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Dismiss
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={submitting}
                onClick={() => void handleConfirm()}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                {submitting ? 'Saving…' : 'Confirm & Save'}
              </Button>
            </div>
          </div>
        ) : status === 'confirmed' ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-success">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Confirmed and persisted via normal ORBIT service.
            </span>
            {resultHref ? (
              <Link
                href={resultHref}
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                Open record
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
