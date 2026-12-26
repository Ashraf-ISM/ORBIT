import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { listKanbanTasks } from '@/features/planner/server/queries';
import { KanbanBoardClient } from '@/features/planner/components/kanban-board-client';

export const metadata: Metadata = {
  title: 'Board — Planner',
};

export default async function PlannerBoardPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const columns = await listKanbanTasks(today);

  return <KanbanBoardClient columns={columns} />;
}
