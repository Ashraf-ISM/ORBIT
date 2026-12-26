'use server';

import { revalidatePath } from 'next/cache';
import { defineAction } from '@/lib/actions/define-action';
import {
  attachDocumentSchema,
  createDocumentFolderSchema,
  deleteDocumentFolderSchema,
  deleteDocumentSchema,
  detachDocumentSchema,
  finalizeDocumentUploadSchema,
  renameDocumentFolderSchema,
  requestDocumentUploadSchema,
  updateDocumentSchema,
} from '@/features/vault/documents-schemas';
import {
  deleteDocumentService,
  finalizeDocumentUploadService,
  requestDocumentUploadService,
} from '@/features/vault/server/storage';

const DOC_REVALIDATE_PATHS = ['/vault/documents', '/career', '/settings/data'];

export const createDocumentFolderAction = defineAction({
  name: 'vault.createDocumentFolder',
  schema: createDocumentFolderSchema,
  rateLimit: { bucket: 'vault.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/vault/documents'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('document_folders')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        parent_id: input.parentId ?? null,
      })
      .select('id, name')
      .single();
    if (error) throw error;
    return data;
  },
});

export const renameDocumentFolderAction = defineAction({
  name: 'vault.renameDocumentFolder',
  schema: renameDocumentFolderSchema,
  rateLimit: { bucket: 'vault.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/vault/documents'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('document_folders')
      .update({ name: input.name })
      .eq('id', input.id)
      .select('id')
      .single();
    if (error) throw error;
    return data;
  },
});

export const deleteDocumentFolderAction = defineAction({
  name: 'vault.deleteDocumentFolder',
  schema: deleteDocumentFolderSchema,
  rateLimit: { bucket: 'vault.write', max: 30, windowSec: 60 },
  revalidatePaths: ['/vault/documents'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('document_folders').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

export const requestDocumentUploadAction = defineAction({
  name: 'vault.requestUpload',
  schema: requestDocumentUploadSchema,
  rateLimit: { bucket: 'vault.upload', max: 20, windowSec: 60 },
  handler: async ({ input, ctx }) => {
    return requestDocumentUploadService(ctx.user.id, {
      name: input.name,
      sizeBytes: input.sizeBytes,
      mimeType: input.mimeType,
      folderId: input.folderId ?? null,
      kind: input.kind,
    });
  },
});

export const finalizeDocumentUploadAction = defineAction({
  name: 'vault.finalizeUpload',
  schema: finalizeDocumentUploadSchema,
  rateLimit: { bucket: 'vault.upload', max: 30, windowSec: 60 },
  revalidatePaths: DOC_REVALIDATE_PATHS,
  handler: async ({ input, ctx }) => {
    return finalizeDocumentUploadService(ctx.user.id, input.documentId);
  },
});

export const updateDocumentAction = defineAction({
  name: 'vault.updateDocument',
  schema: updateDocumentSchema,
  rateLimit: { bucket: 'vault.write', max: 60, windowSec: 60 },
  revalidatePaths: DOC_REVALIDATE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('documents')
      .update({
        name: input.name,
        kind: input.kind,
        folder_id: input.folderId ?? null,
        tags: input.tags,
      })
      .eq('id', input.id)
      .select('id')
      .single();
    if (error) throw error;
    revalidatePath(`/vault/documents/${input.id}`);
    return data;
  },
});

export const deleteDocumentAction = defineAction({
  name: 'vault.deleteDocument',
  schema: deleteDocumentSchema,
  rateLimit: { bucket: 'vault.write', max: 30, windowSec: 60 },
  revalidatePaths: DOC_REVALIDATE_PATHS,
  handler: async ({ input, ctx }) => {
    await deleteDocumentService(ctx.user.id, input.id);
    return { id: input.id };
  },
});

export const attachDocumentAction = defineAction({
  name: 'vault.attachDocument',
  schema: attachDocumentSchema,
  rateLimit: { bucket: 'vault.write', max: 60, windowSec: 60 },
  handler: async ({ input, ctx }) => {
    if (input.target === 'transaction') {
      const { error } = await ctx.supabase.from('transaction_attachments').insert({
        user_id: ctx.user.id,
        transaction_id: input.targetId,
        document_id: input.documentId,
      });
      if (error && error.code !== '23505') throw error;
      revalidatePath(`/finance/transactions/${input.targetId}`);
    } else {
      const { error } = await ctx.supabase.from('project_attachments').insert({
        user_id: ctx.user.id,
        project_id: input.targetId,
        document_id: input.documentId,
      });
      if (error && error.code !== '23505') throw error;
      revalidatePath(`/career/projects/${input.targetId}`);
    }
    return { attached: true };
  },
});

export const detachDocumentAction = defineAction({
  name: 'vault.detachDocument',
  schema: detachDocumentSchema,
  rateLimit: { bucket: 'vault.write', max: 60, windowSec: 60 },
  handler: async ({ input, ctx }) => {
    if (input.target === 'transaction') {
      const { error } = await ctx.supabase
        .from('transaction_attachments')
        .delete()
        .eq('transaction_id', input.targetId)
        .eq('document_id', input.documentId);
      if (error) throw error;
      revalidatePath(`/finance/transactions/${input.targetId}`);
    } else {
      const { error } = await ctx.supabase
        .from('project_attachments')
        .delete()
        .eq('project_id', input.targetId)
        .eq('document_id', input.documentId);
      if (error) throw error;
      revalidatePath(`/career/projects/${input.targetId}`);
    }
    return { detached: true };
  },
});
