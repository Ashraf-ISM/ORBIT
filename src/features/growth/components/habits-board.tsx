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

  const handleLog = async (habitId: string, status: 'done' | 'skipped', count: number) => {
    setBusyId(habitId);
    const res = await logHabitAction({ habitId, logDate: todayLocal, status, count });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(status === 'done' ? 'Check-in recorded.' : 'Rest day logged — streak preserved.');
    router.refresh();
  };

  const handleUndo = async (habitId: string) => {
    setBusyId(habitId);
    const res = await clearHabitLogAction({ habitId, logDate: todayLocal });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Check-in undone.');
    router.refresh();
  };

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
        <div className="flex items-center gap-2">
          <Link
            href="/growth/habits"
            className={cn(
              'rounded-[8px] px-3 py-1.5 text-[0.8125rem] font-medium transition-colors',
              !showArchived
                ? 'bg-primary-soft text-primary'
                : 'text-text-secondary hover:bg-surface-sunken',
            )}
          >
            Active
          </Link>
          <Link
            href="/growth/habits?archived=1"
            className={cn(
              'rounded-[8px] px-3 py-1.5 text-[0.8125rem] font-medium transition-colors',
              showArchived
                ? 'bg-primary-soft text-primary'
                : 'text-text-secondary hover:bg-surface-sunken',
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
              <Card key={habit.id} className={cn(isDone && 'border-success/50 bg-success-soft/20')}>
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
      )}
    </div>
  );
}
