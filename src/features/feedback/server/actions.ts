'use server';

import { z } from 'zod';
import { defineAction } from '@/lib/actions/define-action';
import { OrbitError } from '@/lib/errors';

const FEEDBACK_PATHS = ['/settings/feedback'];

const submitFeedbackSchema = z.object({
  category: z.enum(['bug', 'feature_idea', 'ux', 'performance', 'praise', 'other']),
  module: z.enum([
    'general',
    'dashboard',
    'finance',
    'planner',
    'growth',
    'vault',
    'career',
    'journal',
    'ai',
    'billing',
    'mobile',
  ]),
  rating: z.number().int().min(1).max(5).nullable().optional().default(null),
  title: z.string().trim().min(3, 'Please add a short title (at least 3 characters).').max(140),
  details: z.string().trim().max(4000).optional().default(''),
});

const deleteFeedbackSchema = z.object({
  id: z.string().uuid(),
});

export const submitFeedbackAction = defineAction({
  name: 'feedback.submit',
  schema: submitFeedbackSchema,
  rateLimit: { bucket: 'feedback.write', max: 10, windowSec: 3600 },
  revalidatePaths: FEEDBACK_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('user_feedback')
      .insert({
        user_id: ctx.user.id,
        category: input.category,
        module: input.module,
        rating: input.rating,
        title: input.title,
        details: input.details,
      })
      .select('id')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not submit feedback.');
    return { id: data.id };
  },
});

export const deleteFeedbackAction = defineAction({
  name: 'feedback.delete',
  schema: deleteFeedbackSchema,
  rateLimit: { bucket: 'feedback.write', max: 20, windowSec: 300 },
  revalidatePaths: FEEDBACK_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('user_feedback').delete().eq('id', input.id);
    if (error) throw error;
    return { ok: true };
  },
});
