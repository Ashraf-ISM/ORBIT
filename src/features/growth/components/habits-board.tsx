'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Archive,
  Check,
  Flame,
  Plus,
  RotateCcw,
  SkipForward,
  Sprout,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/shared/empty-state';
import type { HabitWithStats } from '@/features/growth/server/queries';
import {
  archiveHabitAction,
  clearHabitLogAction,
  createHabitAction,
  logHabitAction,
} from '@/features/growth/server/actions';
import { cn } from '@/lib/utils/cn';

const WEEKDAYS = [
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
  { id: 7, label: 'Sun' },
] as const;

export function HabitsBoard({
  items,
  todayLocal,
  activeGoals,
  showArchived,
}: {
  items: HabitWithStats[];
  todayLocal: string;
  activeGoals: Array<{ id: string; title: string }>;
  showArchived: boolean;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);

  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [schedule, setSchedule] = React.useState<'daily' | 'weekly_target' | 'specific_days'>('daily');
  const [targetPerWeek, setTargetPerWeek] = React.useState(3);
  const [daysOfWeek, setDaysOfWeek] = React.useState<number[]>([1, 3, 5]);
  const [targetCount, setTargetCount] = React.useState(1);
  const [reminderTime, setReminderTime] = React.useState('');
  const [goalId, setGoalId] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  const toggleDay = (day: number) => {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    const res = await createHabitAction({
      name,
      description,
      schedule,
      targetPerWeek: schedule === 'weekly_target' ? targetPerWeek : null,
      daysOfWeek: schedule === 'specific_days' ? daysOfWeek : null,
      targetCount,
      startDate: todayLocal,
      reminderTime: reminderTime || null,
      goalId: goalId || null,
    });
    setCreating(false);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }

    toast.success('Habit created.');
    setName('');
    setDescription('');
    setReminderTime('');
    setGoalId('');
    setCreateOpen(false);
    router.refresh();
  };

  const handleLog = async (
    habitId: string,
    status: 'done' | 'skipped',
    count: number,
    logDate: string = todayLocal,
  ) => {
    setBusyId(habitId);
    const res = await logHabitAction({ habitId, logDate, status, count });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(status === 'done' ? 'Check-in recorded.' : 'Rest day logged — streak preserved.');
    router.refresh();
  };

  const handleUndo = async (habitId: string, logDate: string = todayLocal) => {
    setBusyId(habitId);
    const res = await clearHabitLogAction({ habitId, logDate });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Check-in undone.');
    router.refresh();
  };

  // Compute live 30-day average consistency and best active streak across visible active habits
  const consistencySamples = items
    .map((i) => i.stats.consistencyPct)
    .filter((v): v is number => v !== null);
  const avgConsistencyPct =
    consistencySamples.length > 0
      ? Math.round(
          consistencySamples.reduce((sum, val) => sum + val, 0) / consistencySamples.length,
        )
      : 0;
  const bestStreakHabit = items.reduce<{ name: string; streak: number; unit: string } | null>(
    (best, item) => {
      if (item.stats.currentStreak <= 0) return best;
      if (!best || item.stats.currentStreak > best.streak) {
        return {
          name: item.habit.name,
          streak: item.stats.currentStreak,
          unit: item.habit.schedule === 'weekly_target' ? 'weeks' : 'days',
        };
      }
      return best;
    },
    null,
  );

  const handleRestore = async (habitId: string) => {
    setBusyId(habitId);
    const res = await archiveHabitAction({ id: habitId, archived: false });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Habit restored.');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="orbit-glass-pill inline-flex items-center gap-1 rounded-[12px] p-1">
          <Link
            href="/growth/habits"
            className={cn(
              'rounded-[9px] px-3 py-1.5 text-[0.8125rem] font-medium transition-all',
              !showArchived
                ? 'orbit-nav-active text-primary dark:text-white'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            Active
          </Link>
          <Link
            href="/growth/habits?archived=1"
            className={cn(
              'rounded-[9px] px-3 py-1.5 text-[0.8125rem] font-medium transition-all',
              showArchived
                ? 'orbit-nav-active text-primary dark:text-white'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            Archived
          </Link>
        </div>

        <Button type="button" onClick={() => setCreateOpen((v) => !v)}>
          {createOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          <span>{createOpen ? 'Cancel' : 'New habit'}</span>
        </Button>
      </div>

      {createOpen ? (
        <Card>
          <CardHeader>
            <CardTitle>Create a habit</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="habit-name">Habit name</Label>
                <Input
                  id="habit-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Read 20 pages, 30-min walk, Practice SQL"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="habit-schedule">Schedule</Label>
                <Select
                  id="habit-schedule"
                  value={schedule}
                  onChange={(e) => setSchedule(e.target.value as typeof schedule)}
                >
                  <option value="daily">Every day</option>
                  <option value="weekly_target">N days per week</option>
                  <option value="specific_days">Specific weekdays</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="habit-count">Daily target count</Label>
                <Input
                  id="habit-count"
                  type="number"
                  min={1}
                  max={100}
                  value={targetCount}
                  onChange={(e) => setTargetCount(Number(e.target.value) || 1)}
                />
              </div>

              {schedule === 'weekly_target' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="habit-weekly">Days per week (1–7)</Label>
                  <Input
                    id="habit-weekly"
                    type="number"
                    min={1}
                    max={7}
                    value={targetPerWeek}
                    onChange={(e) => setTargetPerWeek(Number(e.target.value) || 1)}
                  />
                </div>
              ) : null}

              {schedule === 'specific_days' ? (
                <div className="space-y-1.5 md:col-span-2">
                  <Label>Select weekdays</Label>
                  <div className="flex flex-wrap gap-2">
                    {WEEKDAYS.map((day) => {
                      const active = daysOfWeek.includes(day.id);
                      return (
                        <button
                          key={day.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleDay(day.id)}
                          className={cn(
                            'min-h-9 min-w-12 cursor-pointer rounded-[8px] border px-2.5 text-[0.8125rem] font-medium transition-colors',
                            active
                              ? 'border-primary bg-primary text-primary-foreground'
                              : 'border-border bg-surface text-text-secondary hover:text-text-primary',
                          )}
                        >
                          {day.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="habit-reminder">Reminder time (optional)</Label>
                <Input
                  id="habit-reminder"
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="habit-goal">Link to goal (optional)</Label>
                <Select
                  id="habit-goal"
                  value={goalId}
                  onChange={(e) => setGoalId(e.target.value)}
                >
                  <option value="">No linked goal</option>
                  {activeGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="habit-desc">Description / cue (optional)</Label>
                <Textarea
                  id="habit-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Where and when will you do this habit?"
                />
              </div>

              <div className="flex justify-end gap-2 md:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? 'Creating…' : 'Create habit'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          icon={<Sprout className="h-5 w-5" />}
          title={showArchived ? 'No archived habits' : 'Build steady daily rhythms'}
          description={
            showArchived
              ? 'Archived habits appear here when you pause or retire a routine.'
              : 'Create your first habit with flexible daily, weekly, or weekday schedules — with supportive tracking and neutral rest days.'
          }
          action={
            !showArchived ? (
              <Button type="button" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create your first habit
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-6">
          {/* Reference Image 3 Panel 5 Bento: 7-Day Interactive Habit Matrix + Monthly Progress Donut */}
          {!showArchived ? (
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-8">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle>Habit Tracker (This Week)</CardTitle>
                    <span className="text-xs text-text-secondary">
                      Tap any day to check in or undo
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <table className="w-full min-w-[460px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[var(--glass-border)] text-[0.75rem] text-text-tertiary">
                        <th className="py-2 pr-3 font-medium">Habit</th>
                        {WEEKDAYS.map((day) => (
                          <th key={day.id} className="w-11 px-1 py-2 text-center font-medium">
                            {day.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--glass-border)]/60">
                      {items.map(({ habit, weekMatrix }) => {
                        const busy = busyId === habit.id;
                        return (
                          <tr key={`matrix-${habit.id}`}>
                            <td className="py-2.5 pr-3">
                              <Link
                                href={`/growth/habits/${habit.id}`}
                                className="block max-w-[200px] truncate text-[0.875rem] font-medium text-text-primary hover:text-primary"
                              >
                                {habit.name}
                              </Link>
                            </td>
                            {weekMatrix.map((cell) => (
                              <td key={cell.ymd} className="px-1 py-2 text-center">
                                <button
                                  type="button"
                                  disabled={busy || cell.isFuture}
                                  aria-label={`${habit.name} — ${cell.shortDay} ${cell.ymd}: ${cell.status}`}
                                  aria-pressed={cell.status === 'done'}
                                  onClick={() => {
                                    if (cell.status === 'done' || cell.status === 'skipped') {
                                      void handleUndo(habit.id, cell.ymd);
                                    } else {
                                      void handleLog(habit.id, 'done', habit.target_count, cell.ymd);
                                    }
                                  }}
                                  className={cn(
                                    'mx-auto flex h-8 w-8 items-center justify-center rounded-[9px] border transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-35',
                                    cell.status === 'done'
                                      ? 'border-emerald-400/50 bg-emerald-500/25 text-emerald-600 shadow-[0_0_12px_rgb(16_185_129/0.3)] dark:text-emerald-300'
                                      : cell.status === 'skipped'
                                        ? 'border-sky-400/40 bg-sky-500/15 text-sky-600 dark:text-sky-300'
                                        : cell.isToday
                                          ? 'border-primary/60 bg-[var(--glass-bg-subtle)] text-text-tertiary hover:border-primary'
                                          : 'border-[var(--glass-border)] bg-[var(--glass-bg-subtle)] text-transparent hover:border-[var(--glass-border-hover)]',
                                  )}
                                >
                                  {cell.status === 'done' ? (
                                    <Check className="h-4 w-4" aria-hidden="true" />
                                  ) : cell.status === 'skipped' ? (
                                    <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                                  )}
                                </button>
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </CardContent>
              </Card>

              {/* Right Column: Monthly Progress Donut + Active Streak */}
              <div className="space-y-4 lg:col-span-4">
                <Card className="orbit-glass-kpi-blue">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-[1rem]">Monthly Progress</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col items-center py-4 text-center">
                    <div className="relative h-36 w-36">
                      <svg
                        viewBox="0 0 120 120"
                        className="h-full w-full -rotate-90"
                        role="img"
                        aria-label={`30-day average habit consistency ${avgConsistencyPct} percent`}
                      >
                        <defs>
                          <linearGradient id="growthRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#38bdf8" />
                            <stop offset="55%" stopColor="#6366f1" />
                            <stop offset="100%" stopColor="#a855f7" />
                          </linearGradient>
                        </defs>
                        <circle
                          cx="60"
                          cy="60"
                          r="48"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="10"
                          className="text-border/45"
                        />
                        <circle
                          cx="60"
                          cy="60"
                          r="48"
                          fill="none"
                          stroke="url(#growthRingGrad)"
                          strokeWidth="10"
                          strokeLinecap="round"
                          strokeDasharray={`${(avgConsistencyPct / 100) * 301.6} 301.6`}
                        />
                      </svg>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-2xl font-bold tabular-nums text-text-primary">
                          {avgConsistencyPct}%
                        </span>
                        <span className="text-[0.6875rem] text-text-secondary">
                          30-day rhythm
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                <div className="orbit-glass-kpi-violet flex items-center justify-between gap-3 rounded-[18px] p-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] border border-amber-400/35 bg-amber-500/15 text-amber-500 dark:text-amber-300"
                      aria-hidden="true"
                    >
                      <Flame className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-text-secondary">Active Streak</p>
                      <p className="truncate text-sm font-bold text-text-primary">
                        {bestStreakHabit
                          ? `${bestStreakHabit.streak} ${bestStreakHabit.unit} · ${bestStreakHabit.name}`
                          : 'Start gently today'}
                      </p>
                    </div>
                  </div>
                  <Link
                    href="/growth/analytics"
                    className="shrink-0 text-xs font-medium text-primary hover:underline"
                  >
                    Trends →
                  </Link>
                </div>
              </div>
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            {items.map(({ habit, todayLog, scheduledToday, stats }) => {
              const isDone = todayLog?.status === 'done' && todayLog.count >= habit.target_count;
              const isSkipped = todayLog?.status === 'skipped';
              const isPartial = todayLog?.status === 'done' && todayLog.count < habit.target_count;
              const currentCount = todayLog?.status === 'done' ? todayLog.count : 0;
              const busy = busyId === habit.id;

              const scheduleLabel =
                habit.schedule === 'daily'
                  ? 'Daily'
                  : habit.schedule === 'weekly_target'
                    ? `${habit.target_per_week ?? 1}× / week`
                    : (habit.days_of_week ?? [])
                        .map((d) => WEEKDAYS.find((w) => w.id === d)?.label ?? '')
                        .join(', ');

              return (
                <Card
                  key={habit.id}
                  className={cn(
                    'orbit-glass-hover',
                    isDone && 'orbit-glass-kpi-emerald border-emerald-400/40',
                  )}
                >
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <Link
                          href={`/growth/habits/${habit.id}`}
                          className="text-[1rem] font-semibold text-text-primary hover:text-primary"
                        >
                          {habit.name}
                        </Link>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <Badge variant="default">{scheduleLabel}</Badge>
                          {habit.target_count > 1 ? (
                            <Badge variant="default">
                              {currentCount}/{habit.target_count} today
                            </Badge>
                          ) : null}
                          {stats.currentStreak > 0 ? (
                            <Badge variant="success">
                              <Flame className="mr-1 h-3 w-3" aria-hidden="true" />
                              {stats.currentStreak}{' '}
                              {habit.schedule === 'weekly_target' ? 'wk' : 'd'} streak
                            </Badge>
                          ) : null}
                          {stats.consistencyPct !== null ? (
                            <Badge variant="primary">{stats.consistencyPct}% (30d)</Badge>
                          ) : null}
                        </div>
                      </div>

                      {habit.archived_at ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleRestore(habit.id)}
                        >
                          <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                          Restore
                        </Button>
                      ) : null}
                    </div>

                    <p className="text-[0.8125rem] text-text-secondary">{stats.supportiveMessage}</p>

                    {!habit.archived_at ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {isDone ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={busy}
                              onClick={() => void handleUndo(habit.id)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              Done today (Undo)
                            </Button>
                          ) : isSkipped ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              disabled={busy}
                              onClick={() => void handleUndo(habit.id)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              Rest day (Undo)
                            </Button>
                          ) : (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                disabled={busy}
                                onClick={() =>
                                  void handleLog(
                                    habit.id,
                                    'done',
                                    habit.target_count > 1
                                      ? Math.min(habit.target_count, currentCount + 1)
                                      : 1,
                                  )
                                }
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                {habit.target_count > 1
                                  ? isPartial
                                    ? `Log +1 (${currentCount + 1}/${habit.target_count})`
                                    : `Log 1/${habit.target_count}`
                                  : 'Check in'}
                              </Button>
                              {scheduledToday ? (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={busy}
                                  onClick={() => void handleLog(habit.id, 'skipped', 0)}
                                >
                                  <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                                  Skip / Rest
                                </Button>
                              ) : null}
                            </>
                          )}
                        </div>

                        <Link
                          href={`/growth/habits/${habit.id}`}
                          className="text-[0.8125rem] font-medium text-primary hover:underline"
                        >
                          History &amp; details →
                        </Link>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
