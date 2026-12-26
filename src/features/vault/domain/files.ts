import type { DocumentKind } from '@/types/database';

/**
 * Pure Vault Document validation, sanitization, magic-byte sniffing, and storage quota utilities.
 * Zero Next.js / Supabase imports. Security: SVG and HTML are strictly forbidden (XSS).
 */

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'text/markdown',
] as const;

export type AllowedDocumentMime = (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number];

export const DOCUMENT_KINDS: readonly DocumentKind[] = [
  'general',
  'resume',
  'certificate',
  'receipt',
  'contract',
  'other',
] as const;

export const DOCUMENT_KIND_LABELS: Record<DocumentKind, string> = {
  general: 'General',
  resume: 'Resume / CV',
  certificate: 'Certificate',
  receipt: 'Receipt / Bill',
  contract: 'Contract / Legal',
  other: 'Other',
};

const ALLOWED_SET = new Set<string>(ALLOWED_DOCUMENT_MIME_TYPES);

const OOXML_MIMES = new Set<string>([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

const TEXT_MIMES = new Set<string>(['text/plain', 'text/csv', 'text/markdown']);

const PREVIEWABLE_MIMES = new Set<string>([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
]);

export function isAllowedDocumentMime(mime: string): mime is AllowedDocumentMime {
  return ALLOWED_SET.has(mime.trim().toLowerCase());
}

export function isPreviewableMime(mime: string): boolean {
  return PREVIEWABLE_MIMES.has(mime.trim().toLowerCase());
}

/**
 * Sanitizes an uploaded filename into a storage-safe, NTFS-safe, traversal-free filename.
 */
export function sanitizeFileName(raw: string): string {
  const base = raw
    .replace(/\\/g, '/')
    .split('/')
    .pop()
    ?.trim() ?? 'document';

  const cleaned = base
    .replace(/[\x00-\x1f\x7f:*?"<>|]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/\s+/g, '_')
    .replace(/^[_.-]+/, '');

  const truncated = cleaned.slice(0, 120);
  return truncated.length > 0 ? truncated : 'document.bin';
}

function startsWithBytes(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i += 1) {
    if (bytes[i] !== prefix[i]) return false;
  }
  return true;
}

/**
 * Verifies uploaded bytes against magic numbers for the declared allowlisted MIME type.
 * Returns verified MIME type if consistent, or `null` if spoofed/malicious (e.g. HTML/SVG renamed to .pdf/.txt).
 */
export function verifyMagicBytesForMime(
  bytes: Uint8Array,
  declaredMime: string,
): AllowedDocumentMime | null {
  const mime = declaredMime.trim().toLowerCase();
  if (!isAllowedDocumentMime(mime) || bytes.length === 0) return null;

  // PDF: %PDF-
  if (mime === 'application/pdf') {
    return startsWithBytes(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d]) ? 'application/pdf' : null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (mime === 'image/png') {
    return startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      ? 'image/png'
      : null;
  }

  // JPEG: FF D8 FF
  if (mime === 'image/jpeg') {
    return startsWithBytes(bytes, [0xff, 0xd8, 0xff]) ? 'image/jpeg' : null;
  }

  // WebP: RIFF .... WEBP
  if (mime === 'image/webp') {
    return bytes.length >= 12 &&
      startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
      ? 'image/webp'
      : null;
  }

  // GIF: GIF87a or GIF89a
  if (mime === 'image/gif') {
    const is87 = startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]);
    const is89 = startsWithBytes(bytes, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
    return is87 || is89 ? 'image/gif' : null;
  }

  // Office OOXML (.docx, .xlsx, .pptx) are ZIP containers (PK\x03\x04)
  if (OOXML_MIMES.has(mime)) {
    return startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ? mime : null;
  }

  // Plain text / CSV / Markdown: reject binary null bytes and active HTML/SVG payloads
  if (TEXT_MIMES.has(mime)) {
    const sample = bytes.subarray(0, Math.min(bytes.length, 4096));
    for (let i = 0; i < sample.length; i += 1) {
      if (sample[i] === 0x00) return null;
    }
    const text = new TextDecoder('utf-8', { fatal: false }).decode(sample).trimStart().toLowerCase();
    if (
      text.startsWith('<!doctype html') ||
      text.startsWith('<html') ||
      text.startsWith('<svg') ||
      text.includes('<script')
    ) {
      return null;
    }
    return mime;
  }

  return null;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function computeStorageQuotaState(usedBytes: number, quotaBytes: number | null): {
  usedBytes: number;
  quotaBytes: number | null;
  remainingBytes: number | null;
  percentUsed: number;
  isNearLimit: boolean;
  isOverLimit: boolean;
} {
  const safeUsed = Math.max(0, Math.trunc(usedBytes));
  if (quotaBytes === null || quotaBytes <= 0) {
    return {
      usedBytes: safeUsed,
      quotaBytes: null,
      remainingBytes: null,
      percentUsed: 0,
      isNearLimit: false,
      isOverLimit: false,
    };
  }
  const pct = Math.min(100, Math.round((safeUsed / quotaBytes) * 100));
  return {
    usedBytes: safeUsed,
    quotaBytes,
    remainingBytes: Math.max(0, quotaBytes - safeUsed),
    percentUsed: pct,
    isNearLimit: pct >= 80 && safeUsed <= quotaBytes,
    isOverLimit: safeUsed >= quotaBytes,
  };
}
