'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, CheckCircle2, ClipboardCheck } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { PlanningReviewRow } from '@/features/planner/server/queries';
import { savePlanningReviewAction } from '@/features/planner/server/actions';
import { cn } from '@/lib/utils/cn';

export function PlanningReviewClient({
  period,
  periodStart,
  review,
  initialSelectedTaskIds,
  openTasks,
  overdueTasks,
  completedRecently,
}: {
  period: 'day' | 'week';
  periodStart: string;
  review: PlanningReviewRow | null;
  initialSelectedTaskIds: string[];
  openTasks: Array<{ id: string; title: string; status: string; priority: string; due_date: string | null }>;
  overdueTasks: Array<{ id: string; title: string; due_date: string | null }>;
  completedRecently: Array<{ id: string; title: string; completed_at: string | null }>;
}) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = React.useState<string[]>(initialSelectedTaskIds);
  const [notes, setNotes] = React.useState(review?.notes ?? '');
  const [saving, setSaving] = React.useState(false);

  const toggleTask = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSave = async (markCompleted: boolean) => {
    setSaving(true);
    const res = await savePlanningReviewAction({
      period,
      periodStart,
      notes,
      taskIds: selectedIds,
      markCompleted,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(markCompleted ? 'Review saved & completed.' : 'Draft saved.');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-[10px] border border-border bg-surface p-0.5">
          <Link
            href="/planner/review?period=day"
            className={cn(
              'rounded-[8px] px-3 py-1.5 text-[0.8125rem] font-medium transition-colors',
              period === 'day'
                ? 'bg-primary text-primary-foreground'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            Daily Plan
          </Link>
          <Link
            href="/planner/review?period=week"
            className={cn(
              'rounded-[8px] px-3 py-1.5 text-[0.8125rem] font-medium transition-colors',
              period === 'week'
                ? 'bg-primary text-primary-foreground'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            Weekly Review
          </Link>
        </div>

        <div className="flex items-center gap-2 text-[0.8125rem] text-text-secondary">
          <span>Period starting {periodStart}</span>
          {review?.completed_at ? <Badge variant="success">Completed</Badge> : null}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Pick Focus Tasks */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-primary" aria-hidden="true" />
              {period === 'day' ? "Today's Top Priorities" : 'Next Week Focus Tasks'}
            </CardTitle>
            <CardDescription>
              Select the tasks you want to commit to for this {period}. ({selectedIds.length} selected)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {openTasks.length === 0 ? (
              <p className="text-[0.875rem] text-text-secondary">
                No open tasks to prioritize right now.
              </p>
            ) : (
              <ul className="max-h-72 divide-y divide-border/70 overflow-y-auto rounded-[10px] border border-border">
                {openTasks.map((t) => {
                  const picked = selectedIds.includes(t.id);
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => toggleTask(t.id)}
                        className={cn(
                          'flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors',
                          picked ? 'bg-primary-soft/50' : 'hover:bg-surface-sunken',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={cn(
                              'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                              picked
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-border-strong bg-surface',
                            )}
                          >
                            {picked ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                          </span>
                          <span className="truncate text-[0.875rem] font-medium text-text-primary">
                            {t.title}
                          </span>
                        </div>
                        {t.due_date ? (
                          <span className="shrink-0 text-[0.75rem] text-text-secondary">
                            {t.due_date}
                          </span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="review-notes">
                {period === 'day'
                  ? 'Daily intention & blockers (Markdown)'
                  : 'Wins, slipped items & next-week adjustments (Markdown)'}
              </Label>
              <Textarea
                id="review-notes"
                rows={6}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Write a concise plan or reflection…"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => void handleSave(false)}
              >
                Save draft
              </Button>
              <Button
                type="button"
                disabled={saving}
                onClick={() => void handleSave(true)}
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {saving ? 'Saving…' : 'Complete review'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Summary Context */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Completed (Last 7 Days)</CardTitle>
            </CardHeader>
            <CardContent>
              {completedRecently.length === 0 ? (
                <p className="text-[0.8125rem] text-text-secondary">No tasks completed yet this week.</p>
              ) : (
                <ul className="space-y-1.5 text-[0.8125rem]">
                  {completedRecently.slice(0, 10).map((t) => (
                    <li key={t.id} className="truncate text-text-secondary">
                      ✓ {t.title}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Slipped / Overdue ({overdueTasks.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {overdueTasks.length === 0 ? (
                <p className="text-[0.8125rem] text-text-secondary">Zero overdue tasks.</p>
              ) : (
                <ul className="space-y-1.5 text-[0.8125rem]">
                  {overdueTasks.slice(0, 10).map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-2">
                      <Link
                        href={`/planner/tasks/${t.id}`}
                        className="truncate text-danger hover:underline"
                      >
                        {t.title}
                      </Link>
                      <span className="shrink-0 text-[0.75rem] text-text-tertiary">
                        {t.due_date}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
