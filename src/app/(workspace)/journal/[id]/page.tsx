import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getJournalEntry } from '@/features/journal/server/queries';
import { JournalEditorClient } from '@/features/journal/components/journal-editor-client';

export const metadata: Metadata = {
  title: 'Edit Entry — Private Journal',
};

export default async function JournalEntryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireWorkspaceContext();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const entry = await getJournalEntry(id);
  if (!entry) notFound();

  return <JournalEditorClient entry={entry} />;
}
