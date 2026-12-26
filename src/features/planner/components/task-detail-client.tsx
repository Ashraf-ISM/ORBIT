'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Bell, Check, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { ReminderRow, SubtaskRow, TaskRow } from '@/features/planner/server/queries';
import type { RecurrenceRule } from '@/features/planner/domain/recurrence';
import {
  createReminderAction,
  createSubtaskAction,
  deleteReminderAction,
  deleteSubtaskAction,
  deleteTaskAction,
  toggleSubtaskAction,
  updateTaskAction,
} from '@/features/planner/server/actions';
import { cn } from '@/lib/utils/cn';

export function TaskDetailClient({
  task,
  subtasks,
  reminders,
  activeGoals,
}: {
  task: TaskRow;
  subtasks: SubtaskRow[];
  reminders: ReminderRow[];
  activeGoals: Array<{ id: string; title: string }>;
}) {
  const router = useRouter();
  const initialRec = (task.recurrence as unknown as RecurrenceRule | null) ?? null;

  const [title, setTitle] = React.useState(task.title);
  const [description, setDescription] = React.useState(task.description);
  const [status, setStatus] = React.useState(task.status);
  const [priority, setPriority] = React.useState(task.priority);
  const [dueDate, setDueDate] = React.useState(task.due_date ?? '');
  const [scheduledDate, setScheduledDate] = React.useState(task.scheduled_date ?? '');
  const [goalId, setGoalId] = React.useState(task.goal_id ?? '');
  const [tagsRaw, setTagsRaw] = React.useState(task.tags.join(', '));
  const [recFreq, setRecFreq] = React.useState<'' | 'daily' | 'weekly' | 'monthly' | 'yearly'>(
    initialRec?.freq ?? '',
  );
  const [recInterval, setRecInterval] = React.useState(initialRec?.interval ?? 1);
  const [recUntil, setRecUntil] = React.useState(initialRec?.until ?? '');
  const [saving, setSaving] = React.useState(false);

  const [newSubtask, setNewSubtask] = React.useState('');
  const [addingSubtask, setAddingSubtask] = React.useState(false);

  const [remindLocal, setRemindLocal] = React.useState('');
  const [addingReminder, setAddingReminder] = React.useState(false);

  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const tags = tagsRaw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    const recurrence = recFreq
      ? {
          freq: recFreq,
          interval: Math.max(1, recInterval),
          ...(recUntil ? { until: recUntil } : {}),
        }
      : null;

    const res = await updateTaskAction({
      id: task.id,
      title,
      description,
      status,
      priority,
      dueDate: dueDate || null,
      scheduledDate: scheduledDate || null,
      goalId: goalId || null,
      tags,
      recurrence,
    });
    setSaving(false);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Task saved.');
    router.refresh();
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtask.trim()) return;
    setAddingSubtask(true);
    const res = await createSubtaskAction({ taskId: task.id, title: newSubtask.trim() });
    setAddingSubtask(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setNewSubtask('');
    router.refresh();
  };

  const handleToggleSubtask = async (st: SubtaskRow) => {
    const res = await toggleSubtaskAction({ id: st.id, taskId: task.id, isDone: !st.is_done });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    router.refresh();
  };

  const handleDeleteSubtask = async (id: string) => {
    const res = await deleteSubtaskAction({ id });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    router.refresh();
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remindLocal) return;
    const remindAtIso = new Date(remindLocal).toISOString();
    setAddingReminder(true);
    const res = await createReminderAction({
      taskId: task.id,
      remindAt: remindAtIso,
      channel: 'in_app',
    });
    setAddingReminder(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setRemindLocal('');
    toast.success('Reminder scheduled.');
    router.refresh();
  };

  const handleDeleteTask = async () => {
    setDeleting(true);
    const res = await deleteTaskAction({ id: task.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Task deleted.');
    router.push('/planner');
  };

  const doneSubtasks = subtasks.filter((s) => s.is_done).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/planner"
          className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Planner
        </Link>

        <Button type="button" variant="destructive" size="sm" onClick={() => setConfirmDelete(true)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Delete task
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Task Details</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="t-title">Title</Label>
                <Input
                  id="t-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="t-status">Status</Label>
                  <Select
                    id="t-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as typeof status)}
                  >
                    <option value="todo">To do</option>
                    <option value="in_progress">In progress</option>
                    <option value="blocked">Blocked</option>
                    <option value="done">Done</option>
                    <option value="cancelled">Cancelled</option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="t-priority">Priority</Label>
                  <Select
                    id="t-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as typeof priority)}
                  >
                    <option value="none">None</option>
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="t-due">Due date</Label>
                  <Input
                    id="t-due"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="t-sched">Scheduled date</Label>
                  <Input
                    id="t-sched"
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="t-goal">Linked goal (optional)</Label>
                  <Select id="t-goal" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
                    <option value="">No linked goal</option>
                    {activeGoals.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.title}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="t-tags">Tags (comma-separated)</Label>
                  <Input
                    id="t-tags"
                    value={tagsRaw}
                    onChange={(e) => setTagsRaw(e.target.value)}
                    placeholder="work, deep-focus"
                  />
                </div>
              </div>

              <div className="rounded-[10px] border border-border bg-surface-sunken/50 p-3.5 space-y-3">
                <p className="text-[0.8125rem] font-semibold text-text-primary">Recurrence</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="t-rec-freq">Repeat</Label>
                    <Select
                      id="t-rec-freq"
                      value={recFreq}
                      onChange={(e) => setRecFreq(e.target.value as typeof recFreq)}
                    >
                      <option value="">Does not repeat</option>
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                      <option value="monthly">Monthly</option>
                      <option value="yearly">Yearly</option>
                    </Select>
                  </div>
                  {recFreq ? (
                    <>
                      <div className="space-y-1">
                        <Label htmlFor="t-rec-int">Every N</Label>
                        <Input
                          id="t-rec-int"
                          type="number"
                          min={1}
                          max={365}
                          value={recInterval}
                          onChange={(e) => setRecInterval(Number(e.target.value) || 1)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="t-rec-until">Until (optional)</Label>
                        <Input
                          id="t-rec-until"
                          type="date"
                          value={recUntil}
                          onChange={(e) => setRecUntil(e.target.value)}
                        />
                      </div>
                    </>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="t-desc">Description (Markdown)</Label>
                <Textarea
                  id="t-desc"
                  rows={5}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Context, acceptance criteria, or links…"
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save task'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6">
          {/* Subtasks */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Subtasks</CardTitle>
                <Badge variant="default">
                  {doneSubtasks}/{subtasks.length}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={handleAddSubtask} className="flex gap-2">
                <Input
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Add subtask…"
                  aria-label="New subtask"
                />
                <Button type="submit" size="icon" disabled={addingSubtask} aria-label="Add subtask">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </Button>
              </form>

              {subtasks.length === 0 ? (
                <p className="text-[0.8125rem] text-text-secondary">No subtasks yet.</p>
              ) : (
                <ul className="divide-y divide-border/70">
                  {subtasks.map((st) => (
                    <li key={st.id} className="flex items-center justify-between gap-2 py-2">
                      <button
                        type="button"
                        onClick={() => void handleToggleSubtask(st)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                      >
                        <span
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                            st.is_done
                              ? 'border-success bg-success text-white'
                              : 'border-border-strong bg-surface',
                          )}
                        >
                          {st.is_done ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                        </span>
                        <span
                          className={cn(
                            'truncate text-[0.8125rem]',
                            st.is_done ? 'text-text-tertiary line-through' : 'text-text-primary',
                          )}
                        >
                          {st.title}
                        </span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete subtask ${st.title}`}
                        onClick={() => void handleDeleteSubtask(st.id)}
                        className="cursor-pointer rounded p-1 text-text-secondary hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Reminders */}
          <Card>
            <CardHeader>
              <CardTitle>Reminders</CardTitle>
              <CardDescription>Delivers an in-app notification at the scheduled time.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={handleAddReminder} className="space-y-2">
                <Input
                  type="datetime-local"
                  value={remindLocal}
                  onChange={(e) => setRemindLocal(e.target.value)}
                  aria-label="Reminder date and time"
                />
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  disabled={addingReminder || !remindLocal}
                  className="w-full"
                >
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  Schedule reminder
                </Button>
              </form>

              {reminders.length === 0 ? (
                <p className="text-[0.8125rem] text-text-secondary">No reminders scheduled.</p>
              ) : (
                <ul className="space-y-2">
                  {reminders.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between gap-2 rounded-[8px] border border-border px-2.5 py-2 text-[0.8125rem]"
                    >
                      <div>
                        <p className="font-medium text-text-primary">
                          {new Date(r.remind_at).toLocaleString()}
                        </p>
                        <Badge variant={r.status === 'sent' ? 'success' : 'default'}>
                          {r.status}
                        </Badge>
                      </div>
                      <button
                        type="button"
                        aria-label="Delete reminder"
                        onClick={async () => {
                          const res = await deleteReminderAction({ id: r.id });
                          if (res.ok) router.refresh();
                        }}
                        className="cursor-pointer rounded p-1 text-text-secondary hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete task?"
        description="This permanently removes the task, its subtasks, and any attached reminders."
        confirmLabel="Delete task"
        destructive
        isLoading={deleting}
        onConfirm={handleDeleteTask}
      />
    </div>
  );
}
