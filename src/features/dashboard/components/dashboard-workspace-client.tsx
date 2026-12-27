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
  CheckSquare,
  FileText,
  Flame,
  Lightbulb,
  NotebookPen,
  PiggyBank,
  Plus,
  Receipt,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Target,
  TrendingUp,
  Wallet,
  Zap,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { MoneyText } from '@/components/shared/money-text';
import { QuickAddDialog } from '@/features/dashboard/components/quick-add-dialog';
import { CashflowGlassChart } from '@/features/dashboard/components/cashflow-glass-chart';
import type { DecimalString } from '@/lib/money';
import type { PeriodSummaryRow } from '@/features/finance/domain/calculations';
import type {
  MonthlyCashflowTrendItem,
  SavingsGoalStatusItem,
  UpcomingPaymentItem,
} from '@/features/finance/server/queries';
import {
  buildSixMonthCashflowSeries,
  computeDashboardFinanceKpis,
  mergeDashboardHeroGoals,
} from '@/features/dashboard/domain/finance-metrics';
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
  greeting: string;
  displayName: string;
  formattedDate: string;
  locale: string;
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
    monthlyTrend: MonthlyCashflowTrendItem[];
    savingsGoals: SavingsGoalStatusItem[];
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

const GOAL_GRADIENTS = {
  emerald: 'from-emerald-400 via-teal-400 to-cyan-400 shadow-[0_0_12px_rgb(52_211_153/0.5)]',
  blue: 'from-blue-500 via-sky-400 to-cyan-300 shadow-[0_0_12px_rgb(56_189_248/0.5)]',
  violet: 'from-violet-500 via-purple-400 to-fuchsia-400 shadow-[0_0_12px_rgb(168_85_247/0.5)]',
} as const;

const GOAL_ICON_STYLES = {
  emerald: 'bg-emerald-500/18 text-emerald-600 dark:text-emerald-300 border-emerald-400/30',
  blue: 'bg-sky-500/18 text-sky-600 dark:text-sky-300 border-sky-400/30',
  violet: 'bg-violet-500/18 text-violet-600 dark:text-violet-300 border-violet-400/30',
} as const;

function SavingsRateDonut({ pct }: { pct: number | null }) {
  const clamped = pct === null ? 0 : Math.min(100, Math.max(0, pct));
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const gradId = React.useId();

  return (
    <svg width="42" height="42" viewBox="0 0 42 42" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#a855f7" />
        </linearGradient>
      </defs>
      <circle
        cx="21"
        cy="21"
        r={radius}
        fill="none"
        stroke="currentColor"
        strokeWidth="4.5"
        className="text-border/50"
      />
      <circle
        cx="21"
        cy="21"
        r={radius}
        fill="none"
        stroke={`url(#${gradId})`}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={dashOffset}
        transform="rotate(-90 21 21)"
      />
    </svg>
  );
}

export function DashboardWorkspaceClient({
  greeting,
  displayName,
  formattedDate,
  locale,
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

  const availableCurrencies = React.useMemo(() => {
    const set = new Set<string>([
      ...Object.keys(finance.netWorthByCurrency),
      ...finance.monthlySummary.map((m) => m.currency),
    ]);
    return [...set];
  }, [finance.netWorthByCurrency, finance.monthlySummary]);

  const [selectedCurrency, setSelectedCurrency] = React.useState<string>(
    finance.netWorthByCurrency[defaultCurrency] !== undefined
      ? defaultCurrency
      : availableCurrencies[0] ?? defaultCurrency,
  );

  const kpis = React.useMemo(
    () =>
      computeDashboardFinanceKpis({
        todayYmd: today,
        preferredCurrency: selectedCurrency,
        netWorthByCurrency: finance.netWorthByCurrency,
        monthlySummary: finance.monthlySummary,
        trendRows: finance.monthlyTrend,
      }),
    [today, selectedCurrency, finance.netWorthByCurrency, finance.monthlySummary, finance.monthlyTrend],
  );

  const cashflowModel = React.useMemo(
    () => buildSixMonthCashflowSeries(today, finance.monthlyTrend, kpis.currency),
    [today, finance.monthlyTrend, kpis.currency],
  );

  const heroGoals = React.useMemo(
    () =>
      mergeDashboardHeroGoals({
        savingsGoals: finance.savingsGoals.map((g) => ({
          id: g.id,
          name: g.name,
          currency: g.currency,
          targetAmount: g.targetAmount,
          targetDate: g.targetDate,
          progressPct: g.progressPct,
        })),
        growthGoals: activeGoals.map(({ goal, progress }) => ({
          id: goal.id,
          title: goal.title,
          targetDate: goal.target_date,
          percent: progress.percent,
          category: goal.category,
        })),
        limit: 4,
      }),
    [finance.savingsGoals, activeGoals],
  );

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

  // Secondary customizable widgets below the signature Reference Image 4 bento hero
  const visibleSecondaryWidgets = [...layout]
    .sort((a, b) => a.order - b.order)
    .filter(
      (w) =>
        w.visible &&
        w.widget !== 'today_tasks' &&
        w.widget !== 'active_goals',
    );

  const showTodayHero = layout.find((w) => w.widget === 'today_tasks')?.visible ?? true;
  const showGoalsHero = layout.find((w) => w.widget === 'active_goals')?.visible ?? true;
  const showFinanceHero = layout.find((w) => w.widget === 'finance_preview')?.visible ?? true;

  const renderSecondaryWidget = (id: DashboardWidgetId) => {
    switch (id) {
      case 'habits_today':
        return (
          <Card key={id} className="orbit-glass-hover">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Sprout className="h-4 w-4 text-success" aria-hidden="true" />
                  Habits Today
                </CardTitle>
                <Link href="/growth/habits" className="text-xs font-medium text-primary hover:underline">
                  All habits →
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {habitsToday.length === 0 ? (
                <div className="rounded-[12px] border border-dashed border-border/70 px-4 py-6 text-center">
                  <p className="text-sm text-text-secondary">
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
                <ul className="divide-y divide-border/50">
                  {habitsToday.slice(0, 5).map(({ habit, todayLog, stats }) => {
                    const done =
                      todayLog?.status === 'done' && todayLog.count >= habit.target_count;
                    const skipped = todayLog?.status === 'skipped';
                    return (
                      <li key={habit.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div className="min-w-0">
                          <Link
                            href={`/growth/habits/${habit.id}`}
                            className="block truncate text-sm font-medium text-text-primary hover:text-primary"
                          >
                            {habit.name}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-text-secondary">
                            {stats.currentStreak > 0 ? (
                              <span className="inline-flex items-center gap-1 text-success">
                                <Flame className="h-3 w-3" aria-hidden="true" />
                                {stats.currentStreak}d streak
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
          <Card key={id} className="orbit-glass-hover">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
                  Upcoming Events (7d)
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
              {upcomingEvents.length === 0 ? (
                <p className="py-4 text-sm text-text-secondary">
                  No events scheduled in the next 7 days.
                </p>
              ) : (
                <ul className="divide-y divide-border/50">
                  {upcomingEvents.slice(0, 5).map((ev) => (
                    <li key={ev.occurrenceKey} className="flex items-center justify-between gap-2 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-text-primary">{ev.title}</p>
                        <p className="text-xs text-text-secondary">
                          {ev.startDate}
                          {ev.allDay
                            ? ' · All day'
                            : ` · ${new Intl.DateTimeFormat(locale || 'en-IN', {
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

      case 'recent_notes':
        return (
          <Card key={id} className="orbit-glass-hover">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
                  Recent Notes
                </CardTitle>
                <Link href="/vault/notes" className="text-xs font-medium text-primary hover:underline">
                  Open Vault →
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {recentNotes.length === 0 ? (
                <div className="rounded-[12px] border border-dashed border-border/70 px-4 py-6 text-center">
                  <p className="text-sm text-text-secondary">No notes in your Vault yet.</p>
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
                <ul className="divide-y divide-border/50">
                  {recentNotes.slice(0, 5).map((note) => (
                    <li key={note.id} className="flex items-center justify-between gap-2 py-2.5">
                      <Link
                        href={`/vault/notes/${note.id}`}
                        className="truncate text-sm font-medium text-text-primary hover:text-primary"
                      >
                        {note.title || 'Untitled note'}
                      </Link>
                      <span className="shrink-0 text-xs text-text-tertiary">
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
          <Card key={id} className="orbit-glass-hover">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Lightbulb className="h-4 w-4 text-warning" aria-hidden="true" />
                  Weekly Insights
                </CardTitle>
                <Link href="/ai" className="text-xs font-medium text-accent-ai hover:underline">
                  Ask ORBIT AI →
                </Link>
              </div>
              <CardDescription>Computed transparently from your recorded activity.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {latestAiInsight ? (
                <Link
                  href="/ai"
                  className="block rounded-[12px] border border-accent-ai/35 bg-accent-ai-soft/45 p-3 transition-colors hover:border-accent-ai/60"
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-accent-ai">
                    AI {latestAiInsight.period}ly review · {latestAiInsight.periodStart}
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-text-secondary">
                    {latestAiInsight.excerpt}
                  </p>
                </Link>
              ) : null}
              {weeklyInsights.length === 0 ? (
                <p className="text-sm text-text-secondary">
                  Complete tasks, log habits, or save notes to unlock data-backed summaries.
                </p>
              ) : (
                weeklyInsights.map((insight) => (
                  <Link
                    key={insight.id}
                    href={insight.href}
                    className={cn(
                      'block rounded-[12px] border p-3 transition-colors hover:border-border-strong',
                      insight.tone === 'positive'
                        ? 'border-success/35 bg-success-soft/30'
                        : insight.tone === 'attention'
                          ? 'border-warning/40 bg-warning-soft/30'
                          : 'border-border/60 bg-surface-sunken/35',
                    )}
                  >
                    <p className="text-sm font-semibold text-text-primary">{insight.headline}</p>
                    <p className="mt-0.5 text-xs text-text-secondary">{insight.detail}</p>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        );

      case 'finance_preview':
        if (finance.upcomingPayments.length === 0 && availableCurrencies.length <= 1) {
          return null;
        }
        return (
          <Card key={id} className="orbit-glass-hover">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-primary" aria-hidden="true" />
                  Upcoming Bills &amp; Multi-Currency Balances
                </CardTitle>
                <Link href="/finance" className="text-xs font-medium text-primary hover:underline">
                  Open Finance →
                </Link>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {availableCurrencies.length > 1 ? (
                <div className="flex flex-wrap gap-2">
                  {availableCurrencies.map((curr) => (
                    <div
                      key={curr}
                      className="rounded-[10px] border border-border/60 bg-surface-sunken/40 px-3 py-1.5 text-xs"
                    >
                      <span className="text-text-secondary">{curr}: </span>
                      <MoneyText
                        amount={finance.netWorthByCurrency[curr] ?? '0.0000'}
                        currency={curr}
                        locale={locale}
                        className="font-semibold text-text-primary"
                      />
                    </div>
                  ))}
                </div>
              ) : null}

              {finance.upcomingPayments.length > 0 ? (
                <ul className="divide-y divide-border/50 text-sm">
                  {finance.upcomingPayments.slice(0, 4).map((item) => (
                    <li
                      key={`${item.kind}-${item.id}`}
                      className="flex items-center justify-between gap-2 py-2"
                    >
                      <Link
                        href={item.href}
                        className="truncate font-medium text-text-primary hover:text-primary"
                      >
                        {item.title}
                      </Link>
                      <span className="shrink-0 text-xs text-text-secondary">
                        {item.dueDate}
                        {item.amount ? (
                          <>
                            {' · '}
                            <MoneyText
                              amount={item.amount}
                              currency={item.currency}
                              locale={locale}
                            />
                          </>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </CardContent>
          </Card>
        );

      case 'career_progress':
        return (
          <Card key={id} className="orbit-glass-hover">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Briefcase className="h-4 w-4 text-primary" aria-hidden="true" />
                  Career Development
                </CardTitle>
                <Link href="/career" className="text-xs font-medium text-primary hover:underline">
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
                <div className="rounded-[10px] border border-warning/40 bg-warning-soft/40 px-3 py-2 text-xs text-warning">
                  {career.expiringCertsCount} certification
                  {career.expiringCertsCount === 1 ? '' : 's'} need renewal attention.
                </div>
              ) : null}
              {career.activeProjects.length === 0 ? (
                <p className="text-sm text-text-secondary">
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
                        className="block rounded-[12px] border border-border/60 bg-surface-sunken/30 p-3 transition-colors hover:border-border-strong"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-text-primary">{p.name}</span>
                          <span className="tabular-nums text-text-secondary">{p.percent}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-sky-400"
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

      case 'recent_journal':
        return (
          <Card key={id} className="orbit-glass-hover">
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <NotebookPen className="h-4 w-4 text-primary" aria-hidden="true" />
                  Recent Journal Entries
                </CardTitle>
                <Link href="/journal" className="text-xs font-medium text-primary hover:underline">
                  Open Journal →
                </Link>
              </div>
              <CardDescription>
                Private reflections — content excerpts are never displayed on the dashboard.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {recentJournal.length === 0 ? (
                <p className="text-sm text-text-secondary">
                  No journal entries yet.{' '}
                  <Link href="/journal" className="font-medium text-primary hover:underline">
                    Write today&apos;s reflection
                  </Link>
                  .
                </p>
              ) : (
                <ul className="divide-y divide-border/50">
                  {recentJournal.map((entry) => (
                    <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0">
                      <Link
                        href={`/journal/${entry.id}`}
                        className="flex items-center justify-between gap-2 text-sm hover:text-primary"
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

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Greeting Header (Reference Image 4) */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary">
            <Calendar className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>
              {formattedDate} · {timezone}
            </span>
          </p>
          <h1 className="text-[1.75rem] font-bold tracking-tight text-text-primary sm:text-[2.125rem] sm:leading-[1.15]">
            {greeting}, {displayName}
          </h1>
          <p className="text-sm text-text-secondary">
            Stay focused. Make progress. Keep it simple.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {availableCurrencies.length > 1 ? (
            <div
              role="group"
              aria-label="Dashboard display currency"
              className="orbit-glass inline-flex rounded-full p-0.5 text-xs"
            >
              {availableCurrencies.map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => setSelectedCurrency(curr)}
                  className={cn(
                    'cursor-pointer rounded-full px-2.5 py-1 font-medium transition-colors',
                    selectedCurrency === curr
                      ? 'bg-primary text-primary-foreground'
                      : 'text-text-secondary hover:text-text-primary',
                  )}
                >
                  {curr}
                </button>
              ))}
            </div>
          ) : null}

          <Button
            type="button"
            variant={customizing ? 'primary' : 'secondary'}
            size="sm"
            aria-expanded={customizing}
            onClick={() => setCustomizing((c) => !c)}
            className={cn(
              'rounded-full',
              !customizing && 'orbit-glass orbit-glass-hover border-border/70 bg-transparent',
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{customizing ? 'Done customizing' : 'Customize'}</span>
          </Button>
        </div>
      </header>

      {/* Widget Configuration Drawer (DASH-05) */}
      {customizing ? (
        <Card className="border-primary/45">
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
            <ul className="divide-y divide-border/50">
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

      {/* Row 1 — 4 Tinted Glassmorphism KPI Stat Cards (Reference Image 4) */}
      {showFinanceHero ? (
        <section aria-label="Financial summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {/* KPI 1: Net Worth (Blue Glass Aura) */}
          <Link
            href="/finance/accounts"
            className="orbit-glass-kpi-blue orbit-glass-hover group relative overflow-hidden rounded-[18px] p-5 transition-transform duration-[var(--duration-base)] hover:-translate-y-0.5"
          >
            <div className="flex items-start gap-3.5">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-[0_0_16px_rgb(56_189_248/0.55)]"
              >
                <TrendingUp className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-text-secondary">Net Worth</p>
                <p className="mt-1 truncate text-[1.5rem] font-bold leading-tight tracking-tight text-text-primary">
                  <MoneyText amount={kpis.netWorth} currency={kpis.currency} locale={locale} />
                </p>
                <p className="mt-1.5 text-xs font-medium text-sky-600 dark:text-sky-300">
                  {finance.activeAccountsCount > 0
                    ? `${finance.activeAccountsCount} active account${finance.activeAccountsCount === 1 ? '' : 's'}`
                    : 'Add first account →'}
                </p>
              </div>
            </div>
            {/* Decorative subtle wave accent matching Reference Image 4 */}
            <svg
              aria-hidden="true"
              viewBox="0 0 120 36"
              fill="none"
              className="pointer-events-none absolute bottom-1 right-2 h-9 w-24 opacity-45"
            >
              <path
                d="M2 30 C 22 28, 30 16, 48 18 C 66 20, 74 10, 92 12 C 104 13, 112 6, 118 4"
                stroke="#38bdf8"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
          </Link>

          {/* KPI 2: Monthly Income (Emerald Glass Aura) */}
          <Link
            href="/finance/transactions"
            className="orbit-glass-kpi-emerald orbit-glass-hover group relative overflow-hidden rounded-[18px] p-5 transition-transform duration-[var(--duration-base)] hover:-translate-y-0.5"
          >
            <div className="flex items-start gap-3.5">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-600 text-white shadow-[0_0_16px_rgb(52_211_153/0.55)]"
              >
                <Wallet className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-text-secondary">
                  Income ({kpis.monthShortLabel})
                </p>
                <p className="mt-1 truncate text-[1.5rem] font-bold leading-tight tracking-tight text-text-primary">
                  <MoneyText amount={kpis.income} currency={kpis.currency} locale={locale} />
                </p>
                <p className="mt-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-300">
                  {kpis.incomeDeltaPct !== null
                    ? `${kpis.incomeDeltaPct >= 0 ? '↑ +' : '↓ '}${kpis.incomeDeltaPct}% vs last mo`
                    : 'Current month inflows'}
                </p>
              </div>
            </div>
          </Link>

          {/* KPI 3: Monthly Expenses (Rose Glass Aura) */}
          <Link
            href="/finance/transactions"
            className="orbit-glass-kpi-rose orbit-glass-hover group relative overflow-hidden rounded-[18px] p-5 transition-transform duration-[var(--duration-base)] hover:-translate-y-0.5"
          >
            <div className="flex items-start gap-3.5">
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-rose-400 to-pink-600 text-white shadow-[0_0_16px_rgb(244_114_182/0.55)]"
              >
                <Receipt className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-text-secondary">
                  Expenses ({kpis.monthShortLabel})
                </p>
                <p className="mt-1 truncate text-[1.5rem] font-bold leading-tight tracking-tight text-text-primary">
                  <MoneyText amount={kpis.expense} currency={kpis.currency} locale={locale} />
                </p>
                <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-300">
                  {kpis.expenseDeltaPct !== null
                    ? `${kpis.expenseDeltaPct >= 0 ? '↑ +' : '↓ '}${kpis.expenseDeltaPct}% vs last mo`
                    : 'Current month outflows'}
                </p>
              </div>
            </div>
          </Link>

          {/* KPI 4: Savings Rate (Violet Glass Aura + Live SVG Donut Ring) */}
          <Link
            href="/finance/analytics"
            className="orbit-glass-kpi-violet orbit-glass-hover group relative overflow-hidden rounded-[18px] p-5 transition-transform duration-[var(--duration-base)] hover:-translate-y-0.5"
          >
            <div className="flex items-start gap-3.5">
              <SavingsRateDonut pct={kpis.savingsRatePct} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-text-secondary">Savings Rate</p>
                <p className="mt-1 text-[1.5rem] font-bold leading-tight tracking-tight tabular-nums text-text-primary">
                  {kpis.savingsRatePct !== null ? `${kpis.savingsRatePct.toFixed(1)}%` : '—'}
                </p>
                <p className="mt-1.5 text-xs font-medium text-violet-600 dark:text-violet-300">
                  {kpis.savingsRateDeltaPp !== null
                    ? `${kpis.savingsRateDeltaPp >= 0 ? '↑ +' : '↓ '}${kpis.savingsRateDeltaPp} pp vs last mo`
                    : 'Record income to calculate'}
                </p>
              </div>
            </div>
          </Link>
        </section>
      ) : null}

      {/* Row 2 — Middle Bento: Cash Flow (7 cols) + Goals (5 cols) (Reference Image 4) */}
      <section aria-label="Cash flow and goals" className="grid gap-5 lg:grid-cols-12">
        {showFinanceHero ? (
          <div className={cn(showGoalsHero ? 'lg:col-span-7' : 'lg:col-span-12')}>
            <CashflowGlassChart model={cashflowModel} locale={locale} />
          </div>
        ) : null}

        {showGoalsHero ? (
          <div className={cn(showFinanceHero ? 'lg:col-span-5' : 'lg:col-span-12')}>
            <Card className="orbit-glass-hover flex h-full flex-col">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-[1.0625rem]">
                    <Target className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>Goals</span>
                  </CardTitle>
                  <Link
                    href="/growth/goals"
                    className="text-xs font-medium text-text-secondary transition-colors hover:text-primary"
                  >
                    View All →
                  </Link>
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between gap-3 pt-2">
                {heroGoals.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-[14px] border border-dashed border-border/70 bg-surface-sunken/30 px-4 py-8 text-center">
                    <p className="text-sm font-medium text-text-primary">No active goals yet</p>
                    <p className="mt-1 text-xs text-text-secondary">
                      Add a savings goal or personal milestone to track progress here.
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      className="mt-4"
                      onClick={() => openQuickAdd('goal')}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Create goal
                    </Button>
                  </div>
                ) : (
                  <ul className="space-y-4">
                    {heroGoals.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          className="group flex items-center gap-3 rounded-[12px] p-1.5 transition-colors hover:bg-surface-sunken/35"
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border',
                              GOAL_ICON_STYLES[item.tone],
                            )}
                          >
                            {item.kind === 'savings' ? (
                              <PiggyBank className="h-4 w-4" />
                            ) : (
                              <Target className="h-4 w-4" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-baseline justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold text-text-primary group-hover:text-primary">
                                  {item.title}
                                </p>
                                <p className="truncate text-[0.75rem] text-text-secondary">
                                  {item.subtitle}
                                </p>
                              </div>
                              <span className="shrink-0 text-sm font-bold tabular-nums text-text-primary">
                                {item.percent}%
                              </span>
                            </div>
                            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-sunken/70">
                              <div
                                className={cn(
                                  'h-full rounded-full bg-gradient-to-r transition-all duration-500',
                                  GOAL_GRADIENTS[item.tone],
                                )}
                                style={{ width: `${item.percent}%` }}
                              />
                            </div>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}
      </section>

      {/* Row 3 — Lower Bento: Today Tasks (5 cols) + Quick Actions (7 cols) (Reference Image 4) */}
      <section aria-label="Today tasks and quick actions" className="grid gap-5 lg:grid-cols-12">
        {showTodayHero ? (
          <div className="lg:col-span-5">
            <Card className="orbit-glass-hover flex h-full flex-col">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-[1.0625rem]">
                    <CheckSquare className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>Today</span>
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    {overdueTasks.length > 0 ? (
                      <Link href="/planner/tasks?view=overdue">
                        <Badge variant="danger">{overdueTasks.length} overdue</Badge>
                      </Link>
                    ) : null}
                    <Link
                      href="/planner"
                      className="text-xs font-medium text-text-secondary hover:text-primary"
                    >
                      {todayTasks.length} {todayTasks.length === 1 ? 'task' : 'tasks'}
                    </Link>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col justify-between pt-2">
                {todayTasks.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-[12px] border border-dashed border-border/70 bg-surface-sunken/30 px-4 py-6 text-center">
                    <p className="text-sm text-text-secondary">
                      No tasks scheduled for today yet.
                    </p>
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
                  <ul className="divide-y divide-border/45">
                    {todayTasks.slice(0, 5).map((task) => {
                      const busy = busyKey === `task-${task.id}`;
                      return (
                        <li
                          key={task.id}
                          className="flex items-center justify-between gap-2.5 py-2.5 first:pt-1 last:pb-1"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Complete task "${task.title}"`}
                              onClick={() => void handleCompleteTask(task.id)}
                              className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border border-border-strong bg-surface/60 transition-all hover:border-primary hover:bg-primary-soft/60 disabled:opacity-50"
                            >
                              {busy ? (
                                <Check className="h-3 w-3 text-primary" aria-hidden="true" />
                              ) : null}
                            </button>
                            <Link
                              href={`/planner/tasks/${task.id}`}
                              className="truncate text-sm font-medium text-text-primary transition-colors hover:text-primary"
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
                      );
                    })}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        ) : null}

        {/* Quick Actions 4-Tile Frosted Glass Grid (Reference Image 4) */}
        <div className={cn(showTodayHero ? 'lg:col-span-7' : 'lg:col-span-12')}>
          <Card className="orbit-glass-hover flex h-full flex-col justify-between">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-[1.0625rem]">
                <Zap className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Quick Actions</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-2">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Link
                  href="/finance/transactions"
                  className="orbit-glass orbit-glass-hover group flex min-h-[104px] flex-col items-center justify-center gap-2.5 rounded-[16px] p-4 text-center transition-transform duration-[var(--duration-fast)] hover:-translate-y-0.5"
                >
                  <Plus
                    className="h-6 w-6 text-text-primary transition-transform group-hover:scale-110"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-text-primary">Add Transaction</span>
                </Link>

                <button
                  type="button"
                  onClick={() => openQuickAdd('task')}
                  className="orbit-glass orbit-glass-hover group flex min-h-[104px] cursor-pointer flex-col items-center justify-center gap-2.5 rounded-[16px] p-4 text-center transition-transform duration-[var(--duration-fast)] hover:-translate-y-0.5"
                >
                  <Calendar
                    className="h-6 w-6 text-text-primary transition-transform group-hover:scale-110"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-text-primary">New Task</span>
                </button>

                <button
                  type="button"
                  onClick={() => openQuickAdd('note')}
                  className="orbit-glass orbit-glass-hover group flex min-h-[104px] cursor-pointer flex-col items-center justify-center gap-2.5 rounded-[16px] p-4 text-center transition-transform duration-[var(--duration-fast)] hover:-translate-y-0.5"
                >
                  <FileText
                    className="h-6 w-6 text-text-primary transition-transform group-hover:scale-110"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-text-primary">New Note</span>
                </button>

                <Link
                  href="/ai"
                  className="group flex min-h-[104px] flex-col items-center justify-center gap-2.5 rounded-[16px] border border-violet-300/45 bg-gradient-to-br from-indigo-500/85 via-violet-500/85 to-purple-600/85 p-4 text-center text-white shadow-[0_12px_28px_-6px_rgb(124_58_237/0.55),inset_0_1px_0_rgb(255_255_255/0.35)] backdrop-blur-md transition-all duration-[var(--duration-fast)] hover:-translate-y-0.5 hover:brightness-110"
                >
                  <Sparkles
                    className="h-6 w-6 text-white transition-transform group-hover:scale-110"
                    aria-hidden="true"
                  />
                  <span className="text-xs font-semibold text-white">Ask ORBIT AI</span>
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Row 4 — Additional Customizable Workspace Widgets (Preserving 100% of Dashboard Modules) */}
      {visibleSecondaryWidgets.length > 0 ? (
        <section aria-label="Workspace modules" className="grid gap-5 lg:grid-cols-2">
          {visibleSecondaryWidgets.map((item) => renderSecondaryWidget(item.widget))}
        </section>
      ) : null}

      <QuickAddDialog
        open={quickAddOpen}
        onOpenChange={setQuickAddOpen}
        defaultKind={quickAddKind}
      />
    </div>
  );
}
