'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowUp, Check, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { GoalMilestoneRow, GoalRow } from '@/features/growth/server/queries';
import type { GoalProgressResult } from '@/features/growth/domain/habits';
import {
  createMilestoneAction,
  deleteGoalAction,
  deleteMilestoneAction,
  reorderMilestoneAction,
  toggleMilestoneAction,
  updateGoalAction,
} from '@/features/growth/server/actions';
import { cn } from '@/lib/utils/cn';

export function GoalDetailClient({
  goal,
  milestones,
  linkedTasks,
  linkedHabits,
  availableSkills = [],
  progress,
}: {
  goal: GoalRow;
  milestones: GoalMilestoneRow[];
  linkedTasks: Array<{ id: string; title: string; status: string; due_date: string | null }>;
  linkedHabits: Array<{ id: string; name: string; schedule: string }>;
  availableSkills?: Array<{ id: string; name: string }>;
  progress: GoalProgressResult;
}) {
  const router = useRouter();
  const [title, setTitle] = React.useState(goal.title);
  const [description, setDescription] = React.useState(goal.description);
  const [status, setStatus] = React.useState(goal.status);
  const [targetDate, setTargetDate] = React.useState(goal.target_date ?? '');
  const [currentValue, setCurrentValue] = React.useState(goal.current_value);
  const [manualProgress, setManualProgress] = React.useState(goal.manual_progress);
  const [reflection, setReflection] = React.useState(goal.reflection);
  const [saving, setSaving] = React.useState(false);

  const [newMilestone, setNewMilestone] = React.useState('');
  const [newMilestoneDue, setNewMilestoneDue] = React.useState('');
  const [newMilestoneSkillId, setNewMilestoneSkillId] = React.useState('');
  const [addingMs, setAddingMs] = React.useState(false);

  const skillNameMap = new Map(availableSkills.map((s) => [s.id, s.name]));

  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateGoalAction({
      id: goal.id,
      title,
      description,
      category: goal.category,
      horizon: goal.horizon,
      targetDate: targetDate || null,
      status,
      progressMode: goal.progress_mode,
      targetValue: goal.target_value ? Number(goal.target_value) : null,
      currentValue: Number(currentValue) || 0,
      unit: goal.unit,
      manualProgress,
      reflection,
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Goal saved.');
    router.refresh();
  };

  const handleAddMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestone.trim()) return;
    setAddingMs(true);
    const res = await createMilestoneAction({
      goalId: goal.id,
      title: newMilestone.trim(),
      dueDate: newMilestoneDue || null,
      skillId: newMilestoneSkillId || null,
    });
    setAddingMs(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setNewMilestone('');
    setNewMilestoneDue('');
    setNewMilestoneSkillId('');
    toast.success('Milestone added.');
    router.refresh();
  };

  const handleToggleMs = async (ms: GoalMilestoneRow) => {
    const res = await toggleMilestoneAction({
      id: ms.id,
      goalId: goal.id,
      completed: ms.completed_at === null,
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    router.refresh();
  };

  const handleReorderMs = async (index: number, direction: 'up' | 'down') => {
    const item = milestones[index];
    if (!item) return;
    const swapIdx = direction === 'up' ? index - 1 : index + 1;
    if (swapIdx < 0 || swapIdx >= milestones.length) return;

    const beforeId =
      direction === 'up' ? milestones[swapIdx - 1]?.id ?? null : milestones[swapIdx]?.id ?? null;
    const afterId =
      direction === 'up' ? milestones[swapIdx]?.id ?? null : milestones[swapIdx + 1]?.id ?? null;

    const res = await reorderMilestoneAction({
      id: item.id,
      goalId: goal.id,
      beforeId,
      afterId,
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    router.refresh();
  };

  const handleDeleteMs = async (id: string) => {
    const res = await deleteMilestoneAction({ id });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    router.refresh();
  };

  const handleDeleteGoal = async () => {
    setDeleting(true);
    const res = await deleteGoalAction({ id: goal.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Goal deleted.');
    router.push('/growth/goals');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/growth/goals"
            className="inline-flex items-center gap-1.5 text-[0.8125rem] font-medium text-text-secondary hover:text-text-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to goals
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[1.375rem] font-semibold tracking-tight text-text-primary">
              {goal.title}
            </h2>
            <Badge variant="primary">{goal.category}</Badge>
            <Badge variant={goal.status === 'completed' ? 'success' : 'default'}>
              {goal.status}
            </Badge>
          </div>
        </div>

        <Button type="button" variant="destructive" size="sm" onClick={() => setConfirmDelete(true)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          Delete goal
        </Button>
      </div>

      {/* Progress Strip */}
      <Card>
        <CardContent className="space-y-2 p-5">
          <div className="flex items-center justify-between text-[0.875rem]">
            <span className="font-medium text-text-secondary">
              Progress ({goal.progress_mode}) — {progress.label}
              {goal.progress_mode === 'numeric' && goal.unit ? ` ${goal.unit}` : ''}
            </span>
            <span className="text-[1.125rem] font-semibold tabular-nums text-text-primary">
              {progress.percent}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-label="Goal progress"
            aria-valuenow={progress.percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="h-2.5 overflow-hidden rounded-full bg-surface-sunken"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Milestones */}
        <Card>
          <CardHeader>
            <CardTitle>Milestones</CardTitle>
            <CardDescription>Break your goal into concrete checkpoints.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleAddMilestone} className="space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  value={newMilestone}
                  onChange={(e) => setNewMilestone(e.target.value)}
                  placeholder="Add a milestone…"
                  aria-label="New milestone title"
                />
                <Input
                  type="date"
                  value={newMilestoneDue}
                  onChange={(e) => setNewMilestoneDue(e.target.value)}
                  aria-label="Milestone due date"
                  className="sm:w-40"
                />
                <Button type="submit" disabled={addingMs}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </div>
              {availableSkills.length > 0 ? (
                <Select
                  aria-label="Link milestone to a Career skill (optional)"
                  value={newMilestoneSkillId}
                  onChange={(e) => setNewMilestoneSkillId(e.target.value)}
                  className="text-xs"
                >
                  <option value="">Optional: link to a Career skill…</option>
                  {availableSkills.map((s) => (
                    <option key={s.id} value={s.id}>
                      Skill: {s.name}
                    </option>
                  ))}
                </Select>
              ) : null}
            </form>

            {milestones.length === 0 ? (
              <p className="py-4 text-center text-[0.8125rem] text-text-secondary">
                No milestones yet. Add your first checkpoint above.
              </p>
            ) : (
              <ul className="divide-y divide-border/70">
                {milestones.map((ms, idx) => {
                  const done = ms.completed_at !== null;
                  return (
                    <li key={ms.id} className="flex items-center justify-between gap-2 py-2.5">
                      <button
                        type="button"
                        onClick={() => void handleToggleMs(ms)}
                        className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
                      >
                        <span
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border',
                            done
                              ? 'border-success bg-success text-white'
                              : 'border-border-strong bg-surface',
                          )}
                        >
                          {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                        </span>
                        <span
                          className={cn(
                            'truncate text-[0.875rem]',
                            done ? 'text-text-tertiary line-through' : 'text-text-primary',
                          )}
                        >
                          {ms.title}
                        </span>
                      </button>
                      <div className="flex shrink-0 items-center gap-1">
                        {ms.skill_id && skillNameMap.get(ms.skill_id) ? (
                          <Link
                            href="/career/skills"
                            className="mr-1 rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-medium text-primary hover:underline"
                          >
                            {skillNameMap.get(ms.skill_id)}
                          </Link>
                        ) : null}
                        {ms.due_date ? (
                          <span className="mr-1 text-[0.75rem] text-text-tertiary">
                            {ms.due_date}
                          </span>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={idx === 0}
                          aria-label={`Move ${ms.title} up`}
                          onClick={() => void handleReorderMs(idx, 'up')}
                          className="h-7 w-7 min-h-7 min-w-7"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={idx === milestones.length - 1}
                          aria-label={`Move ${ms.title} down`}
                          onClick={() => void handleReorderMs(idx, 'down')}
                          className="h-7 w-7 min-h-7 min-w-7"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete milestone ${ms.title}`}
                          onClick={() => void handleDeleteMs(ms.id)}
                          className="h-7 w-7 min-h-7 min-w-7"
                        >
                          <Trash2 className="h-3.5 w-3.5 text-text-secondary hover:text-danger" aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {(linkedTasks.length > 0 || linkedHabits.length > 0) ? (
              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-[0.75rem] font-semibold uppercase tracking-wider text-text-tertiary">
                  Linked Workspace Items
                </p>
                <div className="flex flex-wrap gap-2">
                  {linkedTasks.map((t) => (
                    <Link key={t.id} href={`/planner/tasks/${t.id}`}>
                      <Badge variant={t.status === 'done' ? 'success' : 'default'}>
                        Task: {t.title}
                      </Badge>
                    </Link>
                  ))}
                  {linkedHabits.map((h) => (
                    <Link key={h.id} href={`/growth/habits/${h.id}`}>
                      <Badge variant="primary">Habit: {h.name}</Badge>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>

        {/* Edit Details & Reflection (GROW-06) */}
        <Card>
          <CardHeader>
            <CardTitle>Details &amp; Reflection</CardTitle>
            <CardDescription>Update status, progress inputs, and markdown reflections.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveGoal} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="g-title">Title</Label>
                <Input
                  id="g-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="g-status">Status</Label>
                  <Select
                    id="g-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as typeof status)}
                  >
                    <option value="active">Active</option>
                    <option value="completed">Completed</option>
                    <option value="paused">Paused</option>
                    <option value="archived">Archived</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="g-target-date">Target date</Label>
                  <Input
                    id="g-target-date"
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                  />
                </div>
              </div>

              {goal.progress_mode === 'numeric' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="g-current-val">
                    Current value (Target: {goal.target_value} {goal.unit ?? ''})
                  </Label>
                  <Input
                    id="g-current-val"
                    type="number"
                    step="any"
                    min="0"
                    value={currentValue}
                    onChange={(e) => setCurrentValue(e.target.value)}
                  />
                </div>
              ) : null}

              {goal.progress_mode === 'manual' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="g-manual">Manual progress ({manualProgress}%)</Label>
                  <Input
                    id="g-manual"
                    type="range"
                    min={0}
                    max={100}
                    value={manualProgress}
                    onChange={(e) => setManualProgress(Number(e.target.value))}
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="g-desc">Description</Label>
                <Textarea
                  id="g-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="g-reflection">Reflection notes (Markdown)</Label>
                <Textarea
                  id="g-reflection"
                  rows={5}
                  value={reflection}
                  onChange={(e) => setReflection(e.target.value)}
                  placeholder="What's working? What adjusted this week?"
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" disabled={saving}>
                  {saving ? 'Saving…' : 'Save goal'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete goal?"
        description="This permanently removes the goal and its milestones. Linked tasks and habits will be kept without a goal link."
        confirmLabel="Delete goal"
        destructive
        isLoading={deleting}
        onConfirm={handleDeleteGoal}
      />
    </div>
  );
}
