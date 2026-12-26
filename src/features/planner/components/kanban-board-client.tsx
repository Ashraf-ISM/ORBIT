'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { TaskWithMeta } from '@/features/planner/server/queries';
import { createTaskAction, moveTaskAction } from '@/features/planner/server/actions';
import type { TaskStatus } from '@/types/database';
import { cn } from '@/lib/utils/cn';

const COLUMNS: Array<{ status: Exclude<TaskStatus, 'cancelled'>; label: string }> = [
  { status: 'todo', label: 'To Do' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'blocked', label: 'Blocked' },
  { status: 'done', label: 'Done (14d)' },
];

export function KanbanBoardClient({
  columns,
}: {
  columns: Record<Exclude<TaskStatus, 'cancelled'>, TaskWithMeta[]>;
}) {
  const router = useRouter();
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [dropCol, setDropCol] = React.useState<string | null>(null);
  const [addingCol, setAddingCol] = React.useState<string | null>(null);
  const [draftTitle, setDraftTitle] = React.useState('');
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const handleMove = async (
    taskId: string,
    targetStatus: Exclude<TaskStatus, 'cancelled'>,
    beforeId?: string | null,
    afterId?: string | null,
  ) => {
    setBusyId(taskId);
    const res = await moveTaskAction({
      id: taskId,
      status: targetStatus,
      beforeId: beforeId ?? null,
      afterId: afterId ?? null,
    });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    router.refresh();
  };

  const handleQuickCreate = async (
    e: React.FormEvent,
    status: Exclude<TaskStatus, 'cancelled'>,
  ) => {
    e.preventDefault();
    if (!draftTitle.trim()) return;
    const res = await createTaskAction({ title: draftTitle.trim(), status });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setDraftTitle('');
    setAddingCol(null);
    toast.success('Task added to board.');
    router.refresh();
  };

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {COLUMNS.map((col, colIndex) => {
        const tasks = columns[col.status] ?? [];
        return (
          <section
            key={col.status}
            aria-label={`${col.label} column`}
            onDragOver={(e) => {
              e.preventDefault();
              setDropCol(col.status);
            }}
            onDragLeave={() => setDropCol(null)}
            onDrop={(e) => {
              e.preventDefault();
              setDropCol(null);
              const taskId = e.dataTransfer.getData('text/plain') || draggingId;
              setDraggingId(null);
              if (taskId) {
                const lastTask = tasks[tasks.length - 1];
                void handleMove(taskId, col.status, lastTask?.id ?? null, null);
              }
            }}
            className={cn(
              'flex min-h-[26rem] flex-col rounded-[14px] border border-border bg-surface-sunken/60 p-3 transition-colors',
              dropCol === col.status && 'border-primary bg-primary-soft/25',
            )}
          >
            <div className="mb-3 flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <h2 className="text-[0.875rem] font-semibold text-text-primary">{col.label}</h2>
                <Badge variant="default">{tasks.length}</Badge>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Add task to ${col.label}`}
                onClick={() => {
                  setAddingCol((prev) => (prev === col.status ? null : col.status));
                  setDraftTitle('');
                }}
                className="h-7 w-7 min-h-7 min-w-7"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            {addingCol === col.status ? (
              <form
                onSubmit={(e) => void handleQuickCreate(e, col.status)}
                className="mb-3 space-y-2 rounded-[10px] border border-border bg-surface p-2.5"
              >
                <Input
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  placeholder="Task title…"
                  autoFocus
                />
                <div className="flex justify-end gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setAddingCol(null)}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" size="sm">
                    Add
                  </Button>
                </div>
              </form>
            ) : null}

            <div className="flex-1 space-y-2.5">
              {tasks.length === 0 ? (
                <p className="rounded-[10px] border border-dashed border-border px-3 py-6 text-center text-[0.75rem] text-text-tertiary">
                  Drag tasks here or click + to add.
                </p>
              ) : (
                tasks.map((task, idx) => {
                  const prevCol = COLUMNS[colIndex - 1]?.status;
                  const nextCol = COLUMNS[colIndex + 1]?.status;
                  const busy = busyId === task.id;
                  return (
                    <article
                      key={task.id}
                      draggable
                      onDragStart={(e) => {
                        setDraggingId(task.id);
                        e.dataTransfer.setData('text/plain', task.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDropCol(null);
                      }}
                      className={cn(
                        'cursor-grab rounded-[10px] border border-border bg-surface p-3 shadow-[var(--shadow-1)] active:cursor-grabbing',
                        busy && 'opacity-60',
                      )}
                    >
                      <Link
                        href={`/planner/tasks/${task.id}`}
                        className="block text-[0.875rem] font-medium text-text-primary hover:text-primary"
                      >
                        {task.title}
                      </Link>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.75rem]">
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
                        {task.due_date ? (
                          <span className="text-text-secondary">{task.due_date}</span>
                        ) : null}
                        {task.subtasksTotal > 0 ? (
                          <Badge variant="default">
                            {task.subtasksDone}/{task.subtasksTotal}
                          </Badge>
                        ) : null}
                      </div>

                      {/* Accessible keyboard move controls (C4 / PLAN-05) */}
                      <div className="mt-2.5 flex items-center justify-end gap-1 border-t border-border/60 pt-2">
                        {prevCol ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={busy}
                            aria-label={`Move "${task.title}" left to ${COLUMNS[colIndex - 1]?.label}`}
                            onClick={() => void handleMove(task.id, prevCol)}
                            className="h-7 w-7 min-h-7 min-w-7"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={busy || idx === 0}
                          aria-label={`Move "${task.title}" up`}
                          onClick={() =>
                            void handleMove(
                              task.id,
                              col.status,
                              tasks[idx - 2]?.id ?? null,
                              tasks[idx - 1]?.id ?? null,
                            )
                          }
                          className="h-7 w-7 min-h-7 min-w-7"
                        >
                          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={busy || idx === tasks.length - 1}
                          aria-label={`Move "${task.title}" down`}
                          onClick={() =>
                            void handleMove(
                              task.id,
                              col.status,
                              tasks[idx + 1]?.id ?? null,
                              tasks[idx + 2]?.id ?? null,
                            )
                          }
                          className="h-7 w-7 min-h-7 min-w-7"
                        >
                          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        {nextCol ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            disabled={busy}
                            aria-label={`Move "${task.title}" right to ${COLUMNS[colIndex + 1]?.label}`}
                            onClick={() => void handleMove(task.id, nextCol)}
                            className="h-7 w-7 min-h-7 min-w-7"
                          >
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
