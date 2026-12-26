import 'server-only';
import crypto from 'node:crypto';
import { getEntitlements } from '@/lib/entitlements';
import { OrbitError } from '@/lib/errors';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  formatBytes,
  isPreviewableMime,
  sanitizeFileName,
  verifyMagicBytesForMime,
} from '@/features/vault/domain/files';
import type { DocumentKind } from '@/types/database';

const DEFAULT_MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MiB Free fallback
const DEFAULT_STORAGE_QUOTA_BYTES = 250 * 1024 * 1024; // 250 MiB Free fallback

const EXTRACTABLE_TEXT_MIMES = new Set(['text/plain', 'text/csv', 'text/markdown']);

async function getUserStorageLimits() {
  const ent = await getEntitlements();
  const maxFileBytes = ent.features['vault.max_file_bytes']?.limit ?? DEFAULT_MAX_FILE_BYTES;
  const storageQuotaBytes = ent.features['vault.storage_bytes']?.limit ?? DEFAULT_STORAGE_QUOTA_BYTES;
  return { maxFileBytes, storageQuotaBytes };
}

/**
 * Step 1 of private document upload (ADR-03, ADR-13, VLT-06):
 * Validates MIME, file size, and storage quota server-side, creates `pending_upload`
 * metadata row via privileged admin client (since direct INSERT is revoked from authenticated),
 * and returns a short-lived signed upload URL for direct browser upload.
 */
export async function requestDocumentUploadService(
  userId: string,
  input: {
    name: string;
    sizeBytes: number;
    mimeType: string;
    folderId?: string | null;
    kind: DocumentKind;
  },
): Promise<{
  documentId: string;
  signedUrl: string;
  token: string;
  path: string;
}> {
  const supabase = await createSupabaseServerClient();
  const { maxFileBytes, storageQuotaBytes } = await getUserStorageLimits();

  if (input.sizeBytes > maxFileBytes) {
    throw new OrbitError(
      'VALIDATION',
      `File exceeds your plan's per-file limit of ${formatBytes(maxFileBytes)}.`,
    );
  }

  const { data: usageRows, error: usageErr } = await supabase.rpc('user_storage_usage');
  if (usageErr) throw usageErr;
  const usedBytes = Number(usageRows?.[0]?.used_bytes ?? 0);

  if (storageQuotaBytes !== null && usedBytes + input.sizeBytes > storageQuotaBytes) {
    throw new OrbitError(
      'QUOTA_EXCEEDED',
      `Uploading this file would exceed your ${formatBytes(storageQuotaBytes)} Vault storage quota.`,
    );
  }

  // Verify folder ownership under RLS if folderId specified
  if (input.folderId) {
    const { data: folder, error: fErr } = await supabase
      .from('document_folders')
      .select('id')
      .eq('id', input.folderId)
      .maybeSingle();
    if (fErr) throw fErr;
    if (!folder) throw new OrbitError('NOT_FOUND', 'Selected folder not found.');
  }

  const documentId = crypto.randomUUID();
  const safeName = sanitizeFileName(input.name);
  const storagePath = `${userId}/${documentId}/${safeName}`;

  const admin = createSupabaseAdminClient();
  const { error: insertErr } = await admin.from('documents').insert({
    id: documentId,
    user_id: userId,
    folder_id: input.folderId ?? null,
    name: input.name.trim().slice(0, 255),
    kind: input.kind,
    storage_bucket: 'vault',
    storage_path: storagePath,
    mime_type: input.mimeType,
    size_bytes: input.sizeBytes,
    status: 'pending_upload',
  });
  if (insertErr) throw insertErr;

  const { data: signed, error: signErr } = await admin.storage
    .from('vault')
    .createSignedUploadUrl(storagePath);

  if (signErr || !signed) {
    await admin.from('documents').delete().eq('id', documentId).eq('user_id', userId);
    throw new OrbitError('INTERNAL', 'Could not create private upload URL. Ensure the vault storage bucket is initialized.');
  }

  return {
    documentId,
    signedUrl: signed.signedUrl,
    token: signed.token,
    path: signed.path,
  };
}

/**
 * Step 2 of private document upload (ADR-13, VLT-06):
 * Downloads the uploaded object server-side, verifies actual byte size and magic bytes
 * against the declared MIME allowlist, computes SHA-256, extracts text for plain-text
 * documents, and flips `status` to `ready` (or deletes object + marks `failed`).
 */
export async function finalizeDocumentUploadService(
  userId: string,
  documentId: string,
): Promise<{ id: string; sizeBytes: number; sha256: string }> {
  const supabase = await createSupabaseServerClient();
  const { data: doc, error: docErr } = await supabase
    .from('documents')
    .select('*')
    .eq('id', documentId)
    .maybeSingle();

  if (docErr) throw docErr;
  if (!doc || doc.user_id !== userId) {
    throw new OrbitError('NOT_FOUND', 'Document not found.');
  }
  if (doc.status === 'ready') {
    return { id: doc.id, sizeBytes: doc.size_bytes, sha256: doc.sha256 ?? '' };
  }

  const admin = createSupabaseAdminClient();
  const failAndRemove = async (reason: string): Promise<never> => {
    await admin.storage.from('vault').remove([doc.storage_path]).catch(() => undefined);
    await admin
      .from('documents')
      .update({ status: 'failed' })
      .eq('id', doc.id)
      .eq('user_id', userId);
    throw new OrbitError('VALIDATION', reason);
  };

  const { data: blob, error: dlErr } = await admin.storage.from('vault').download(doc.storage_path);
  if (dlErr || !blob) {
    return failAndRemove('Uploaded file could not be found in private storage.');
  }

  const buffer = Buffer.from(await blob.arrayBuffer());
  const actualSize = buffer.byteLength;
  if (actualSize <= 0) {
    return failAndRemove('Uploaded file is empty.');
  }

  const { maxFileBytes, storageQuotaBytes } = await getUserStorageLimits();
  if (actualSize > maxFileBytes) {
    return failAndRemove(`Uploaded file exceeds your plan's ${formatBytes(maxFileBytes)} limit.`);
  }

  const { data: usageRows } = await supabase.rpc('user_storage_usage');
  const usedBytes = Number(usageRows?.[0]?.used_bytes ?? 0);
  if (storageQuotaBytes !== null && usedBytes + actualSize > storageQuotaBytes) {
    return failAndRemove('Vault storage quota exceeded.');
  }

  const verifiedMime = verifyMagicBytesForMime(new Uint8Array(buffer), doc.mime_type);
  if (!verifiedMime) {
    return failAndRemove(
      'File signature does not match the declared file type or contains disallowed active content.',
    );
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');

  let extractedText: string | null = null;
  if (EXTRACTABLE_TEXT_MIMES.has(verifiedMime) && actualSize <= 2 * 1024 * 1024) {
    extractedText = buffer.toString('utf8').slice(0, 500_000);
  }

  const { error: updErr } = await admin
    .from('documents')
    .update({
      status: 'ready',
      size_bytes: actualSize,
      sha256,
      extracted_text: extractedText,
    })
    .eq('id', doc.id)
    .eq('user_id', userId);

  if (updErr) throw updErr;

  return { id: doc.id, sizeBytes: actualSize, sha256 };
}

/**
 * Deletes both storage object and DB metadata row server-side (ADR-13).
 */
export async function deleteDocumentService(userId: string, documentId: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { data: doc, error } = await supabase
    .from('documents')
    .select('id, user_id, storage_path')
    .eq('id', documentId)
    .maybeSingle();

  if (error) throw error;
  if (!doc || doc.user_id !== userId) {
    throw new OrbitError('NOT_FOUND', 'Document not found.');
  }

  const admin = createSupabaseAdminClient();
  await admin.storage.from('vault').remove([doc.storage_path]);

  const { error: delErr } = await admin
    .from('documents')
    .delete()
    .eq('id', doc.id)
    .eq('user_id', userId);
  if (delErr) throw delErr;
}

/**
 * Issues a 60-second private signed URL for download or sandboxed inline preview (VLT-07).
 */
export async function createDocumentSignedDownloadUrl(
  userId: string,
  documentId: string,
  inline: boolean,
): Promise<{ signedUrl: string; mimeType: string; name: string }> {
  const supabase = await createSupabaseServerClient();
  const { data: doc, error } = await supabase
    .from('documents')
    .select('id, user_id, name, mime_type, storage_path, status')
    .eq('id', documentId)
    .maybeSingle();

  if (error) throw error;
  if (!doc || doc.user_id !== userId || doc.status !== 'ready') {
    throw new OrbitError('NOT_FOUND', 'Document not found.');
  }

  const allowInline = inline && isPreviewableMime(doc.mime_type);
  const admin = createSupabaseAdminClient();
  const { data: signed, error: signErr } = await admin.storage
    .from('vault')
    .createSignedUrl(doc.storage_path, 60, allowInline ? undefined : { download: doc.name });

  if (signErr || !signed?.signedUrl) {
    throw new OrbitError('INTERNAL', 'Unable to generate download link.');
  }

  return {
    signedUrl: signed.signedUrl,
    mimeType: doc.mime_type,
    name: doc.name,
  };
}

/**
 * Deletes all private storage objects belonging to a user across vault, avatars, and exports
 * during account erasure (AUTH-07).
 */
export async function cleanupUserStorageBuckets(userId: string): Promise<void> {
  const admin = createSupabaseAdminClient();
  const buckets = ['vault', 'avatars', 'exports'] as const;

  for (const bucket of buckets) {
    try {
      const { data: topEntries } = await admin.storage.from(bucket).list(userId, { limit: 1000 });
      if (!topEntries || topEntries.length === 0) continue;

      const pathsToRemove: string[] = [];
      for (const entry of topEntries) {
        if (entry.id) {
          pathsToRemove.push(`${userId}/${entry.name}`);
        } else {
          // Subfolder ({userId}/{docId}/...)
          const { data: nested } = await admin.storage
            .from(bucket)
            .list(`${userId}/${entry.name}`, { limit: 100 });
          for (const child of nested ?? []) {
            if (child.name) {
              pathsToRemove.push(`${userId}/${entry.name}/${child.name}`);
            }
          }
        }
      }

      if (pathsToRemove.length > 0) {
        await admin.storage.from(bucket).remove(pathsToRemove);
      }
    } catch {
      // Best-effort cleanup if bucket not yet provisioned in dev environment
    }
  }
}
