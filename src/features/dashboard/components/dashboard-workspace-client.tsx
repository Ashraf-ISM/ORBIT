'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  FileText,
  Flame,
  Lightbulb,
  NotebookPen,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sprout,
  Target,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { MoneyText } from '@/components/shared/money-text';
import { QuickAddDialog } from '@/features/dashboard/components/quick-add-dialog';
import type { DecimalString } from '@/lib/money';
import type { PeriodSummaryRow } from '@/features/finance/domain/calculations';
import type { UpcomingPaymentItem } from '@/features/finance/server/queries';
import {
  DASHBOARD_WIDGET_CATALOG,
  defaultDashboardLayout,
  moveDashboardWidget,
  toggleDashboardWidget,
  type DashboardWidgetId,
  type DashboardWidgetLayoutItem,
  type WeeklyInsight,
} from '@/features/dashboard/domain/widgets';
import type { TaskWithMeta } from '@/features/planner/server/queries';
import type { ExpandedCalendarOccurrence } from '@/features/planner/domain/recurrence';
import type { GoalWithProgress, HabitWithStats } from '@/features/growth/server/queries';
import { setTaskStatusAction } from '@/features/planner/server/actions';
import { logHabitAction } from '@/features/growth/server/actions';
import { updateDashboardLayoutAction } from '@/features/settings/server/actions';
import { cn } from '@/lib/utils/cn';

export interface DashboardWorkspaceProps {
  today: string;
  timezone: string;
  defaultCurrency: string;
  initialLayout: DashboardWidgetLayoutItem[];
  todayTasks: TaskWithMeta[];
  overdueTasks: TaskWithMeta[];
  upcomingEvents: ExpandedCalendarOccurrence[];
  habitsToday: HabitWithStats[];
  activeGoals: GoalWithProgress[];
  recentNotes: Array<{
    id: string;
    title: string;
    is_pinned: boolean;
    is_favorite: boolean;
    tags: string[];
    updated_at: string;
  }>;
  weeklyInsights: WeeklyInsight[];
  finance: {
    activeAccountsCount: number;
    netWorthByCurrency: Record<string, DecimalString>;
    monthlySummary: PeriodSummaryRow[];
    upcomingPayments: UpcomingPaymentItem[];
    savingsGoalsCount: number;
  };
  career: {
    skillsCount: number;
    practiceMinutes30d: number;
    activeProjects: Array<{ id: string; name: string; percent: number }>;
    activeInterviewsCount: number;
    expiringCertsCount: number;
  };
  recentJournal: Array<{
    id: string;
    entry_date: string;
    title: string;
    mood: string | null;
    is_favorite: boolean;
    updated_at: string;
  }>;
  hideJournalPreviews: boolean;
  latestAiInsight?: {
    period: 'week' | 'month';
    periodStart: string;
    excerpt: string;
  } | null;
}

export function DashboardWorkspaceClient({
  today,
  timezone,
  defaultCurrency,
  initialLayout,
  todayTasks,
  overdueTasks,
  upcomingEvents,
  habitsToday,
  activeGoals,
  recentNotes,
  weeklyInsights,
  finance,
  career,
  recentJournal,
  hideJournalPreviews,
  latestAiInsight,
}: DashboardWorkspaceProps) {
  const router = useRouter();
  const [layout, setLayout] = React.useState(initialLayout);
  const [customizing, setCustomizing] = React.useState(false);
  const [savingLayout, setSavingLayout] = React.useState(false);
  const [quickAddOpen, setQuickAddOpen] = React.useState(false);
  const [quickAddKind, setQuickAddKind] = React.useState<'task' | 'note' | 'habit' | 'goal'>('task');
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const openQuickAdd = (kind: 'task' | 'note' | 'habit' | 'goal') => {
    setQuickAddKind(kind);
    setQuickAddOpen(true);
  };

  const persistLayout = async (nextLayout: DashboardWidgetLayoutItem[]) => {
    setLayout(nextLayout);
    setSavingLayout(true);
    const res = await updateDashboardLayoutAction({ widgets: nextLayout });
    setSavingLayout(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Dashboard layout saved.');
  };

  const handleCompleteTask = async (taskId: string) => {
    setBusyKey(`task-${taskId}`);
    const res = await setTaskStatusAction({ id: taskId, status: 'done' });
    setBusyKey(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(res.data.nextTaskId ? 'Task done — next recurrence created.' : 'Task completed.');
    router.refresh();
  };

  const handleCheckInHabit = async (habitId: string, targetCount: number) => {
    setBusyKey(`habit-${habitId}`);
    const res = await logHabitAction({
      habitId,
      logDate: today,
      status: 'done',
      count: targetCount,
    });
    setBusyKey(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Habit checked in.');
    router.refresh();
  };

  const visibleWidgets = [...layout]
    .sort((a, b) => a.order - b.order)
    .filter((w) => w.visible);

  const renderWidget = (id: DashboardWidgetId) => {
    switch (id) {
      case 'today_tasks':
        return (
          <Card key={id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
                  Today&apos;s Tasks
                </CardTitle>
                <div className="flex items-center gap-2">
                  {overdueTasks.length > 0 ? (
                    <Link href="/planner/tasks?view=overdue">
                      <Badge variant="danger">{overdueTasks.length} overdue</Badge>
                    </Link>
                  ) : null}
                  <Link href="/planner" className="text-[0.75rem] font-medium text-primary hover:underline">
                    Open Planner →
                  </Link>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {todayTasks.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-border px-4 py-6 text-center">
                  <p className="text-[0.875rem] text-text-secondary">No tasks due or scheduled for today.</p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="mt-3"
                    onClick={() => openQuickAdd('task')}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add task
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-border/70">
                  {todayTasks.slice(0, 6).map((task) => (
                    <li key={task.id} className="flex items-center justify-between gap-2.5 py-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <button
                          type="button"
                          disabled={busyKey === `task-${task.id}`}
                          aria-label={`Complete task "${task.title}"`}
                          onClick={() => void handleCompleteTask(task.id)}
                          className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-border-strong bg-surface hover:border-primary disabled:opacity-50"
                        />
                        <Link
                          href={`/planner/tasks/${task.id}`}
                          className="truncate text-[0.875rem] font-medium text-text-primary hover:text-primary"
                        >
                          {task.title}
                        </Link>
                      </div>
                      {task.priority !== 'none' ? (
                        <Badge
                          variant={
                            task.priority === 'urgent'
                              ? 'danger'
                              : task.priority === 'high'
                                ? 'warning'
                                : 'default'
                          }
                        >
                          {task.priority}
                        </Badge>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );

      case 'habits_today':
        return (
          <Card key={id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Sprout className="h-4 w-4 text-success" aria-hidden="true" />
                  Habits Today
                </CardTitle>
                <Link href="/growth/habits" className="text-[0.75rem] font-medium text-primary hover:underline">
                  All habits →
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {habitsToday.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-border px-4 py-6 text-center">
                  <p className="text-[0.875rem] text-text-secondary">
                    Start a daily or weekly habit with non-punitive streaks.
                  </p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="mt-3"
                    onClick={() => openQuickAdd('habit')}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add habit
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-border/70">
                  {habitsToday.slice(0, 6).map(({ habit, todayLog, stats }) => {
                    const done =
                      todayLog?.status === 'done' && todayLog.count >= habit.target_count;
                    const skipped = todayLog?.status === 'skipped';
                    return (
                      <li key={habit.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <Link
                            href={`/growth/habits/${habit.id}`}
                            className="block truncate text-[0.875rem] font-medium text-text-primary hover:text-primary"
                          >
                            {habit.name}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-2 text-[0.75rem] text-text-secondary">
                            {stats.currentStreak > 0 ? (
                              <span className="inline-flex items-center gap-1 text-success">
                                <Flame className="h-3 w-3" aria-hidden="true" />
                                {stats.currentStreak} streak
                              </span>
                            ) : null}
                            {stats.consistencyPct !== null ? (
                              <span>{stats.consistencyPct}% (30d)</span>
                            ) : null}
                          </div>
                        </div>

                        {done ? (
                          <Badge variant="success">Done</Badge>
                        ) : skipped ? (
                          <Badge variant="warning">Rest day</Badge>
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busyKey === `habit-${habit.id}`}
                            onClick={() => void handleCheckInHabit(habit.id, habit.target_count)}
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Check in
                          </Button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        );

      case 'upcoming_events':
        return (
          <Card key={id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
                  Upcoming Events (7d)
                </CardTitle>
                <Link
                  href="/planner/calendar"
                  className="text-[0.75rem] font-medium text-primary hover:underline"
                >
                  Calendar →
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {upcomingEvents.length === 0 ? (
                <p className="py-4 text-[0.875rem] text-text-secondary">
                  No events scheduled in the next 7 days.
                </p>
              ) : (
                <ul className="divide-y divide-border/70">
                  {upcomingEvents.map((ev) => (
                    <li key={ev.occurrenceKey} className="flex items-center justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-[0.875rem] font-medium text-text-primary">
                          {ev.title}
                        </p>
                        <p className="text-[0.75rem] text-text-secondary">
                          {ev.startDate}
                          {ev.allDay
                            ? ' · All day'
                            : ` · ${new Intl.DateTimeFormat('en-IN', {
                                hour: '2-digit',
                                minute: '2-digit',
                                timeZone: timezone,
                              }).format(new Date(ev.startAt!))}`}
                        </p>
                      </div>
                      <Badge variant="default">{ev.allDay ? 'All day' : 'Timed'}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );

      case 'active_goals':
        return (
          <Card key={id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-primary" aria-hidden="true" />
                  Active Goals
                </CardTitle>
                <Link href="/growth/goals" className="text-[0.75rem] font-medium text-primary hover:underline">
                  All goals →
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {activeGoals.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-border px-4 py-6 text-center">
                  <p className="text-[0.875rem] text-text-secondary">No active goals yet.</p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="mt-3"
                    onClick={() => openQuickAdd('goal')}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Create goal
                  </Button>
                </div>
              ) : (
                activeGoals.map(({ goal, progress }) => (
                  <Link key={goal.id} href={`/growth/goals/${goal.id}`} className="block space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[0.875rem]">
                      <span className="truncate font-medium text-text-primary hover:text-primary">
                        {goal.title}
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-text-primary">
                        {progress.percent}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        );

      case 'recent_notes':
        return (
          <Card key={id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                  Recently Updated Notes
                </CardTitle>
                <Link href="/vault/notes" className="text-[0.75rem] font-medium text-primary hover:underline">
                  Open Vault →
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {recentNotes.length === 0 ? (
                <div className="rounded-[10px] border border-dashed border-border px-4 py-6 text-center">
                  <p className="text-[0.875rem] text-text-secondary">No notes in your Vault yet.</p>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="mt-3"
                    onClick={() => openQuickAdd('note')}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    New note
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-border/70">
                  {recentNotes.map((note) => (
                    <li key={note.id} className="flex items-center justify-between gap-2 py-2">
                      <Link
                        href={`/vault/notes/${note.id}`}
                        className="truncate text-[0.875rem] font-medium text-text-primary hover:text-primary"
                      >
                        {note.title || 'Untitled note'}
                      </Link>
                      <span className="shrink-0 text-[0.75rem] text-text-tertiary">
                        {new Date(note.updated_at).toLocaleDateString()}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );

      case 'weekly_insights':
        return (
          <Card key={id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-warning" aria-hidden="true" />
                  Weekly Insights
                </CardTitle>
                <Link
                  href="/ai"
                  className="text-[0.8125rem] font-medium text-accent-ai hover:underline"
                >
                  Ask ORBIT AI →
                </Link>
              </div>
              <CardDescription>Computed transparently from your recorded workspace activity.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {latestAiInsight ? (
                <Link
                  href="/ai"
                  className="block rounded-[10px] border border-accent-ai/30 bg-accent-ai-soft/40 p-3 transition-colors hover:border-accent-ai/50"
                >
                  <p className="text-[0.75rem] font-semibold uppercase tracking-wide text-accent-ai">
                    AI {latestAiInsight.period}ly review · {latestAiInsight.periodStart}
                  </p>
                  <p className="mt-1 line-clamp-2 text-[0.8125rem] text-text-secondary">
                    {latestAiInsight.excerpt}
                  </p>
                </Link>
              ) : null}
              {weeklyInsights.length === 0 ? (
                <p className="text-[0.875rem] text-text-secondary">
                  Not enough activity yet to compute weekly insights. Complete a task, log a habit, or
                  save a note to unlock data-backed summaries.
                </p>
              ) : (
                weeklyInsights.map((insight) => (
                  <Link
                    key={insight.id}
                    href={insight.href}
                    className={cn(
                      'block rounded-[10px] border p-3 transition-colors hover:border-border-strong',
                      insight.tone === 'positive'
                        ? 'border-success/35 bg-success-soft/20'
                        : insight.tone === 'attention'
                          ? 'border-warning/40 bg-warning-soft/20'
                          : 'border-border bg-surface-sunken/50',
                    )}
                  >
                    <p className="text-[0.875rem] font-semibold text-text-primary">
                      {insight.headline}
                    </p>
                    <p className="mt-0.5 text-[0.8125rem] text-text-secondary">{insight.detail}</p>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        );

      case 'finance_preview': {
        const currencies = Object.keys(finance.netWorthByCurrency);
        return (
          <Card key={id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
                  Financial Overview
                </CardTitle>
                <Link href="/finance" className="text-[0.75rem] font-medium text-primary hover:underline">
                  Open Finance →
                </Link>
              </div>
              <CardDescription>
                {finance.activeAccountsCount > 0
                  ? `${finance.activeAccountsCount} active account${finance.activeAccountsCount === 1 ? '' : 's'} · ${finance.savingsGoalsCount} active savings goal${finance.savingsGoalsCount === 1 ? '' : 's'}`
                  : 'Fixed-precision decimal accounting across bank, cash, wallet, and credit cards.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {finance.activeAccountsCount === 0 ? (
                <div className="rounded-[10px] border border-dashed border-border px-4 py-5 text-center">
                  <p className="text-[0.875rem] text-text-secondary">
                    Create your first account ({defaultCurrency}) to track balances and monthly cash flow.
                  </p>
                  <Link
                    href="/finance/accounts"
                    className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'mt-3' })}
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add account
                  </Link>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    {currencies.slice(0, 2).map((curr) => {
                      const nw = finance.netWorthByCurrency[curr] ?? '0.0000';
                      const period = finance.monthlySummary.find((m) => m.currency === curr);
                      return (
                        <div
                          key={curr}
                          className="rounded-[10px] border border-border bg-surface-sunken/40 p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-[0.875rem]">
                            <span className="text-text-secondary">Net worth ({curr})</span>
                            <MoneyText amount={nw} currency={curr} className="font-semibold" />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[0.75rem] text-text-secondary">
                            <span>
                              In: <MoneyText amount={period?.income ?? '0.0000'} currency={curr} tone="income" />
                            </span>
                            <span>
                              Out: <MoneyText amount={period?.expense ?? '0.0000'} currency={curr} />
                            </span>
                            <span>
                              Net: <MoneyText amount={period?.netCashflow ?? '0.0000'} currency={curr} showPlusSign />
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {finance.upcomingPayments.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-[0.75rem] font-medium text-text-tertiary">
                        Upcoming bills &amp; EMIs (7d)
                      </p>
                      <ul className="divide-y divide-border/70 text-[0.8125rem]">
                        {finance.upcomingPayments.slice(0, 3).map((item) => (
                          <li key={`${item.kind}-${item.id}`} className="flex items-center justify-between py-1.5">
                            <Link href={item.href} className="truncate font-medium text-text-primary hover:text-primary">
                              {item.title}
                            </Link>
                            <span className="shrink-0 text-text-secondary">
                              {item.dueDate}
                              {item.amount ? (
                                <>
                                  {' '}· <MoneyText amount={item.amount} currency={item.currency} />
                                </>
                              ) : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link
                      href="/finance/transactions"
                      className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                    >
                      Transactions
                    </Link>
                    <Link
                      href="/finance/budgets"
                      className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                    >
                      Budgets
                    </Link>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        );
      }

      case 'career_progress': {
        return (
          <Card key={id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-primary" aria-hidden="true" />
                  Career Development
                </CardTitle>
                <Link
                  href="/career"
                  className="text-[0.8125rem] font-medium text-primary hover:underline"
                >
                  Open Career →
                </Link>
              </div>
              <CardDescription>
                {career.skillsCount} skills ({career.practiceMinutes30d}m in 30d) ·{' '}
                {career.activeInterviewsCount} active interviews
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {career.expiringCertsCount > 0 ? (
                <div className="rounded-[10px] border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-warning">
                  {career.expiringCertsCount} certification
                  {career.expiringCertsCount === 1 ? '' : 's'} need renewal attention.
                </div>
              ) : null}
              {career.activeProjects.length === 0 ? (
                <p className="text-[0.875rem] text-text-secondary">
                  Track skills, portfolio projects, certifications, and interviews in{' '}
                  <Link href="/career" className="font-medium text-primary hover:underline">
                    Career &amp; Skills
                  </Link>
                  .
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {career.activeProjects.map((p) => (
                    <li key={p.id}>
                      <Link
                        href={`/career/projects/${p.id}`}
                        className="block rounded-[10px] border border-border p-2.5 transition-colors hover:bg-surface-sunken/60"
                      >
                        <div className="flex items-center justify-between text-[0.8125rem]">
                          <span className="font-medium text-text-primary">{p.name}</span>
                          <span className="tabular-nums text-text-secondary">{p.percent}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${p.percent}%` }}
                          />
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );
      }

      case 'recent_journal': {
        return (
          <Card key={id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <NotebookPen className="h-4 w-4 text-primary" aria-hidden="true" />
                  Recent Journal Entries
                </CardTitle>
                <Link
                  href="/journal"
                  className="text-[0.8125rem] font-medium text-primary hover:underline"
                >
                  Open Journal →
                </Link>
              </div>
              <CardDescription>
                Private reflections — content excerpts are never shown on the dashboard.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {recentJournal.length === 0 ? (
                <p className="text-[0.875rem] text-text-secondary">
                  No journal entries yet.{' '}
                  <Link href="/journal" className="font-medium text-primary hover:underline">
                    Write today&apos;s reflection
                  </Link>
                  .
                </p>
              ) : (
                <ul className="divide-y divide-border/70">
                  {recentJournal.map((entry) => (
                    <li key={entry.id} className="py-2 first:pt-0 last:pb-0">
                      <Link
                        href={`/journal/${entry.id}`}
                        className="flex items-center justify-between gap-2 text-[0.875rem] hover:text-primary"
                      >
                        <span className="truncate font-medium text-text-primary">
                          {hideJournalPreviews
                            ? `Private entry (${entry.entry_date})`
                            : entry.title.trim() || `Entry for ${entry.entry_date}`}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-text-tertiary">
                          {entry.entry_date}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        );
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Actions & Layout Customizer Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" onClick={() => openQuickAdd('task')}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Task
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => openQuickAdd('note')}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Note
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => openQuickAdd('habit')}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Habit
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => openQuickAdd('goal')}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Goal
          </Button>
          <Link
            href="/finance/transactions"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
            Transaction
          </Link>
        </div>

        <Button
          type="button"
          variant={customizing ? 'primary' : 'secondary'}
          size="sm"
          aria-expanded={customizing}
          onClick={() => setCustomizing((c) => !c)}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{customizing ? 'Done customizing' : 'Customize widgets'}</span>
        </Button>
      </div>

      {/* Widget Configuration Drawer (DASH-05) */}
      {customizing ? (
        <Card className="border-primary/40">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Configure Dashboard Widgets</CardTitle>
                <CardDescription>
                  Reorder or hide widgets. Preferences persist to your workspace settings.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={savingLayout}
                onClick={() => void persistLayout(defaultDashboardLayout())}
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset layout
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border/70">
              {[...layout]
                .sort((a, b) => a.order - b.order)
                .map((item, idx, arr) => {
                  const meta = DASHBOARD_WIDGET_CATALOG.find((m) => m.id === item.widget);
                  if (!meta) return null;
                  return (
                    <li
                      key={item.widget}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <Switch
                          id={`widget-toggle-${item.widget}`}
                          label={meta.title}
                          description={meta.description}
                          checked={item.visible}
                          disabled={savingLayout}
                          onCheckedChange={() =>
                            void persistLayout(toggleDashboardWidget(layout, item.widget))
                          }
                        />
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={savingLayout || idx === 0}
                          aria-label={`Move ${meta.title} up`}
                          onClick={() =>
                            void persistLayout(moveDashboardWidget(layout, item.widget, 'up'))
                          }
                          className="h-8 w-8 min-h-8 min-w-8"
                        >
                          <ArrowUp className="h-4 w-4" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={savingLayout || idx === arr.length - 1}
                          aria-label={`Move ${meta.title} down`}
                          onClick={() =>
                            void persistLayout(moveDashboardWidget(layout, item.widget, 'down'))
                          }
                          className="h-8 w-8 min-h-8 min-w-8"
                        >
                          <ArrowDown className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {/* Configurable Widget Grid */}
      {visibleWidgets.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-[0.875rem] text-text-secondary">
              All dashboard widgets are hidden. Open &ldquo;Customize widgets&rdquo; to enable the
              sections you want.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {visibleWidgets.map((item) => renderWidget(item.widget))}
        </div>
      )}

      <QuickAddDialog
        open={quickAddOpen}
        onOpenChange={setQuickAddOpen}
        defaultKind={quickAddKind}
      />
    </div>
  );
}
