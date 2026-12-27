import type { Metadata } from 'next';
import Link from 'next/link';
import { Calendar, CheckCircle2, Clock, KanbanSquare, Sparkles } from 'lucide-react';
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

function buildCurrentWeekStrip(todayYmd: string) {
  const [y, m, d] = todayYmd.split('-').map(Number);
  const anchor = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1));
  const isoDay = anchor.getUTCDay() === 0 ? 7 : anchor.getUTCDay();
  const mondayOffset = 1 - isoDay;
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return labels.map((label, idx) => {
    const dt = new Date(anchor.getTime() + (mondayOffset + idx) * 86_400_000);
    const ymd = dt.toISOString().slice(0, 10);
    return {
      label,
      dayNum: String(dt.getUTCDate()),
      ymd,
      isToday: ymd === todayYmd,
    };
  });
}

export default async function PlannerTodayPage() {
  const ctx = await requireWorkspaceContext();
  const tz = ctx.profile.timezone || 'Asia/Kolkata';
  const today = todayLocal(tz);
  const data = await getTodayPlannerData(today, tz);
  const weekDays = buildCurrentWeekStrip(today);

  const totalToday = data.today.length;
  const doneToday = data.today.filter((t) => t.status === 'done').length;
  const completionPct = totalToday > 0 ? Math.round((doneToday / totalToday) * 100) : 0;

  return (
    <div className="space-y-6">
      <TaskQuickComposer
        defaultScheduledDate={today}
        placeholder="Add a task for today…"
      />

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Main Left Column: Today Checklist Card + Overdue */}
        <div className="space-y-5 lg:col-span-8">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <CardTitle className="text-[1.125rem]">Today</CardTitle>
                  <p className="mt-0.5 text-[0.8125rem] text-text-secondary">
                    {formatLocalDateDisplay(today, ctx.profile.locale)}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {data.overdue.length > 0 ? (
                    <Badge variant="danger">{data.overdue.length} overdue</Badge>
                  ) : null}

                  {/* Completion Ring matching Reference Image 2 Panel 4 */}
                  <div className="orbit-glass-pill flex items-center gap-2.5 rounded-full py-1 pr-3 pl-1.5">
                    <svg
                      viewBox="0 0 36 36"
                      className="h-8 w-8 -rotate-90"
                      role="img"
                      aria-label={`${doneToday} of ${totalToday} tasks completed`}
                    >
                      <defs>
                        <linearGradient id="plannerRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#38bdf8" />
                          <stop offset="100%" stopColor="#8b5cf6" />
                        </linearGradient>
                      </defs>
                      <circle
                        cx="18"
                        cy="18"
                        r="14"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="3.5"
                        className="text-border/50"
                      />
                      <circle
                        cx="18"
                        cy="18"
                        r="14"
                        fill="none"
                        stroke="url(#plannerRingGrad)"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        strokeDasharray={`${(completionPct / 100) * 87.96} 87.96`}
                      />
                    </svg>
                    <span className="text-xs font-semibold tabular-nums text-text-primary">
                      {doneToday}/{totalToday} tasks
                    </span>
                  </div>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-2.5">
              {data.today.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="h-5 w-5" />}
                  title="Clear schedule for today"
                  description="Add a task above, pull from your backlog in Tasks, or run a Daily Plan in Review."
                  className="py-8"
                />
              ) : (
                data.today.map((task) => (
                  <TaskListItem key={task.id} task={task} todayLocal={today} />
                ))
              )}
            </CardContent>
          </Card>

          {data.overdue.length > 0 ? (
            <Card className="border-danger/35">
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-[1rem] text-danger">
                    Overdue ({data.overdue.length})
                  </CardTitle>
                  <Link
                    href="/planner/tasks?view=overdue"
                    className="text-[0.8125rem] font-medium text-primary hover:underline"
                  >
                    View all overdue →
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.overdue.map((task) => (
                  <TaskListItem key={task.id} task={task} todayLocal={today} showMoveToToday />
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>

        {/* Right Rail: This Week Strip + Today's Events + Quick Focus Links */}
        <div className="space-y-5 lg:col-span-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-[0.9375rem]">This Week</CardTitle>
                <Link
                  href="/planner/upcoming"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Upcoming →
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-7 gap-1.5 text-center">
                {weekDays.map((day) => (
                  <Link
                    key={day.ymd}
                    href="/planner/calendar"
                    className={
                      day.isToday
                        ? 'orbit-nav-active flex flex-col items-center rounded-[12px] py-2 text-primary dark:text-white'
                        : 'orbit-glass-subtle flex flex-col items-center rounded-[12px] py-2 text-text-secondary hover:border-[var(--glass-border-hover)] hover:text-text-primary'
                    }
                  >
                    <span className="text-[0.6875rem] font-medium">{day.label}</span>
                    <span className="mt-1 text-xs font-bold tabular-nums">{day.dayNum}</span>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-[0.9375rem]">
                  <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
                  Today&apos;s Events
                </CardTitle>
                <Link
                  href="/planner/calendar"
                  className="text-xs font-medium text-primary hover:underline"
                >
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
                      className="orbit-glass-subtle rounded-[12px] p-3"
                    >
                      <p className="text-[0.875rem] font-medium text-text-primary">{ev.title}</p>
                      <p className="mt-0.5 text-[0.75rem] text-text-secondary">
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

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-[0.9375rem]">Focus &amp; Workflows</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-2">
              <Link
                href="/planner/focus"
                className="orbit-glass-subtle flex items-center justify-between rounded-[12px] px-3.5 py-2.5 text-sm font-medium text-text-primary hover:border-[var(--glass-border-hover)]"
              >
                <span className="flex items-center gap-2.5">
                  <Clock className="h-4 w-4 text-sky-500 dark:text-sky-300" aria-hidden="true" />
                  Focus Timer
                </span>
                <span className="text-xs text-text-tertiary">→</span>
              </Link>
              <Link
                href="/planner/board"
                className="orbit-glass-subtle flex items-center justify-between rounded-[12px] px-3.5 py-2.5 text-sm font-medium text-text-primary hover:border-[var(--glass-border-hover)]"
              >
                <span className="flex items-center gap-2.5">
                  <KanbanSquare className="h-4 w-4 text-indigo-500 dark:text-indigo-300" aria-hidden="true" />
                  Kanban Board
                </span>
                <span className="text-xs text-text-tertiary">→</span>
              </Link>
              <Link
                href="/planner/review"
                className="orbit-glass-subtle flex items-center justify-between rounded-[12px] px-3.5 py-2.5 text-sm font-medium text-text-primary hover:border-[var(--glass-border-hover)]"
              >
                <span className="flex items-center gap-2.5">
                  <Sparkles className="h-4 w-4 text-accent-ai" aria-hidden="true" />
                  Weekly Review
                </span>
                <span className="text-xs text-text-tertiary">→</span>
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
