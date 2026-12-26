'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Save, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  DOCUMENT_KIND_LABELS,
  DOCUMENT_KINDS,
  formatBytes,
  isPreviewableMime,
} from '@/features/vault/domain/files';
import {
  deleteDocumentAction,
  updateDocumentAction,
} from '@/features/vault/server/documents-actions';
import { DocumentAiPanel } from '@/features/ai/components/document-ai-panel';
import type { DocumentFolderRow, DocumentRow } from '@/features/vault/server/documents-queries';
import type { DocumentKind } from '@/types/database';

export function DocumentDetailClient({
  document: doc,
  folders,
  aiConsented = false,
  documentsScopeEnabled = false,
}: {
  document: DocumentRow;
  folders: DocumentFolderRow[];
  aiConsented?: boolean;
  documentsScopeEnabled?: boolean;
}) {
  const router = useRouter();
  const [name, setName] = React.useState(doc.name);
  const [kind, setKind] = React.useState<DocumentKind>(doc.kind);
  const [folderId, setFolderId] = React.useState(doc.folder_id ?? '');
  const [tagsRaw, setTagsRaw] = React.useState(doc.tags.join(', '));
  const [saving, setSaving] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const canPreview = isPreviewableMime(doc.mime_type);
  const isPdf = doc.mime_type === 'application/pdf';
  const isImage = doc.mime_type.startsWith('image/');
  const inlineUrl = `/api/vault/documents/${doc.id}/download?inline=1`;
  const downloadUrl = `/api/vault/documents/${doc.id}/download`;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await updateDocumentAction({
      id: doc.id,
      name,
      kind,
      folderId: folderId || null,
      tags: tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Document metadata saved.');
    router.refresh();
  };

  const handleDelete = async () => {
    setDeleting(true);
    const res = await deleteDocumentAction({ id: doc.id });
    setDeleting(false);
    if (!res.ok) {
      toast.error(res.error.message);
      setDeleteOpen(false);
      return;
    }
    toast.success('Document deleted from private storage.');
    router.push('/vault/documents');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/vault/documents"
          className="inline-flex items-center gap-1.5 text-[0.875rem] font-medium text-text-secondary hover:text-text-primary"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Documents
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <a href={downloadUrl} className={buttonVariants({ variant: 'primary', size: 'sm' })}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download (60s signed URL)
          </a>
          <Button type="button" variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Delete
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Preview Pane */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>{doc.name}</CardTitle>
                <CardDescription>
                  {doc.mime_type} · {formatBytes(doc.size_bytes)} · Uploaded{' '}
                  {new Date(doc.created_at).toLocaleString()}
                </CardDescription>
              </div>
              <Badge variant="success" className="gap-1">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Private &amp; Verified
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            {canPreview && isPdf ? (
              <div className="overflow-hidden rounded-[12px] border border-border bg-surface-sunken">
                <iframe
                  title={`Preview of ${doc.name}`}
                  src={inlineUrl}
                  sandbox="allow-same-origin"
                  className="h-[65vh] w-full"
                />
              </div>
            ) : canPreview && isImage ? (
              <div className="flex justify-center overflow-hidden rounded-[12px] border border-border bg-surface-sunken p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={inlineUrl}
                  alt={doc.name}
                  className="max-h-[65vh] w-auto rounded-[8px] object-contain"
                />
              </div>
            ) : doc.extracted_text ? (
              <pre className="max-h-[60vh] overflow-auto rounded-[12px] border border-border bg-surface-sunken p-4 font-mono text-[0.8125rem] whitespace-pre-wrap text-text-primary">
                {doc.extracted_text}
              </pre>
            ) : (
              <div className="rounded-[12px] border border-dashed border-border px-6 py-12 text-center">
                <p className="text-[0.875rem] text-text-secondary">
                  Inline browser preview is disabled for {doc.mime_type} files for your security.
                </p>
                <a
                  href={downloadUrl}
                  className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'mt-4' })}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Download file safely
                </a>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Metadata Editor */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Metadata</CardTitle>
            <CardDescription>
              Storage path, MIME type, size, and SHA-256 are immutable server-verified fields.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleSave(e)} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label htmlFor="doc-name" requiredIndicator>
                  Display name
                </Label>
                <Input
                  id="doc-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="doc-kind">Document kind</Label>
                <Select
                  id="doc-kind"
                  value={kind}
                  onChange={(e) => setKind(e.target.value as DocumentKind)}
                >
                  {DOCUMENT_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {DOCUMENT_KIND_LABELS[k]}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="doc-folder">Folder</Label>
                <Select
                  id="doc-folder"
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                >
                  <option value="">Unfiled (Root)</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="doc-tags">Tags (comma-separated)</Label>
                <Input
                  id="doc-tags"
                  value={tagsRaw}
                  onChange={(e) => setTagsRaw(e.target.value)}
                  placeholder="resume, 2026"
                />
              </div>

              {doc.sha256 ? (
                <div className="rounded-[8px] bg-surface-sunken px-3 py-2 text-[0.75rem] text-text-secondary">
                  <span className="font-medium text-text-primary">SHA-256:</span>{' '}
                  <code className="break-all font-mono">{doc.sha256.slice(0, 24)}…</code>
                </div>
              ) : null}

              <Button type="submit" isLoading={saving} className="w-full">
                <Save className="h-4 w-4" aria-hidden="true" />
                Save metadata
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <DocumentAiPanel
        documentId={doc.id}
        existingSummary={doc.ai_summary}
        aiConsented={aiConsented}
        documentsScopeEnabled={documentsScopeEnabled}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete "${doc.name}"?`}
        description="This permanently removes the file from private storage and detaches it from linked items."
        confirmLabel="Delete document"
        destructive
        isLoading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  );
}
