'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CheckSquare, FileText, Sprout, Target, WifiOff, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { createTaskAction } from '@/features/planner/server/actions';
import { createNoteAction } from '@/features/vault/server/actions';
import { createGoalAction, createHabitAction } from '@/features/growth/server/actions';
import { enqueueOfflineQuickAdd } from '@/lib/offline/indexeddb';
import { cn } from '@/lib/utils/cn';

type QuickAddKind = 'task' | 'note' | 'habit' | 'goal';

function subscribeOnlineStatus(callback: () => void): () => void {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOnlineSnapshot(): boolean {
  return navigator.onLine;
}

function getServerOnlineSnapshot(): boolean {
  return true;
}

export function QuickAddDialog({
  open,
  onOpenChange,
  defaultKind = 'task',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultKind?: QuickAddKind;
}) {
  const router = useRouter();
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const isOnline = React.useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );

  const [overrideKind, setOverrideKind] = React.useState<QuickAddKind | null>(null);
  const kind = overrideKind ?? defaultKind;
  const [title, setTitle] = React.useState('');
  const [detail, setDetail] = React.useState('');
  const [dueDate, setDueDate] = React.useState('');
  const [priority, setPriority] = React.useState<'none' | 'low' | 'medium' | 'high' | 'urgent'>('none');
  const [submitting, setSubmitting] = React.useState(false);

  const supportsOffline = kind === 'task' || kind === 'note';

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const resetAndClose = () => {
    setOverrideKind(null);
    setTitle('');
    setDetail('');
    setDueDate('');
    setPriority('none');
    onOpenChange(false);
  };

  const queueOfflineCurrent = async (): Promise<boolean> => {
    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();

    if (kind === 'task') {
      const queued = await enqueueOfflineQuickAdd({
        id,
        kind: 'task',
        createdAt,
        attempts: 0,
        lastError: null,
        payload: {
          title: title.trim(),
          description: detail.trim(),
          priority,
          dueDate: dueDate || null,
          scheduledDate: dueDate || null,
        },
      });
      if (!queued.ok) {
        toast.error(
          queued.reason === 'queue_full'
            ? 'Offline queue is full (50 items). Reconnect to sync before queuing more.'
            : 'This item is already queued offline.',
        );
        return false;
      }
      toast.success('Task saved offline — it will sync automatically when you reconnect.');
      resetAndClose();
      return true;
    }

    if (kind === 'note') {
      const queued = await enqueueOfflineQuickAdd({
        id,
        kind: 'note',
        createdAt,
        attempts: 0,
        lastError: null,
        payload: {
          title: title.trim(),
          contentMd: detail,
        },
      });
      if (!queued.ok) {
        toast.error(
          queued.reason === 'queue_full'
            ? 'Offline queue is full (50 items). Reconnect to sync before queuing more.'
            : 'This item is already queued offline.',
        );
        return false;
      }
      toast.success('Note saved offline — it will sync automatically when you reconnect.');
      resetAndClose();
      return true;
    }

    toast.error('Habits and goals require an internet connection to save.');
    return false;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Please enter a title.');
      return;
    }

    setSubmitting(true);
    try {
      if (!navigator.onLine) {
        await queueOfflineCurrent();
        return;
      }

      if (kind === 'task') {
        const res = await createTaskAction({
          title: title.trim(),
          description: detail.trim(),
          priority,
          dueDate: dueDate || null,
          scheduledDate: dueDate || null,
        });
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        toast.success('Task added.');
        resetAndClose();
        router.refresh();
      } else if (kind === 'note') {
        const res = await createNoteAction({
          title: title.trim(),
          contentMd: detail,
        });
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        toast.success('Note created.');
        resetAndClose();
        router.push(`/vault/notes/${res.data.id}`);
      } else if (kind === 'habit') {
        const res = await createHabitAction({
          name: title.trim(),
          description: detail.trim(),
          schedule: 'daily',
          targetCount: 1,
        });
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        toast.success('Daily habit created.');
        resetAndClose();
        router.refresh();
      } else {
        const res = await createGoalAction({
          title: title.trim(),
          description: detail.trim(),
          targetDate: dueDate || null,
          progressMode: 'milestones',
        });
        if (!res.ok) {
          toast.error(res.error.message);
          return;
        }
        toast.success('Goal created.');
        resetAndClose();
        router.push(`/growth/goals/${res.data.id}`);
      }
    } catch {
      if (supportsOffline && !navigator.onLine) {
        await queueOfflineCurrent();
      } else {
        toast.error('Could not reach ORBIT. Check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const tabs: Array<{ id: QuickAddKind; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'task', label: 'Task', icon: CheckSquare },
    { id: 'note', label: 'Note', icon: FileText },
    { id: 'habit', label: 'Habit', icon: Sprout },
    { id: 'goal', label: 'Goal', icon: Target },
  ];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="quick-add-title"
      onCancel={(e) => {
        e.preventDefault();
        resetAndClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) resetAndClose();
      }}
      className="m-auto w-[min(94vw,30rem)] rounded-[16px] border border-border bg-surface-raised p-5 text-text-primary shadow-[var(--shadow-3)] backdrop:bg-black/45"
    >
      <div className="flex items-center justify-between">
        <h2 id="quick-add-title" className="text-[1rem] font-semibold">
          Quick Add
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close quick add"
          onClick={resetAndClose}
          className="h-8 w-8 min-h-8 min-w-8"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>

      <div className="mt-3 grid grid-cols-4 gap-1.5" role="tablist" aria-label="Item type">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = kind === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setOverrideKind(t.id)}
              className={cn(
                'flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border text-[0.8125rem] font-medium transition-colors',
                active
                  ? 'border-primary bg-primary-soft text-primary'
                  : 'border-border bg-surface text-text-secondary hover:text-text-primary',
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {!isOnline ? (
        <div
          role="status"
          className="mt-3 flex items-start gap-2 rounded-[10px] border border-warning/30 bg-warning-soft px-3 py-2 text-[0.8125rem] text-text-primary"
        >
          <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
          <span>
            {supportsOffline
              ? `Offline mode — this ${kind} will be stored locally and synced automatically when you reconnect.`
              : 'Offline — Habits and Goals need an internet connection. Switch to Task or Note to queue offline.'}
          </span>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
        <div className="space-y-1.5">
          <Label htmlFor="qa-title">
            {kind === 'habit' ? 'Habit name' : 'Title'}
          </Label>
          <Input
            id="qa-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              kind === 'task'
                ? 'e.g. Finish system design outline'
                : kind === 'note'
                  ? 'e.g. Architecture notes'
                  : kind === 'habit'
                    ? 'e.g. Read 20 pages'
                    : 'e.g. Complete TypeScript certification'
            }
            required
          />
        </div>

        {kind === 'task' ? (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="qa-due">Due / scheduled date</Label>
              <Input
                id="qa-due"
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="qa-priority">Priority</Label>
              <Select
                id="qa-priority"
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
          </div>
        ) : null}

        {kind === 'goal' ? (
          <div className="space-y-1.5">
            <Label htmlFor="qa-goal-date">Target date (optional)</Label>
            <Input
              id="qa-goal-date"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="qa-detail">
            {kind === 'note' ? 'Initial markdown (optional)' : 'Notes (optional)'}
          </Label>
          <Textarea
            id="qa-detail"
            rows={3}
            value={detail}
            onChange={(e) => setDetail(e.target.value)}
            placeholder="Add context or details…"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={resetAndClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={submitting || (!isOnline && !supportsOffline)}>
            {submitting
              ? 'Saving…'
              : !isOnline && supportsOffline
                ? `Queue ${kind} offline`
                : `Create ${kind}`}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
