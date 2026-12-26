import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { DOCUMENT_KINDS } from '@/features/vault/domain/files';
import {
  getVaultStorageUsage,
  listDocumentFolders,
  listDocuments,
} from '@/features/vault/server/documents-queries';
import { DocumentsClient } from '@/features/vault/components/documents-client';
import type { DocumentKind } from '@/types/database';

export const metadata: Metadata = {
  title: 'Documents — Vault',
};

export default async function VaultDocumentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireWorkspaceContext();
  const sp = await searchParams;
  const folder = typeof sp.folder === 'string' && sp.folder ? sp.folder : 'all';
  const kindRaw = typeof sp.kind === 'string' ? sp.kind : '';
  const kind = (DOCUMENT_KINDS as readonly string[]).includes(kindRaw)
    ? (kindRaw as DocumentKind)
    : undefined;
  const q = typeof sp.q === 'string' ? sp.q : '';

  const [documents, folders, storageUsage] = await Promise.all([
    listDocuments({
      folderId: folder === 'all' ? undefined : folder,
      kind,
      q: q || undefined,
    }),
    listDocumentFolders(),
    getVaultStorageUsage(),
  ]);

  return (
    <DocumentsClient
      documents={documents}
      folders={folders}
      storageUsage={{
        usedBytes: storageUsage.usedBytes,
        quotaBytes: storageUsage.quotaBytes,
        maxFileBytes: storageUsage.maxFileBytes,
        readyCount: storageUsage.readyCount,
      }}
      initialFolder={folder}
      initialKind={kind ?? ''}
      initialQuery={q}
    />
  );
}
