import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getFocusWorkspaceData } from '@/features/planner/server/queries';
import { FocusTimerClient } from '@/features/planner/components/focus-timer-client';

export const metadata: Metadata = {
  title: 'Focus — Planner',
};

export default async function PlannerFocusPage() {
  await requireWorkspaceContext();
  const data = await getFocusWorkspaceData();

  return <FocusTimerClient sessions={data.sessions} openTasks={data.openTasks} />;
}
