'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Play, Square, Timer } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import type { FocusSessionRow } from '@/features/planner/server/queries';
import { endFocusSessionAction, startFocusSessionAction } from '@/features/planner/server/actions';

const STORAGE_KEY = 'orbit_active_focus_session_v1';
const FOCUS_STORE_EVENT = 'orbit-focus-store-change';

interface ActiveTimerState {
  sessionId: string;
  startedAtMs: number;
  plannedMinutes: number;
  taskTitle: string | null;
}

function subscribeFocusStore(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener(FOCUS_STORE_EVENT, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(FOCUS_STORE_EVENT, callback);
  };
}

function getFocusStoreSnapshot(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function getFocusServerSnapshot(): string | null {
  return null;
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function FocusTimerClient({
  sessions,
  openTasks,
}: {
  sessions: FocusSessionRow[];
  openTasks: Array<{ id: string; title: string; status: string; priority: string; due_date: string | null }>;
}) {
  const router = useRouter();
  const [plannedMinutes, setPlannedMinutes] = React.useState(25);
  const [taskId, setTaskId] = React.useState('');
  const [note, setNote] = React.useState('');
  const rawStored = React.useSyncExternalStore(
    subscribeFocusStore,
    getFocusStoreSnapshot,
    getFocusServerSnapshot,
  );
  const active = React.useMemo<ActiveTimerState | null>(() => {
    if (!rawStored) return null;
    try {
      const parsed = JSON.parse(rawStored) as ActiveTimerState;
      return parsed?.sessionId && typeof parsed.startedAtMs === 'number' ? parsed : null;
    } catch {
      return null;
    }
  }, [rawStored]);
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [active]);

  const elapsedSeconds = active ? Math.max(0, Math.floor((nowMs - active.startedAtMs) / 1000)) : 0;
  const remainingSeconds = active ? Math.max(0, active.plannedMinutes * 60 - elapsedSeconds) : plannedMinutes * 60;

  const handleStart = async () => {
    setBusy(true);
    const res = await startFocusSessionAction({
      taskId: taskId || null,
      plannedMinutes,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }

    const pickedTask = openTasks.find((t) => t.id === taskId)?.title ?? null;
    const nextState: ActiveTimerState = {
      sessionId: res.data.id,
      startedAtMs: new Date(res.data.started_at).getTime(),
      plannedMinutes: res.data.planned_minutes,
      taskTitle: pickedTask,
    };
    setNowMs(Date.now());
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
      window.dispatchEvent(new Event(FOCUS_STORE_EVENT));
    } catch {
      // ignore
    }
    toast.success('Focus session started.');
  };

  const handleEnd = async (status: 'completed' | 'abandoned') => {
    if (!active) return;
    setBusy(true);
    const actualSeconds = Math.max(1, Math.floor((Date.now() - active.startedAtMs) / 1000));
    const res = await endFocusSessionAction({
      id: active.sessionId,
      status,
      actualSeconds,
      note,
    });
    setBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setNote('');
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.dispatchEvent(new Event(FOCUS_STORE_EVENT));
    } catch {
      // ignore
    }
    toast.success(status === 'completed' ? 'Focus session completed!' : 'Focus session ended.');
    router.refresh();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Timer className="h-5 w-5 text-primary" aria-hidden="true" />
            Focus Timer
          </CardTitle>
          <CardDescription>
            Timer state persists across tab reloads and saves directly to your focus history.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-[14px] border border-border bg-surface-sunken py-8 text-center">
            <p className="font-mono text-[3rem] font-semibold tracking-tight tabular-nums text-text-primary">
              {formatClock(remainingSeconds)}
            </p>
            <p className="mt-1 text-[0.8125rem] text-text-secondary">
              {active
                ? active.taskTitle
                  ? `Focusing on: ${active.taskTitle}`
                  : `Elapsed ${formatClock(elapsedSeconds)} of ${active.plannedMinutes} min`
                : 'Choose a duration and optional task to begin.'}
            </p>
          </div>

          {!active ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="focus-mins">Duration (minutes)</Label>
                  <Input
                    id="focus-mins"
                    type="number"
                    min={1}
                    max={240}
                    value={plannedMinutes}
                    onChange={(e) => setPlannedMinutes(Number(e.target.value) || 25)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="focus-task">Task (optional)</Label>
                  <Select id="focus-task" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
                    <option value="">General focus</option>
                    {openTasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {[15, 25, 45, 60].map((m) => (
                  <Button
                    key={m}
                    type="button"
                    variant={plannedMinutes === m ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => setPlannedMinutes(m)}
                  >
                    {m}m
                  </Button>
                ))}
              </div>

              <Button type="button" disabled={busy} onClick={() => void handleStart()} className="w-full">
                <Play className="h-4 w-4" aria-hidden="true" />
                Start focus session
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="focus-note">Session takeaway (optional)</Label>
                <Input
                  id="focus-note"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="What did you finish or unblock?"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleEnd('completed')}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Complete
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void handleEnd('abandoned')}
                >
                  <Square className="h-4 w-4" aria-hidden="true" />
                  Stop early
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Focus Sessions</CardTitle>
          <CardDescription>Your latest logged deep-work blocks.</CardDescription>
        </CardHeader>
        <CardContent>
          {sessions.length === 0 ? (
            <p className="py-8 text-center text-[0.875rem] text-text-secondary">
              No focus sessions recorded yet.
            </p>
          ) : (
            <ul className="divide-y divide-border/70">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-[0.875rem] font-medium text-text-primary">
                      {Math.round(s.actual_seconds / 60)} min logged{' '}
                      <span className="text-text-tertiary">(planned {s.planned_minutes}m)</span>
                    </p>
                    <p className="text-[0.75rem] text-text-secondary">
                      {new Date(s.started_at).toLocaleString()}
                      {s.note ? ` · ${s.note}` : ''}
                    </p>
                  </div>
                  <Badge
                    variant={
                      s.status === 'completed'
                        ? 'success'
                        : s.status === 'abandoned'
                          ? 'warning'
                          : 'primary'
                    }
                  >
                    {s.status.replace('_', ' ')}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
