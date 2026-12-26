import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { listProjectsWithProgress } from '@/features/career/server/queries';
import { ProjectsClient } from '@/features/career/components/projects-client';

export const metadata: Metadata = {
  title: 'Projects — Career',
};

export default async function CareerProjectsPage() {
  await requireWorkspaceContext();
  const projects = await listProjectsWithProgress();

  return <ProjectsClient projects={projects} />;
}
