import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { listGoalsWithProgress } from '@/features/growth/server/queries';
import { GoalsBoard } from '@/features/growth/components/goals-board';

export const metadata: Metadata = {
  title: 'Goals',
};

export default async function GrowthGoalsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireWorkspaceContext();
  const params = await searchParams;
  const items = await listGoalsWithProgress(params.status);

  return <GoalsBoard items={items} statusFilter={params.status} />;
}
