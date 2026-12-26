import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { startOfWeekYmd } from '@/features/growth/domain/habits';
import { getPlanningReviewData } from '@/features/planner/server/queries';
import { PlanningReviewClient } from '@/features/planner/components/planning-review-client';

export const metadata: Metadata = {
  title: 'Daily Plan & Weekly Review — Planner',
};

export default async function PlannerReviewPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const ctx = await requireWorkspaceContext();
  const params = await searchParams;
  const period: 'day' | 'week' = params.period === 'week' ? 'week' : 'day';
  const today = todayLocal(ctx.profile.timezone);
  const periodStart =
    period === 'week' ? startOfWeekYmd(today, ctx.profile.week_start) : today;

  const data = await getPlanningReviewData(period, periodStart, today);

  return (
    <PlanningReviewClient
      period={period}
      periodStart={periodStart}
      review={data.review}
      initialSelectedTaskIds={data.selectedTaskIds}
      openTasks={data.openTasks}
      overdueTasks={data.overdueTasks}
      completedRecently={data.completedRecently}
    />
  );
}
