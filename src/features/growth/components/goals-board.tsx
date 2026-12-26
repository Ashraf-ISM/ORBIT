'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Calendar, Plus, Target, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/shared/empty-state';
import type { GoalWithProgress } from '@/features/growth/server/queries';
import { createGoalAction } from '@/features/growth/server/actions';
import { cn } from '@/lib/utils/cn';

const STATUS_BADGE = {
  active: 'primary',
  completed: 'success',
  paused: 'warning',
  archived: 'default',
} as const;

export function GoalsBoard({
  items,
  statusFilter,
}: {
  items: GoalWithProgress[];
  statusFilter?: string;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [title, setTitle] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [category, setCategory] = React.useState<'personal' | 'health' | 'learning' | 'career' | 'finance' | 'relationships' | 'other'>('personal');
  const [horizon, setHorizon] = React.useState<'short_term' | 'long_term'>('short_term');
  const [targetDate, setTargetDate] = React.useState('');
  const [progressMode, setProgressMode] = React.useState<'milestones' | 'numeric' | 'manual' | 'tasks'>('milestones');
  const [targetValue, setTargetValue] = React.useState('');
  const [unit, setUnit] = React.useState('');
  const [creating, setCreating] = React.useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    const res = await createGoalAction({
      title,
      description,
      category,
      horizon,
      targetDate: targetDate || null,
      progressMode,
      targetValue: progressMode === 'numeric' ? Number(targetValue) : null,
      unit: progressMode === 'numeric' ? unit || null : null,
    });
    setCreating(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Goal created.');
    setTitle('');
    setDescription('');
    setTargetDate('');
    setTargetValue('');
    setUnit('');
    setCreateOpen(false);
    router.push(`/growth/goals/${res.data.id}`);
  };

  const filters = [
    { id: '', label: 'All' },
    { id: 'active', label: 'Active' },
    { id: 'completed', label: 'Completed' },
    { id: 'paused', label: 'Paused' },
    { id: 'archived', label: 'Archived' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filters.map((f) => {
            const active = (statusFilter ?? '') === f.id;
            return (
              <Link
                key={f.label}
                href={f.id ? `/growth/goals?status=${f.id}` : '/growth/goals'}
                className={cn(
                  'rounded-[8px] px-3 py-1.5 text-[0.8125rem] font-medium transition-colors',
                  active
                    ? 'bg-primary-soft text-primary'
                    : 'text-text-secondary hover:bg-surface-sunken',
                )}
              >
                {f.label}
              </Link>
            );
          })}
        </div>

        <Button type="button" onClick={() => setCreateOpen((v) => !v)}>
          {createOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
          <span>{createOpen ? 'Cancel' : 'New goal'}</span>
        </Button>
      </div>

      {createOpen ? (
        <Card>
          <CardHeader>
            <CardTitle>Create a goal</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="goal-title">Goal title</Label>
                <Input
                  id="goal-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Ship portfolio project, Run a 10K, Read 12 books"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="goal-category">Category</Label>
                <Select
                  id="goal-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as typeof category)}
                >
                  <option value="personal">Personal</option>
                  <option value="learning">Learning</option>
                  <option value="career">Career</option>
                  <option value="health">Health</option>
                  <option value="finance">Finance</option>
                  <option value="relationships">Relationships</option>
                  <option value="other">Other</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="goal-horizon">Horizon</Label>
                <Select
                  id="goal-horizon"
                  value={horizon}
                  onChange={(e) => setHorizon(e.target.value as typeof horizon)}
                >
                  <option value="short_term">Short-term</option>
                  <option value="long_term">Long-term</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="goal-progress-mode">Progress tracking mode</Label>
                <Select
                  id="goal-progress-mode"
                  value={progressMode}
                  onChange={(e) => setProgressMode(e.target.value as typeof progressMode)}
                >
                  <option value="milestones">Auto from milestones</option>
                  <option value="numeric">Numeric target (e.g. 12 books)</option>
                  <option value="tasks">Auto from linked tasks</option>
                  <option value="manual">Manual percentage (0–100%)</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="goal-target-date">Target date (optional)</Label>
                <Input
                  id="goal-target-date"
                  type="date"
                  value={targetDate}
                  onChange={(e) => setTargetDate(e.target.value)}
                />
              </div>

              {progressMode === 'numeric' ? (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="goal-target-val">Target value</Label>
                    <Input
                      id="goal-target-val"
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      value={targetValue}
                      onChange={(e) => setTargetValue(e.target.value)}
                      placeholder="e.g. 12"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="goal-unit">Unit (optional)</Label>
                    <Input
                      id="goal-unit"
                      value={unit}
                      onChange={(e) => setUnit(e.target.value)}
                      placeholder="e.g. books, km, hours"
                    />
                  </div>
                </>
              ) : null}

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="goal-desc">Description (optional)</Label>
                <Textarea
                  id="goal-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Why does this goal matter?"
                />
              </div>

              <div className="flex justify-end gap-2 md:col-span-2">
                <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={creating}>
                  {creating ? 'Creating…' : 'Create goal'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          icon={<Target className="h-5 w-5" />}
          title="No goals yet"
          description="Turn medium- and long-term ambitions into measurable milestones, numeric targets, or linked tasks."
          action={
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create your first goal
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map(({ goal, progress }) => (
            <Link key={goal.id} href={`/growth/goals/${goal.id}`} className="group block">
              <Card className="h-full transition-colors group-hover:border-border-strong">
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[1rem] font-semibold text-text-primary group-hover:text-primary">
                      {goal.title}
                    </h3>
                    <Badge variant={STATUS_BADGE[goal.status]}>{goal.status}</Badge>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[0.75rem]">
                    <Badge variant="default">{goal.category}</Badge>
                    <Badge variant="default">
                      {goal.horizon === 'long_term' ? 'Long-term' : 'Short-term'}
                    </Badge>
                    {goal.target_date ? (
                      <span className="inline-flex items-center gap-1 text-text-secondary">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        {goal.target_date}
                      </span>
                    ) : null}
                  </div>

                  {goal.description ? (
                    <p className="line-clamp-2 text-[0.8125rem] text-text-secondary">
                      {goal.description}
                    </p>
                  ) : null}

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[0.75rem]">
                      <span className="text-text-secondary">
                        {progress.label}
                        {goal.progress_mode === 'numeric' && goal.unit ? ` ${goal.unit}` : ''}
                      </span>
                      <span className="font-semibold tabular-nums text-text-primary">
                        {progress.percent}%
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`${goal.title} progress`}
                      aria-valuenow={progress.percent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-2 overflow-hidden rounded-full bg-surface-sunken"
                    >
                      <div
                        className="h-full rounded-full bg-primary transition-[width]"
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
