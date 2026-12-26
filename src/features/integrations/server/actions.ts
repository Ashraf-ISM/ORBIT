'use server';

import crypto from 'node:crypto';
import { z } from 'zod';
import { defineAction } from '@/lib/actions/define-action';
import { getPublicEnv } from '@/lib/env';
import { OrbitError } from '@/lib/errors';
import { parseIcsEvents } from '@/features/planner/domain/ics';

const INTEGRATIONS_PATHS = [
  '/settings/integrations',
  '/planner/calendar',
  '/finance',
  '/finance/accounts',
  '/finance/analytics',
  '/dashboard',
];

const generateFeedSchema = z.object({
  includeTasks: z.boolean().optional().default(true),
  includeInterviews: z.boolean().optional().default(true),
});

const updateFeedSchema = z.object({
  includeTasks: z.boolean(),
  includeInterviews: z.boolean(),
  isEnabled: z.boolean(),
});

const revokeFeedSchema = z.object({}).optional().default({});

const importIcsSchema = z.object({
  icsContent: z.string().min(20, 'Please provide a valid .ics calendar file.').max(512_000),
});

const upsertFxSchema = z
  .object({
    baseCurrency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Use a 3-letter ISO currency code (e.g. USD).'),
    quoteCurrency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Use a 3-letter ISO currency code (e.g. INR).'),
    rate: z
      .string()
      .trim()
      .regex(/^\d+(\.\d{1,6})?$/, 'Enter a positive numeric rate (up to 6 decimal places).')
      .refine((v) => Number(v) > 0, 'Rate must be greater than zero.'),
    effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    sourceNote: z.string().trim().max(160).optional().default('Manual user rate'),
  })
  .refine((v) => v.baseCurrency !== v.quoteCurrency, {
    message: 'Base and quote currencies must differ.',
    path: ['quoteCurrency'],
  });

const deleteFxSchema = z.object({
  id: z.string().uuid(),
});

export const generateCalendarFeedTokenAction = defineAction({
  name: 'integrations.generateCalendarFeedToken',
  schema: generateFeedSchema,
  rateLimit: { bucket: 'integrations.calendar', max: 15, windowSec: 300 },
  revalidatePaths: INTEGRATIONS_PATHS,
  handler: async ({ input, ctx }) => {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

    const { error } = await ctx.supabase.from('calendar_feed_tokens').upsert(
      {
        user_id: ctx.user.id,
        token_hash: tokenHash,
        include_tasks: input.includeTasks,
        include_interviews: input.includeInterviews,
        is_enabled: true,
      },
      { onConflict: 'user_id' },
    );

    if (error) throw error;

    const { NEXT_PUBLIC_SITE_URL } = getPublicEnv();
    const base = NEXT_PUBLIC_SITE_URL.replace(/\/+$/, '');
    return {
      feedUrl: `${base}/api/calendar/ics?token=${rawToken}`,
    };
  },
});

export const updateCalendarFeedOptionsAction = defineAction({
  name: 'integrations.updateCalendarFeedOptions',
  schema: updateFeedSchema,
  rateLimit: { bucket: 'integrations.calendar', max: 30, windowSec: 300 },
  revalidatePaths: INTEGRATIONS_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('calendar_feed_tokens')
      .update({
        include_tasks: input.includeTasks,
        include_interviews: input.includeInterviews,
        is_enabled: input.isEnabled,
      })
      .eq('user_id', ctx.user.id);
    if (error) throw error;
    return { ok: true };
  },
});

export const revokeCalendarFeedTokenAction = defineAction({
  name: 'integrations.revokeCalendarFeedToken',
  schema: revokeFeedSchema,
  rateLimit: { bucket: 'integrations.calendar', max: 15, windowSec: 300 },
  revalidatePaths: INTEGRATIONS_PATHS,
  handler: async ({ ctx }) => {
    const { error } = await ctx.supabase
      .from('calendar_feed_tokens')
      .delete()
      .eq('user_id', ctx.user.id);
    if (error) throw error;
    return { ok: true };
  },
});

export const importIcsEventsAction = defineAction({
  name: 'integrations.importIcsEvents',
  schema: importIcsSchema,
  rateLimit: { bucket: 'integrations.ics_import', max: 10, windowSec: 300 },
  revalidatePaths: INTEGRATIONS_PATHS,
  handler: async ({ input, ctx }) => {
    const parsed = parseIcsEvents(input.icsContent);
    if (parsed.length === 0) {
      throw new OrbitError(
        'VALIDATION',
        'No valid calendar events (VEVENT blocks) were found in that .ics file.',
      );
    }

    const tz = ctx.profile.timezone || 'Asia/Kolkata';
    const rows = parsed.map((ev) => ({
      user_id: ctx.user.id,
      title: ev.title,
      description: ev.description,
      location: ev.location,
      all_day: ev.allDay,
      start_date: ev.allDay ? ev.startDate : null,
      end_date: ev.allDay ? ev.endDate : null,
      start_at: ev.allDay ? null : ev.startAtIso,
      end_at: ev.allDay ? null : ev.endAtIso,
      timezone: tz,
    }));

    const { error } = await ctx.supabase.from('calendar_events').insert(rows);
    if (error) throw error;

    return { importedCount: rows.length };
  },
});

export const upsertFxRateAction = defineAction({
  name: 'integrations.upsertFxRate',
  schema: upsertFxSchema,
  rateLimit: { bucket: 'finance.fx', max: 40, windowSec: 300 },
  revalidatePaths: INTEGRATIONS_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('fx_rates').upsert(
      {
        user_id: ctx.user.id,
        base_currency: input.baseCurrency,
        quote_currency: input.quoteCurrency,
        rate: input.rate,
        effective_date: input.effectiveDate,
        source_note: input.sourceNote || 'Manual user rate',
      },
      { onConflict: 'user_id,base_currency,quote_currency' },
    );
    if (error) throw error;
    return { ok: true };
  },
});

export const deleteFxRateAction = defineAction({
  name: 'integrations.deleteFxRate',
  schema: deleteFxSchema,
  rateLimit: { bucket: 'finance.fx', max: 40, windowSec: 300 },
  revalidatePaths: INTEGRATIONS_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('fx_rates').delete().eq('id', input.id);
    if (error) throw error;
    return { ok: true };
  },
});
