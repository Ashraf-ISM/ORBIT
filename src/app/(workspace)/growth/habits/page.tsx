import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { listGoalsWithProgress, listHabitsWithStats } from '@/features/growth/server/queries';
import { HabitsBoard } from '@/features/growth/components/habits-board';

export const metadata: Metadata = {
  title: 'Habits',
};

export default async function GrowthHabitsPage({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
  const ctx = await requireWorkspaceContext();
  const params = await searchParams;
  const showArchived = params.archived === '1';
  const today = todayLocal(ctx.profile.timezone);

  const [allHabits, goals] = await Promise.all([
    listHabitsWithStats(today, ctx.profile.week_start, showArchived),
    listGoalsWithProgress('active'),
  ]);

  const items = showArchived
    ? allHabits.filter((h) => h.habit.archived_at !== null)
    : allHabits.filter((h) => h.habit.archived_at === null);

  return (
    <HabitsBoard
      items={items}
      todayLocal={today}
      activeGoals={goals.map((g) => ({ id: g.goal.id, title: g.goal.title }))}
      showArchived={showArchived}
    />
  );
}
