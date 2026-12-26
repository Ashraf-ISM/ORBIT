'use server';

import { defineAction } from '@/lib/actions/define-action';
import { OrbitError } from '@/lib/errors';
import {
  createNoteFolderSchema,
  createNoteSchema,
  deleteVaultIdSchema,
  renameNoteFolderSchema,
  restoreNoteVersionSchema,
  saveNoteSchema,
  updateNoteMetaSchema,
} from '@/features/vault/schemas';

const VAULT_PATHS = ['/vault', '/vault/notes', '/dashboard'];

export const createNoteAction = defineAction({
  name: 'vault.createNote',
  schema: createNoteSchema,
  rateLimit: { bucket: 'vault.write', max: 60, windowSec: 60 },
  revalidatePaths: VAULT_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('notes')
      .insert({
        user_id: ctx.user.id,
        title: input.title,
        content_md: input.contentMd,
        folder_id: input.folderId ?? null,
        tags: [...new Set(input.tags)],
      })
      .select('id')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not create note.');
    return { id: data.id };
  },
});

export interface SaveNoteResult {
  conflict: boolean;
  revision: number;
  updatedAt: string;
  serverNote?: {
    title: string;
    contentMd: string;
    revision: number;
    updatedAt: string;
  };
}

/**
 * Optimistic-concurrency note save (VLT-02 / R-16).
 * Updates only when `revision = expectedRevision`; otherwise returns `{ conflict: true, serverNote }`
 * so the editor presents a non-destructive conflict resolution dialog.
 */
export const saveNoteAction = defineAction({
  name: 'vault.saveNote',
  schema: saveNoteSchema,
  rateLimit: { bucket: 'notes.save', max: 120, windowSec: 60 },
  revalidatePaths: VAULT_PATHS,
  handler: async ({ input, ctx }): Promise<SaveNoteResult> => {
    const patch: {
      title: string;
      content_md: string;
      revision: number;
      tags?: string[];
    } = {
      title: input.title,
      content_md: input.contentMd,
      revision: input.expectedRevision + 1,
    };
    if (input.tags !== undefined) {
      patch.tags = [...new Set(input.tags)];
    }

    const { data: updated, error } = await ctx.supabase
      .from('notes')
      .update(patch)
      .eq('id', input.id)
      .eq('revision', input.expectedRevision)
      .select('id, revision, updated_at')
      .maybeSingle();

    if (error) throw error;

    if (updated) {
      return {
        conflict: false,
        revision: updated.revision,
        updatedAt: updated.updated_at,
      };
    }

    // Either note does not exist or revision diverged (edited in another tab/device).
    const { data: current } = await ctx.supabase
      .from('notes')
      .select('title, content_md, revision, updated_at')
      .eq('id', input.id)
      .maybeSingle();

    if (!current) {
      throw new OrbitError('NOT_FOUND', 'Note not found.');
    }

    return {
      conflict: true,
      revision: current.revision,
      updatedAt: current.updated_at,
      serverNote: {
        title: current.title,
        contentMd: current.content_md,
        revision: current.revision,
        updatedAt: current.updated_at,
      },
    };
  },
});

export const updateNoteMetaAction = defineAction({
  name: 'vault.updateNoteMeta',
  schema: updateNoteMetaSchema,
  rateLimit: { bucket: 'vault.write', max: 90, windowSec: 60 },
  revalidatePaths: VAULT_PATHS,
  handler: async ({ input, ctx }) => {
    const patch: {
      folder_id?: string | null;
      is_pinned?: boolean;
      is_favorite?: boolean;
      archived_at?: string | null;
      tags?: string[];
    } = {};

    if (input.folderId !== undefined) patch.folder_id = input.folderId;
    if (input.isPinned !== undefined) patch.is_pinned = input.isPinned;
    if (input.isFavorite !== undefined) patch.is_favorite = input.isFavorite;
    if (input.archived !== undefined) patch.archived_at = input.archived ? ctx.now.toISOString() : null;
    if (input.tags !== undefined) patch.tags = [...new Set(input.tags)];

    const { data, error } = await ctx.supabase
      .from('notes')
      .update(patch)
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Note not found.');
    return { id: data.id };
  },
});

export const deleteNoteAction = defineAction({
  name: 'vault.deleteNote',
  schema: deleteVaultIdSchema,
  rateLimit: { bucket: 'vault.write', max: 60, windowSec: 60 },
  revalidatePaths: VAULT_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('notes')
      .delete()
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Note not found.');
    return { deleted: true };
  },
});

export const restoreNoteVersionAction = defineAction({
  name: 'vault.restoreNoteVersion',
  schema: restoreNoteVersionSchema,
  rateLimit: { bucket: 'vault.write', max: 30, windowSec: 60 },
  revalidatePaths: VAULT_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: version } = await ctx.supabase
      .from('note_versions')
      .select('title, content_md')
      .eq('id', input.versionId)
      .eq('note_id', input.noteId)
      .maybeSingle();

    if (!version) throw new OrbitError('NOT_FOUND', 'Version snapshot not found.');

    const { data: updated, error } = await ctx.supabase
      .from('notes')
      .update({
        title: version.title,
        content_md: version.content_md,
        revision: input.expectedRevision + 1,
      })
      .eq('id', input.noteId)
      .eq('revision', input.expectedRevision)
      .select('id, revision, title, content_md, updated_at')
      .maybeSingle();

    if (error) throw error;
    if (!updated) throw new OrbitError('CONFLICT', 'This note was updated elsewhere. Reload before restoring.');
    return updated;
  },
});

export const createNoteFolderAction = defineAction({
  name: 'vault.createNoteFolder',
  schema: createNoteFolderSchema,
  rateLimit: { bucket: 'vault.write', max: 60, windowSec: 60 },
  revalidatePaths: VAULT_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('note_folders')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        parent_id: input.parentId ?? null,
      })
      .select('id')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not create folder.');
    return { id: data.id };
  },
});

export const renameNoteFolderAction = defineAction({
  name: 'vault.renameNoteFolder',
  schema: renameNoteFolderSchema,
  rateLimit: { bucket: 'vault.write', max: 60, windowSec: 60 },
  revalidatePaths: VAULT_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('note_folders')
      .update({ name: input.name })
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Folder not found.');
    return { id: data.id };
  },
});

export const deleteNoteFolderAction = defineAction({
  name: 'vault.deleteNoteFolder',
  schema: deleteVaultIdSchema,
  rateLimit: { bucket: 'vault.write', max: 30, windowSec: 60 },
  revalidatePaths: VAULT_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('note_folders')
      .delete()
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Folder not found.');
    return { deleted: true };
  },
});
