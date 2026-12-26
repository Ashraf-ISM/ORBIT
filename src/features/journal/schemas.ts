import { z } from 'zod';
import { isValidLocalDate } from '@/lib/dates';

const uuidSchema = z.string().uuid('Invalid identifier.');
const localDateSchema = z
  .string()
  .trim()
  .refine((v) => isValidLocalDate(v), 'Enter a valid date (YYYY-MM-DD).');

export const MOOD_VALUES = ['low', 'uneasy', 'steady', 'good', 'energized'] as const;

export const journalTagsSchema = z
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

export const createJournalEntrySchema = z.object({
  entryDate: localDateSchema,
  title: z.string().trim().max(200).default(''),
  contentMd: z.string().max(1_000_000).default(''),
  mood: z.enum(MOOD_VALUES).optional().nullable(),
  tags: journalTagsSchema.default([]),
});

export const saveJournalEntrySchema = z.object({
  id: uuidSchema,
  expectedRevision: z.number().int().min(1),
  entryDate: localDateSchema,
  title: z.string().trim().max(200),
  contentMd: z.string().max(1_000_000),
  mood: z.enum(MOOD_VALUES).optional().nullable(),
  tags: journalTagsSchema.default([]),
});

export const toggleJournalFavoriteSchema = z.object({
  id: uuidSchema,
  isFavorite: z.boolean(),
});

export const deleteJournalEntrySchema = z.object({
  id: uuidSchema,
});
