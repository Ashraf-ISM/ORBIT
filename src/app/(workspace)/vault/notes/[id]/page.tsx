import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getNoteDetail } from '@/features/vault/server/queries';
import { NoteEditorClient } from '@/features/vault/components/note-editor-client';

export const metadata: Metadata = {
  title: 'Note Editor — Vault',
};

export default async function VaultNoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireWorkspaceContext();
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();

  const detail = await getNoteDetail(id);
  if (!detail) notFound();

  return (
    <NoteEditorClient
      note={detail.note}
      versions={detail.versions}
      folders={detail.folders}
    />
  );
}
