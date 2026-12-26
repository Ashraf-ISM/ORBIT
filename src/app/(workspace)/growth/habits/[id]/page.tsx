import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { getHabitDetail } from '@/features/growth/server/queries';
import { HabitDetailClient } from '@/features/growth/components/habit-detail-client';

export const metadata: Metadata = {
  title: 'Habit Details',
};

export default async function HabitDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireWorkspaceContext();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const today = todayLocal(ctx.profile.timezone);
  const detail = await getHabitDetail(id, today, ctx.profile.week_start);
  if (!detail) notFound();

  return (
    <HabitDetailClient
      habit={detail.habit}
      stats={detail.stats}
      todayLocal={today}
      linkedGoalTitle={detail.linkedGoalTitle}
    />
  );
}
