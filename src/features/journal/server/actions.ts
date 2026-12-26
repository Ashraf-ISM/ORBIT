'use server';

import { revalidatePath } from 'next/cache';
import { defineAction } from '@/lib/actions/define-action';
import { OrbitError } from '@/lib/errors';
import {
  createJournalEntrySchema,
  deleteJournalEntrySchema,
  saveJournalEntrySchema,
  toggleJournalFavoriteSchema,
} from '@/features/journal/schemas';

const JOURNAL_PATHS = ['/journal', '/journal/calendar', '/dashboard'];

export const createJournalEntryAction = defineAction({
  name: 'journal.createEntry',
  schema: createJournalEntrySchema,
  rateLimit: { bucket: 'journal.write', max: 60, windowSec: 60 },
  revalidatePaths: JOURNAL_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('journal_entries')
      .insert({
        user_id: ctx.user.id,
        entry_date: input.entryDate,
        title: input.title,
        content_md: input.contentMd,
        mood: input.mood ?? null,
        tags: input.tags,
      })
      .select('id')
      .single();
    if (error) throw error;
    return data;
  },
});

export const saveJournalEntryAction = defineAction({
  name: 'journal.saveEntry',
  schema: saveJournalEntrySchema,
  rateLimit: { bucket: 'journal.save', max: 120, windowSec: 60 },
  revalidatePaths: JOURNAL_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: updated, error } = await ctx.supabase
      .from('journal_entries')
      .update({
        entry_date: input.entryDate,
        title: input.title,
        content_md: input.contentMd,
        mood: input.mood ?? null,
        tags: input.tags,
        revision: input.expectedRevision + 1,
      })
      .eq('id', input.id)
      .eq('revision', input.expectedRevision)
      .select('id, revision, updated_at')
      .maybeSingle();

    if (error) throw error;

    if (!updated) {
      const { data: latest } = await ctx.supabase
        .from('journal_entries')
        .select('id, revision, title, content_md, entry_date, mood, tags, updated_at')
        .eq('id', input.id)
        .maybeSingle();

      if (!latest) {
        throw new OrbitError('NOT_FOUND', 'Journal entry not found.');
      }

      return {
        conflict: true as const,
        serverEntry: latest,
      };
    }

    revalidatePath(`/journal/${input.id}`);
    return {
      conflict: false as const,
      revision: updated.revision,
      updatedAt: updated.updated_at,
    };
  },
});

export const toggleJournalFavoriteAction = defineAction({
  name: 'journal.toggleFavorite',
  schema: toggleJournalFavoriteSchema,
  rateLimit: { bucket: 'journal.write', max: 60, windowSec: 60 },
  revalidatePaths: JOURNAL_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('journal_entries')
      .update({ is_favorite: input.isFavorite })
      .eq('id', input.id);
    if (error) throw error;
    revalidatePath(`/journal/${input.id}`);
    return { isFavorite: input.isFavorite };
  },
});

export const deleteJournalEntryAction = defineAction({
  name: 'journal.deleteEntry',
  schema: deleteJournalEntrySchema,
  rateLimit: { bucket: 'journal.write', max: 30, windowSec: 60 },
  revalidatePaths: JOURNAL_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('journal_entries').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});
