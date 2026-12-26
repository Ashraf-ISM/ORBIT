import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getTaskDetail } from '@/features/planner/server/queries';
import { TaskDetailClient } from '@/features/planner/components/task-detail-client';

export const metadata: Metadata = {
  title: 'Task Details',
};

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireWorkspaceContext();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const detail = await getTaskDetail(id);
  if (!detail) notFound();

  return (
    <TaskDetailClient
      task={detail.task}
      subtasks={detail.subtasks}
      reminders={detail.reminders}
      activeGoals={detail.activeGoals}
    />
  );
}
