import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckSquare } from 'lucide-react';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { listTasksForView } from '@/features/planner/server/queries';
import { TaskQuickComposer } from '@/features/planner/components/task-quick-composer';
import { TaskListItem } from '@/features/planner/components/task-list-item';
import { EmptyState } from '@/components/shared/empty-state';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';

export const metadata: Metadata = {
  title: 'Tasks — Planner',
};

export default async function PlannerTasksPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; priority?: string; q?: string; tag?: string }>;
}) {
  const ctx = await requireWorkspaceContext();
  const params = await searchParams;
  const view: 'all' | 'completed' | 'overdue' =
    params.view === 'completed' || params.view === 'overdue' ? params.view : 'all';

  const today = todayLocal(ctx.profile.timezone);
  const tasks = await listTasksForView(view, today, {
    priority: params.priority,
    q: params.q,
    tag: params.tag,
  });

  return (
    <div className="space-y-5">
      <TaskQuickComposer placeholder="Add a new task…" />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-[10px] border border-border bg-surface p-0.5">
          {(
            [
              { id: 'all', label: 'All Open' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'completed', label: 'Completed' },
            ] as const
          ).map((tab) => (
            <Link
              key={tab.id}
              href={`/planner/tasks?view=${tab.id}`}
              className={cn(
                'rounded-[8px] px-3 py-1.5 text-[0.8125rem] font-medium transition-colors',
                view === tab.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-text-secondary hover:text-text-primary',
              )}
            >
              {tab.label}
            </Link>
          ))}
        </div>

        <form method="get" action="/planner/tasks" className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="view" value={view} />
          <Input
            name="q"
            defaultValue={params.q ?? ''}
            placeholder="Filter tasks…"
            aria-label="Filter tasks by keyword"
            className="w-44"
          />
          <Select
            name="priority"
            defaultValue={params.priority ?? ''}
            aria-label="Filter by priority"
            className="w-32"
          >
            <option value="">All priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
            <option value="none">None</option>
          </Select>
          <Button type="submit" variant="secondary" size="sm">
            Apply
          </Button>
        </form>
      </div>

      {tasks.length === 0 ? (
        <EmptyState
          icon={<CheckSquare className="h-5 w-5" />}
          title={
            view === 'completed'
              ? 'No completed tasks yet'
              : view === 'overdue'
                ? 'Zero overdue tasks'
                : 'No matching tasks'
          }
          description="Use the composer above to add a task or adjust your current filters."
        />
      ) : (
        <div className="space-y-2">
          {tasks.map((task) => (
            <TaskListItem
              key={task.id}
              task={task}
              todayLocal={today}
              showMoveToToday={view === 'overdue'}
            />
          ))}
        </div>
      )}
    </div>
  );
}
