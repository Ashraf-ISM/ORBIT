import { z } from 'zod';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  DOCUMENT_KINDS,
} from '@/features/vault/domain/files';

const uuidSchema = z.string().uuid('Invalid identifier.');

export const documentTagsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1)
      .max(32)
      .transform((t) => t.toLowerCase()),
  )
  .max(15, 'Maximum 15 tags allowed.')
  .transform((arr) => [...new Set(arr)]);

export const createDocumentFolderSchema = z.object({
  name: z.string().trim().min(1, 'Folder name is required.').max(80),
  parentId: uuidSchema.optional().nullable(),
});

export const renameDocumentFolderSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, 'Folder name is required.').max(80),
});

export const deleteDocumentFolderSchema = z.object({
  id: uuidSchema,
});

export const requestDocumentUploadSchema = z.object({
  name: z.string().trim().min(1, 'File name is required.').max(255),
  sizeBytes: z.number().int().positive('File cannot be empty.').max(52_428_800, 'Maximum file size is 50 MB.'),
  mimeType: z.enum(ALLOWED_DOCUMENT_MIME_TYPES, {
    error: 'Unsupported file type. Allowed: PDF, PNG, JPEG, WebP, GIF, DOCX, XLSX, PPTX, TXT, CSV, MD.',
  }),
  folderId: uuidSchema.optional().nullable(),
  kind: z.enum(DOCUMENT_KINDS).default('general'),
});

export const finalizeDocumentUploadSchema = z.object({
  documentId: uuidSchema,
});

export const updateDocumentSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, 'Document name is required.').max(255),
  kind: z.enum(DOCUMENT_KINDS),
  folderId: uuidSchema.optional().nullable(),
  tags: documentTagsSchema.default([]),
});

export const deleteDocumentSchema = z.object({
  id: uuidSchema,
});

export const attachDocumentSchema = z.object({
  target: z.enum(['transaction', 'project']),
  targetId: uuidSchema,
  documentId: uuidSchema,
});

export const detachDocumentSchema = z.object({
  target: z.enum(['transaction', 'project']),
  targetId: uuidSchema,
  documentId: uuidSchema,
});
