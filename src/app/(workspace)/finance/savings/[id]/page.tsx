import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { getSavingsGoalDetail } from '@/features/finance/server/queries';
import { SavingsDetailClient } from '@/features/finance/components/savings-detail-client';

export const metadata: Metadata = { title: 'Savings Goal Detail' };

export default async function FinanceSavingsDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const detail = await getSavingsGoalDetail(id);

  if (!detail) notFound();

  return (
    <SavingsDetailClient
      goal={detail.goal}
      contributions={detail.contributions}
      todayLocal={today}
    />
  );
}
