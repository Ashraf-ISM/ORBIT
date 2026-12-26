import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { listInterviews } from '@/features/career/server/queries';
import { InterviewsClient } from '@/features/career/components/interviews-client';

export const metadata: Metadata = {
  title: 'Interviews — Career',
};

export default async function CareerInterviewsPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const interviews = await listInterviews();

  return <InterviewsClient interviews={interviews} todayLocal={today} />;
}
