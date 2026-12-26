'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Archive, ArrowLeft, Check, Flame, SkipForward, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { StatCard } from '@/components/shared/stat-card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { HabitRow } from '@/features/growth/server/queries';
import type { HabitStats } from '@/features/growth/domain/habits';
import {
  archiveHabitAction,
  clearHabitLogAction,
  deleteHabitAction,
  logHabitAction,
  updateHabitAction,
} from '@/features/growth/server/actions';
import { cn } from '@/lib/utils/cn';

const HEATMAP_COLORS = {
  done: 'bg-success border-success/80',
  skipped: 'bg-warning/45 border-warning/60',
  missed: 'bg-surface-sunken border-border',
  today_pending: 'bg-primary-soft border-primary/60',
  unscheduled: 'bg-transparent border-border/30',
} as const;

export function HabitDetailClient({
  habit,
  stats,
  todayLocal,
  linkedGoalTitle,
}: {
  habit: HabitRow;
  stats: HabitStats;
  todayLocal: string;
  linkedGoalTitle: string | null;
}) {
  const router = useRouter();
  const [name, setName] = React.useState(habit.name);
  const [description, setDescription] = React.useState(habit.description);
  const [reminderTime, setReminderTime] = React.useState(habit.reminder_time?.slice(0, 5) ?? '');
  const [saving, setSaving] = React.useState(false);
  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const todayCell = stats.heatmap.find((c) => c.date === todayLocal);
  const maxMiss = Math.max(1, ...stats.missedByWeekday.map((m) => m.missed));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateHabitAction({
      id: habit.id,
      name,
      description,
      color: (habit.color as 'chart-1') || 'chart-1',
      schedule: habit.schedule,
      targetPerWeek: habit.target_per_week,
      daysOfWeek: habit.days_of_week,
      targetCount: habit.target_count,
      reminderTime: reminderTime || null,
      goalId: habit.goal_id,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Habit updated.');
    router.refresh();
  };

  const handleArchiveToggle = async () => {
    const res = await archiveHabitAction({ id: habit.id, archived: !habit.archived_at });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(habit.archived_at ? 'Habit restored.' : 'Habit archived.');
    router.refresh();
  };

  const handleDelete = async () => {
    setDeleting(true);
    const res = await deleteHabitAction({ id: habit.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Habit deleted.');
    router.push('/growth/habits');
  };

  const handleDayToggle = async (date: string, currentState: string) => {
    if (date < habit.start_date || date > todayLocal) return;
    if (currentState === 'done') {
      const res = await clearHabitLogAction({ habitId: habit.id, logDate: date });
      if (res.ok) {
        toast.success(`Cleared ${date}.`);
        router.refresh();
      } else {
        toast.error(res.error.message);
      }
    } else {
      const res = await logHabitAction({
        habitId: habit.id,
        logDate: date,
        status: 'done',
        count: habit.target_count,
      });
      if (res.ok) {
        toast.success(`Marked ${date} complete.`);
        router.refresh();
      } else {
        toast.error(res.error.message);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/growth/habits"
            className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to habits
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[1.375rem] font-semibold tracking-tight text-text-primary">
              {habit.name}
            </h2>
            {habit.archived_at ? <Badge variant="warning">Archived</Badge> : null}
            {linkedGoalTitle && habit.goal_id ? (
              <Link href={`/growth/goals/${habit.goal_id}`}>
                <Badge variant="primary">Goal: {linkedGoalTitle}</Badge>
              </Link>
            ) : null}
          </div>
          <p className="text-[0.875rem] text-text-secondary">{stats.supportiveMessage}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!habit.archived_at ? (
            <>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleDayToggle(todayLocal, todayCell?.state ?? 'today_pending')}
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {todayCell?.state === 'done' ? 'Undo today' : 'Check in today'}
              </Button>
              {todayCell?.state !== 'skipped' ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={async () => {
                    const res = await logHabitAction({
                      habitId: habit.id,
                      logDate: todayLocal,
                      status: 'skipped',
                      count: 0,
                    });
                    if (res.ok) {
                      toast.success('Logged rest day.');
                      router.refresh();
                    }
                  }}
                >
                  <SkipForward className="h-4 w-4" aria-hidden="true" />
                  Rest day
                </Button>
              ) : null}
            </>
          ) : null}
          <Button type="button" variant="secondary" size="sm" onClick={() => void handleArchiveToggle()}>
            <Archive className="h-4 w-4" aria-hidden="true" />
            {habit.archived_at ? 'Restore' : 'Archive'}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Current Streak"
          value={`${stats.currentStreak} ${habit.schedule === 'weekly_target' ? 'weeks' : 'days'}`}
          helper="Skips are neutral rest days"
          icon={<Flame className="h-4 w-4" />}
        />
        <StatCard
          label="Best Streak"
          value={`${stats.bestStreak} ${habit.schedule === 'weekly_target' ? 'weeks' : 'days'}`}
          helper={`Started ${habit.start_date}`}
        />
        <StatCard
          label="30-Day Consistency"
          value={stats.consistencyPct !== null ? `${stats.consistencyPct}%` : '—'}
          helper={`${stats.completedInWindow} done · ${stats.skippedInWindow} rest days`}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>12-Week History</CardTitle>
          <CardDescription>
            Click any day from {habit.start_date} through today to toggle a check-in.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-12 gap-1.5 sm:grid-cols-14">
            {stats.heatmap.map((cell) => {
              const clickable = cell.date >= habit.start_date && cell.date <= todayLocal;
              return (
                <button
                  key={cell.date}
                  type="button"
                  disabled={!clickable}
                  title={`${cell.date} — ${cell.state.replace('_', ' ')}`}
                  aria-label={`${cell.date}: ${cell.state.replace('_', ' ')}`}
                  onClick={() => void handleDayToggle(cell.date, cell.state)}
                  className={cn(
                    'aspect-square w-full rounded-[6px] border transition-transform',
                    HEATMAP_COLORS[cell.state],
                    clickable ? 'cursor-pointer hover:scale-105' : 'cursor-default opacity-50',
                  )}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-[0.75rem] text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[3px] border border-success/80 bg-success" /> Done
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[3px] border border-warning/60 bg-warning/45" /> Rest / Skipped
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[3px] border border-primary/60 bg-primary-soft" /> Today pending
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-[3px] border border-border bg-surface-sunken" /> Missed
            </span>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Missed-Day Pattern (Last 30 Days)</CardTitle>
            <CardDescription>
              Neutral weekday breakdown to help you adjust schedules or reminders if certain days are busier.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {stats.missedByWeekday.map((row) => (
              <div key={row.weekday} className="flex items-center gap-3">
                <span className="w-9 text-[0.8125rem] font-medium text-text-secondary">
                  {row.label}
                </span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-surface-sunken">
                  <div
                    className="h-full rounded-full bg-primary/70"
                    style={{ width: `${Math.round((row.missed / maxMiss) * 100)}%` }}
                  />
                </div>
                <span className="w-8 text-right text-[0.8125rem] tabular-nums text-text-secondary">
                  {row.missed}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Habit Settings</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-habit-name">Name</Label>
                <Input
                  id="edit-habit-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-habit-reminder">Reminder time</Label>
                <Input
                  id="edit-habit-reminder"
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-habit-desc">Description</Label>
                <Textarea
                  id="edit-habit-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save changes'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete habit?"
        description="This permanently removes the habit and its full check-in history. Consider archiving if you want to keep your history."
        confirmLabel="Delete habit"
        destructive
        isLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
