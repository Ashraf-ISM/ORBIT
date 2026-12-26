import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getGoalDetail } from '@/features/growth/server/queries';
import { GoalDetailClient } from '@/features/growth/components/goal-detail-client';

export const metadata: Metadata = {
  title: 'Goal Details',
};

export default async function GoalDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireWorkspaceContext();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const detail = await getGoalDetail(id);
  if (!detail) notFound();

  return (
    <GoalDetailClient
      goal={detail.goal}
      milestones={detail.milestones}
      linkedTasks={detail.linkedTasks}
      linkedHabits={detail.linkedHabits}
      availableSkills={detail.availableSkills}
      progress={detail.progress}
    />
  );
}
