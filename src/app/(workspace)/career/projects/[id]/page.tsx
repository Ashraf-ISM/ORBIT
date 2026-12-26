import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getProjectDetail } from '@/features/career/server/queries';
import { ProjectDetailClient } from '@/features/career/components/project-detail-client';

export const metadata: Metadata = {
  title: 'Project Detail — Career',
};

export default async function CareerProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireWorkspaceContext();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const detail = await getProjectDetail(id);
  if (!detail) notFound();

  return (
    <ProjectDetailClient
      project={detail.project}
      progress={detail.progress}
      milestones={detail.milestones}
      linkedTasks={detail.linkedTasks}
      availableTasks={detail.availableTasks}
      linkedSkillIds={detail.linkedSkillIds}
      allSkills={detail.allSkills}
      attachments={detail.attachments}
      availableDocuments={detail.availableDocuments}
    />
  );
}
