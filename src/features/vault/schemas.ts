import { z } from 'zod';

const uuidSchema = z.string().uuid('Invalid identifier.');

export const noteTagsSchema = z
  .array(z.string().trim().toLowerCase().min(1).max(40))
  .max(20)
  .default([]);

export const createNoteSchema = z.object({
  title: z.string().max(200).optional().default(''),
  contentMd: z.string().max(1_000_000).optional().default(''),
  folderId: uuidSchema.nullable().optional(),
  tags: noteTagsSchema.optional().default([]),
});

export const saveNoteSchema = z.object({
  id: uuidSchema,
  expectedRevision: z.coerce.number().int().min(1),
  title: z.string().max(200),
  contentMd: z.string().max(1_000_000),
  tags: noteTagsSchema.optional(),
});

export const updateNoteMetaSchema = z.object({
  id: uuidSchema,
  folderId: uuidSchema.nullable().optional(),
  isPinned: z.boolean().optional(),
  isFavorite: z.boolean().optional(),
  archived: z.boolean().optional(),
  tags: noteTagsSchema.optional(),
});

export const restoreNoteVersionSchema = z.object({
  noteId: uuidSchema,
  versionId: uuidSchema,
  expectedRevision: z.coerce.number().int().min(1),
});

export const deleteVaultIdSchema = z.object({
  id: uuidSchema,
});

export const createNoteFolderSchema = z.object({
  name: z.string().trim().min(1, 'Folder name is required.').max(80),
  parentId: uuidSchema.nullable().optional(),
});

export const renameNoteFolderSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, 'Folder name is required.').max(80),
});
