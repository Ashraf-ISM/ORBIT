import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { listSkillsWithLogs } from '@/features/career/server/queries';
import { SkillsClient } from '@/features/career/components/skills-client';

export const metadata: Metadata = {
  title: 'Skills — Career',
};

export default async function CareerSkillsPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const skills = await listSkillsWithLogs(today);

  return <SkillsClient skills={skills} todayLocal={today} />;
}
