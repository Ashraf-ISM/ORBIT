import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { requireWorkspaceContext } from '@/lib/auth/session';
import {
  getDocumentDetail,
  listDocumentFolders,
} from '@/features/vault/server/documents-queries';
import { DocumentDetailClient } from '@/features/vault/components/document-detail-client';

export const metadata: Metadata = {
  title: 'Document Detail — Vault',
};

export default async function VaultDocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await requireWorkspaceContext();
  if (!z.string().uuid().safeParse(id).success) notFound();

  const [doc, folders] = await Promise.all([getDocumentDetail(id), listDocumentFolders()]);
  if (!doc) notFound();

  return (
    <DocumentDetailClient
      document={doc}
      folders={folders}
      aiConsented={Boolean(ctx.settings.ai_consented_at)}
      documentsScopeEnabled={ctx.settings.ai_access_documents}
    />
  );
}
