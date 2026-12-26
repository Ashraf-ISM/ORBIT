import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { listNoteFolders, listNotes } from '@/features/vault/server/queries';
import { NotesWorkspaceClient } from '@/features/vault/components/notes-workspace-client';

export const metadata: Metadata = {
  title: 'Notes — Vault',
};

export default async function VaultNotesPage({
  searchParams,
}: {
  searchParams: Promise<{ folder?: string; q?: string; favorites?: string; archived?: string }>;
}) {
  await requireWorkspaceContext();
  const params = await searchParams;
  const onlyFavorites = params.favorites === '1';
  const archived = params.archived === '1';

  const [folders, notes] = await Promise.all([
    listNoteFolders(),
    listNotes({
      folderId: params.folder,
      q: params.q,
      onlyFavorites,
      archived,
    }),
  ]);

  return (
    <NotesWorkspaceClient
      folders={folders}
      notes={notes}
      activeFolder={params.folder}
      query={params.q}
      onlyFavorites={onlyFavorites}
      archived={archived}
    />
  );
}
