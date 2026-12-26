import type { Metadata } from 'next';
import Link from 'next/link';
import { Calendar, CheckCircle2 } from 'lucide-react';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { formatLocalDateDisplay, todayLocal } from '@/lib/dates';
import { getTodayPlannerData } from '@/features/planner/server/queries';
import { TaskQuickComposer } from '@/features/planner/components/task-quick-composer';
import { TaskListItem } from '@/features/planner/components/task-list-item';
import { EmptyState } from '@/components/shared/empty-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

export const metadata: Metadata = {
  title: 'Today — Planner',
};

export default async function PlannerTodayPage() {
  const ctx = await requireWorkspaceContext();
  const tz = ctx.profile.timezone || 'Asia/Kolkata';
  const today = todayLocal(tz);
  const data = await getTodayPlannerData(today, tz);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[1.125rem] font-semibold text-text-primary">
          {formatLocalDateDisplay(today, ctx.profile.locale)}
        </h2>
        <div className="flex items-center gap-2">
          <Badge variant="primary">{data.today.length} today</Badge>
          {data.overdue.length > 0 ? (
            <Badge variant="danger">{data.overdue.length} overdue</Badge>
          ) : null}
        </div>
      </div>

      <TaskQuickComposer
        defaultScheduledDate={today}
        placeholder="Add a task for today…"
      />

      {data.overdue.length > 0 ? (
        <section aria-label="Overdue tasks" className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[0.875rem] font-semibold text-danger">
              Overdue ({data.overdue.length})
            </h3>
            <Link
              href="/planner/tasks?view=overdue"
              className="text-[0.8125rem] font-medium text-primary hover:underline"
            >
              View all overdue
            </Link>
          </div>
          <div className="space-y-2">
            {data.overdue.map((task) => (
              <TaskListItem key={task.id} task={task} todayLocal={today} showMoveToToday />
            ))}
          </div>
        </section>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <section aria-label="Today's tasks" className="space-y-3 lg:col-span-2">
          <h3 className="text-[0.875rem] font-semibold text-text-primary">
            Scheduled &amp; Due Today ({data.today.length})
          </h3>
          {data.today.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5" />}
              title="Clear schedule for today"
              description="Add a task above, pull from your backlog in Tasks, or run a Daily Plan in Review."
            />
          ) : (
            <div className="space-y-2">
              {data.today.map((task) => (
                <TaskListItem key={task.id} task={task} todayLocal={today} />
              ))}
            </div>
          )}
        </section>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-[0.9375rem]">
                <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
                Today&apos;s Events
              </CardTitle>
              <Link href="/planner/calendar" className="text-[0.75rem] font-medium text-primary hover:underline">
                Calendar →
              </Link>
            </div>
          </CardHeader>
          <CardContent>
            {data.events.length === 0 ? (
              <p className="text-[0.8125rem] text-text-secondary">
                No calendar events scheduled today.
              </p>
            ) : (
              <ul className="space-y-2">
                {data.events.map((ev) => (
                  <li
                    key={ev.occurrenceKey}
                    className="rounded-[8px] border border-border bg-surface-sunken/60 p-2.5"
                  >
                    <p className="text-[0.875rem] font-medium text-text-primary">{ev.title}</p>
                    <p className="text-[0.75rem] text-text-secondary">
                      {ev.allDay
                        ? 'All day'
                        : `${new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(new Date(ev.startAt!))} – ${new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: tz }).format(new Date(ev.endAt!))}`}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
