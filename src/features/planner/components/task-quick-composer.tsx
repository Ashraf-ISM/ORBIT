'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { createTaskAction } from '@/features/planner/server/actions';
import type { TaskPriority, TaskStatus } from '@/types/database';

export function TaskQuickComposer({
  defaultScheduledDate,
  defaultStatus = 'todo',
  placeholder = 'Add a task…',
}: {
  defaultScheduledDate?: string | null;
  defaultStatus?: TaskStatus;
  placeholder?: string;
}) {
  const router = useRouter();
  const [title, setTitle] = React.useState('');
  const [dueDate, setDueDate] = React.useState(defaultScheduledDate ?? '');
  const [priority, setPriority] = React.useState<TaskPriority>('none');
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    const res = await createTaskAction({
      title: title.trim(),
      status: defaultStatus,
      priority,
      dueDate: dueDate || null,
      scheduledDate: dueDate || defaultScheduledDate || null,
    });
    setSubmitting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setTitle('');
    setPriority('none');
    toast.success('Task added.');
    router.refresh();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-2 rounded-[12px] border border-border bg-surface p-3 sm:flex-row sm:items-center"
    >
      <Input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={placeholder}
        aria-label="New task title"
        className="flex-1"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          aria-label="Due date"
          className="w-38"
        />
        <Select
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskPriority)}
          aria-label="Priority"
          className="w-28"
        >
          <option value="none">No priority</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </Select>
        <Button type="submit" disabled={submitting || !title.trim()}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{submitting ? 'Adding…' : 'Add task'}</span>
        </Button>
      </div>
    </form>
  );
}
