'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Calendar, Check, Repeat } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { TaskWithMeta } from '@/features/planner/server/queries';
import { scheduleTaskAction, setTaskStatusAction } from '@/features/planner/server/actions';
import { cn } from '@/lib/utils/cn';

const PRIORITY_VARIANT = {
  urgent: 'danger',
  high: 'warning',
  medium: 'primary',
  low: 'default',
  none: 'default',
} as const;

export function TaskListItem({
  task,
  todayLocal,
  showMoveToToday = false,
}: {
  task: TaskWithMeta;
  todayLocal: string;
  showMoveToToday?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);
  const done = task.status === 'done';
  const overdue = !done && task.status !== 'cancelled' && task.due_date !== null && task.due_date < todayLocal;

  const handleToggle = async () => {
    setBusy(true);
    const res = await setTaskStatusAction({
      id: task.id,
      status: done ? 'todo' : 'done',
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    if (res.data.nextTaskId) {
      toast.success('Task completed — next recurring instance scheduled.');
    }
    router.refresh();
  };

  const handleMoveToday = async () => {
    setBusy(true);
    const res = await scheduleTaskAction({
      id: task.id,
      scheduledDate: todayLocal,
      dueDate: todayLocal,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Rescheduled for today.');
    router.refresh();
  };

  return (
    <div className="orbit-glass-subtle flex items-start justify-between gap-3 rounded-[14px] px-3.5 py-3 transition-all hover:border-[var(--glass-border-hover)]">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <button
          type="button"
          disabled={busy}
          aria-label={done ? `Mark "${task.title}" incomplete` : `Complete "${task.title}"`}
          aria-pressed={done}
          onClick={() => void handleToggle()}
          className={cn(
            'mt-0.5 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-[7px] border transition-all disabled:opacity-50',
            done
              ? 'border-indigo-400 bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-[0_0_12px_rgb(99_102_241/0.45)]'
              : 'border-[var(--glass-border-hover)] bg-[var(--glass-bg-strong)] hover:border-primary',
          )}
        >
          {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
        </button>

        <div className="min-w-0 flex-1">
          <Link
            href={`/planner/tasks/${task.id}`}
            className={cn(
              'block truncate text-[0.9375rem] font-medium hover:text-primary',
              done ? 'text-text-tertiary line-through' : 'text-text-primary',
            )}
          >
            {task.title}
          </Link>

          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.75rem]">
            {task.priority !== 'none' ? (
              <Badge variant={PRIORITY_VARIANT[task.priority]}>{task.priority}</Badge>
            ) : null}
            {task.status === 'in_progress' ? <Badge variant="primary">In progress</Badge> : null}
            {task.status === 'blocked' ? <Badge variant="danger">Blocked</Badge> : null}
            {task.due_date ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1',
                  overdue ? 'font-medium text-danger' : 'text-text-secondary',
                )}
              >
                <Calendar className="h-3 w-3" aria-hidden="true" />
                {overdue ? `Overdue · ${task.due_date}` : task.due_date}
              </span>
            ) : null}
            {task.subtasksTotal > 0 ? (
              <Badge variant="default">
                {task.subtasksDone}/{task.subtasksTotal} subtasks
              </Badge>
            ) : null}
            {task.recurrence ? (
              <span className="inline-flex items-center gap-1 text-text-secondary" title="Recurring task">
                <Repeat className="h-3 w-3" aria-hidden="true" />
                Recurring
              </span>
            ) : null}
            {task.tags.slice(0, 3).map((tag) => (
              <Badge key={tag} variant="default">
                #{tag}
              </Badge>
            ))}
          </div>
        </div>
      </div>

      {showMoveToToday && overdue ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => void handleMoveToday()}
          className="shrink-0"
        >
          Move to today
        </Button>
      ) : null}
    </div>
  );
}
