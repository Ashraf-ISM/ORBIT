'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Download,
  File,
  FileImage,
  FileText,
  Folder,
  FolderPlus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { UsageMeter } from '@/components/shared/usage-meter';
import { EmptyState } from '@/components/shared/empty-state';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  DOCUMENT_KIND_LABELS,
  DOCUMENT_KINDS,
  formatBytes,
} from '@/features/vault/domain/files';
import {
  createDocumentFolderAction,
  deleteDocumentAction,
  deleteDocumentFolderAction,
  finalizeDocumentUploadAction,
  requestDocumentUploadAction,
} from '@/features/vault/server/documents-actions';
import type { DocumentFolderRow, DocumentRow } from '@/features/vault/server/documents-queries';
import type { DocumentKind } from '@/types/database';
import { cn } from '@/lib/utils/cn';

const ACCEPT_ATTR = [
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.docx',
  '.xlsx',
  '.pptx',
  '.txt',
  '.csv',
  '.md',
].join(',');

function inferMimeFromName(file: File): string {
  if (file.type && (ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
    return file.type;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.docx'))
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lower.endsWith('.xlsx'))
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (lower.endsWith('.pptx'))
    return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.md')) return 'text/markdown';
  if (lower.endsWith('.txt')) return 'text/plain';
  return file.type || 'application/octet-stream';
}

export function DocumentsClient({
  documents,
  folders,
  storageUsage,
  initialFolder,
  initialKind,
  initialQuery,
}: {
  documents: DocumentRow[];
  folders: DocumentFolderRow[];
  storageUsage: {
    usedBytes: number;
    quotaBytes: number | null;
    maxFileBytes: number;
    readyCount: number;
  };
  initialFolder: string;
  initialKind: string;
  initialQuery: string;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState(initialQuery);
  const [kindFilter, setKindFilter] = React.useState(initialKind);
  const [uploadKind, setUploadKind] = React.useState<DocumentKind>('general');
  const [uploadFolderId, setUploadFolderId] = React.useState(
    initialFolder && initialFolder !== 'all' && initialFolder !== 'root' ? initialFolder : '',
  );
  const [uploading, setUploading] = React.useState(false);

  const [newFolderName, setNewFolderName] = React.useState('');
  const [creatingFolder, setCreatingFolder] = React.useState(false);

  const [deleteDocTarget, setDeleteDocTarget] = React.useState<DocumentRow | null>(null);
  const [deletingDoc, setDeletingDoc] = React.useState(false);
  const [deleteFolderTarget, setDeleteFolderTarget] = React.useState<DocumentFolderRow | null>(null);
  const [deletingFolder, setDeletingFolder] = React.useState(false);

  const navigateWithFilters = (folder: string, kind: string, q: string) => {
    const sp = new URLSearchParams();
    if (folder && folder !== 'all') sp.set('folder', folder);
    if (kind) sp.set('kind', kind);
    if (q.trim()) sp.set('q', q.trim());
    const qs = sp.toString();
    router.push(qs ? `/vault/documents?${qs}` : '/vault/documents');
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const mimeType = inferMimeFromName(file);
    if (!(ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(mimeType)) {
      toast.error(
        'Unsupported file type. Allowed: PDF, PNG, JPEG, WebP, GIF, DOCX, XLSX, PPTX, TXT, CSV, MD.',
      );
      return;
    }

    setUploading(true);
    try {
      const reqRes = await requestDocumentUploadAction({
        name: file.name,
        sizeBytes: file.size,
        mimeType,
        folderId: uploadFolderId || null,
        kind: uploadKind,
      });

      if (!reqRes.ok) {
        toast.error(reqRes.error.message);
        return;
      }

      const putRes = await fetch(reqRes.data.signedUrl, {
        method: 'PUT',
        headers: { 'content-type': mimeType },
        body: file,
      });

      if (!putRes.ok) {
        toast.error('Upload to private storage failed. Please retry.');
        return;
      }

      const finRes = await finalizeDocumentUploadAction({
        documentId: reqRes.data.documentId,
      });

      if (!finRes.ok) {
        toast.error(finRes.error.message);
        return;
      }

      toast.success(`Uploaded "${file.name}" securely.`);
      router.refresh();
    } catch {
      toast.error('Network error while uploading document.');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setCreatingFolder(true);
    const parentId =
      initialFolder && initialFolder !== 'all' && initialFolder !== 'root' ? initialFolder : null;
    const res = await createDocumentFolderAction({ name: newFolderName.trim(), parentId });
    setCreatingFolder(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Folder "${res.data.name}" created.`);
    setNewFolderName('');
    router.refresh();
  };

  const handleDeleteDoc = async () => {
    if (!deleteDocTarget) return;
    setDeletingDoc(true);
    const res = await deleteDocumentAction({ id: deleteDocTarget.id });
    setDeletingDoc(false);
    setDeleteDocTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Deleted "${deleteDocTarget.name}".`);
    router.refresh();
  };

  const handleDeleteFolder = async () => {
    if (!deleteFolderTarget) return;
    setDeletingFolder(true);
    const res = await deleteDocumentFolderAction({ id: deleteFolderTarget.id });
    setDeletingFolder(false);
    setDeleteFolderTarget(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Folder deleted (documents moved to Unfiled).');
    navigateWithFilters('all', kindFilter, query);
    router.refresh();
  };

  const usedMb = Math.round((storageUsage.usedBytes / (1024 * 1024)) * 10) / 10;
  const quotaMb =
    storageUsage.quotaBytes !== null
      ? Math.round((storageUsage.quotaBytes / (1024 * 1024)) * 10) / 10
      : null;

  return (
    <div className="space-y-6">
      {/* Storage Quota & Upload Card */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-4 w-4 text-primary" aria-hidden="true" />
              Upload Private Document
            </CardTitle>
            <CardDescription>
              Files upload via short-lived signed URLs to private storage and undergo server-side
              magic-byte verification. Max {formatBytes(storageUsage.maxFileBytes)} per file.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                aria-label="Document kind"
                value={uploadKind}
                onChange={(e) => setUploadKind(e.target.value as DocumentKind)}
              >
                {DOCUMENT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    Kind: {DOCUMENT_KIND_LABELS[k]}
                  </option>
                ))}
              </Select>

              <Select
                aria-label="Target folder"
                value={uploadFolderId}
                onChange={(e) => setUploadFolderId(e.target.value)}
              >
                <option value="">Folder: Unfiled (Root)</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    Folder: {f.name}
                  </option>
                ))}
              </Select>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-[12px] border border-dashed border-border-strong bg-surface-sunken/40 px-4 py-6 text-center hover:border-primary">
              <Upload className="h-5 w-5 text-primary" aria-hidden="true" />
              <span className="mt-1.5 text-[0.875rem] font-medium text-text-primary">
                {uploading ? 'Uploading & verifying file signature…' : 'Choose a file to upload privately'}
              </span>
              <span className="mt-0.5 text-[0.75rem] text-text-secondary">
                PDF, PNG, JPEG, WebP, GIF, DOCX, XLSX, PPTX, TXT, CSV, MD (no SVG/HTML)
              </span>
              <input
                type="file"
                accept={ACCEPT_ATTR}
                disabled={uploading}
                onChange={(e) => void handleUploadFile(e)}
                className="sr-only"
              />
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle>Vault Storage</CardTitle>
            <CardDescription>
              {storageUsage.readyCount} private file{storageUsage.readyCount === 1 ? '' : 's'} stored.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <UsageMeter label="Storage Used" used={usedMb} limit={quotaMb} unit="MB" />
            <p className="text-[0.75rem] text-text-secondary">
              Exact total: {formatBytes(storageUsage.usedBytes)}
              {storageUsage.quotaBytes !== null
                ? ` of ${formatBytes(storageUsage.quotaBytes)}`
                : ''}
              . Never exposed through public URLs.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content: Folders + Documents */}
      <div className="grid gap-6 lg:grid-cols-4">
        {/* Folders Sidebar */}
        <Card className="h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="text-[0.9375rem]">Folders</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              {[
                { id: 'all', label: 'All documents' },
                { id: 'root', label: 'Unfiled' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateWithFilters(item.id, kindFilter, query)}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-2 rounded-[8px] px-2.5 py-2 text-left text-[0.8125rem] font-medium transition-colors',
                    initialFolder === item.id
                      ? 'bg-primary-soft text-primary'
                      : 'text-text-secondary hover:bg-surface-sunken hover:text-text-primary',
                  )}
                >
                  <Folder className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              ))}

              {folders.map((f) => (
                <div key={f.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => navigateWithFilters(f.id, kindFilter, query)}
                    className={cn(
                      'flex flex-1 cursor-pointer items-center gap-2 truncate rounded-[8px] px-2.5 py-2 text-left text-[0.8125rem] font-medium transition-colors',
                      initialFolder === f.id
                        ? 'bg-primary-soft text-primary'
                        : 'text-text-secondary hover:bg-surface-sunken hover:text-text-primary',
                    )}
                  >
                    <Folder className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{f.name}</span>
                  </button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete folder ${f.name}`}
                    onClick={() => setDeleteFolderTarget(f)}
                    className="h-7 w-7 min-h-7 min-w-7 text-text-tertiary hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>

            <form onSubmit={(e) => void handleCreateFolder(e)} className="flex gap-1.5 pt-2 border-t border-border/70">
              <Input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder…"
                aria-label="New document folder name"
                className="h-8 text-[0.8125rem]"
              />
              <Button
                type="submit"
                size="icon"
                variant="secondary"
                aria-label="Create folder"
                disabled={creatingFolder}
                className="h-8 w-8 min-h-8 min-w-8 shrink-0"
              >
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Document List */}
        <div className="space-y-4 lg:col-span-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              navigateWithFilters(initialFolder, kindFilter, query);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative min-w-[12rem] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-tertiary"
                aria-hidden="true"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search document names or extracted text…"
                aria-label="Search documents"
                className="pl-9"
              />
            </div>

            <Select
              aria-label="Filter by document kind"
              value={kindFilter}
              onChange={(e) => {
                setKindFilter(e.target.value);
                navigateWithFilters(initialFolder, e.target.value, query);
              }}
              className="w-44"
            >
              <option value="">All kinds</option>
              {DOCUMENT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {DOCUMENT_KIND_LABELS[k]}
                </option>
              ))}
            </Select>

            <Button type="submit" size="sm" variant="secondary">
              Search
            </Button>
          </form>

          {documents.length === 0 ? (
            <EmptyState
              icon={<File className="h-6 w-6" />}
              title="No documents in this view"
              description="Upload PDFs, images, resumes, certificates, receipts, or office files above to keep them organized in private storage."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {documents.map((doc) => {
                const isImage = doc.mime_type.startsWith('image/');
                const Icon = isImage ? FileImage : doc.mime_type === 'application/pdf' ? FileText : File;
                return (
                  <Card key={doc.id}>
                    <CardContent className="flex flex-col justify-between gap-3 pt-4">
                      <div className="flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-surface-sunken text-primary">
                          <Icon className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/vault/documents/${doc.id}`}
                            className="block truncate text-[0.9375rem] font-semibold text-text-primary hover:text-primary"
                          >
                            {doc.name}
                          </Link>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.75rem] text-text-secondary">
                            <Badge variant="default">{DOCUMENT_KIND_LABELS[doc.kind]}</Badge>
                            <span>{formatBytes(doc.size_bytes)}</span>
                            <span>· {doc.created_at.slice(0, 10)}</span>
                          </div>
                          {doc.tags.length > 0 ? (
                            <p className="mt-1 truncate text-[0.75rem] text-text-tertiary">
                              {doc.tags.map((t) => `#${t}`).join(' ')}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
                        <Link
                          href={`/vault/documents/${doc.id}`}
                          className="text-[0.8125rem] font-medium text-primary hover:underline"
                        >
                          Preview &amp; details →
                        </Link>
                        <div className="flex items-center gap-1">
                          <a
                            href={`/api/vault/documents/${doc.id}/download`}
                            className={buttonVariants({ variant: 'ghost', size: 'icon', className: 'h-8 w-8 min-h-8 min-w-8' })}
                            aria-label={`Download ${doc.name}`}
                          >
                            <Download className="h-4 w-4" aria-hidden="true" />
                          </a>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete ${doc.name}`}
                            onClick={() => setDeleteDocTarget(doc)}
                            className="h-8 w-8 min-h-8 min-w-8 text-text-secondary hover:text-danger"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={deleteDocTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteDocTarget(null);
        }}
        title={`Delete "${deleteDocTarget?.name ?? ''}"?`}
        description="Permanently removes the file from private storage and detaches it from any linked transactions, projects, or certifications."
        confirmLabel="Delete document"
        destructive
        isLoading={deletingDoc}
        onConfirm={handleDeleteDoc}
      />

      <ConfirmDialog
        open={deleteFolderTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteFolderTarget(null);
        }}
        title={`Delete folder "${deleteFolderTarget?.name ?? ''}"?`}
        description="Child folders are deleted; documents inside remain safe and move to Unfiled."
        confirmLabel="Delete folder"
        destructive
        isLoading={deletingFolder}
        onConfirm={handleDeleteFolder}
      />
    </div>
  );
}
