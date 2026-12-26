'use server';

import { z } from 'zod';
import { defineAction } from '@/lib/actions/define-action';
import { OrbitError } from '@/lib/errors';

const notificationIdSchema = z.object({
  id: z.string().uuid(),
});

const emptySchema = z.object({});

const NOTIF_PATHS = ['/notifications', '/dashboard', '/planner'];

export const markNotificationReadAction = defineAction({
  name: 'notifications.markRead',
  schema: notificationIdSchema,
  rateLimit: { bucket: 'notifications.write', max: 120, windowSec: 60 },
  revalidatePaths: NOTIF_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('notifications')
      .update({ read_at: ctx.now.toISOString() })
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Notification not found.');
    return { id: data.id };
  },
});

export const markAllNotificationsReadAction = defineAction({
  name: 'notifications.markAllRead',
  schema: emptySchema,
  rateLimit: { bucket: 'notifications.write', max: 30, windowSec: 60 },
  revalidatePaths: NOTIF_PATHS,
  handler: async ({ ctx }) => {
    const { error } = await ctx.supabase
      .from('notifications')
      .update({ read_at: ctx.now.toISOString() })
      .is('read_at', null);

    if (error) throw error;
    return { ok: true };
  },
});

export const deleteNotificationAction = defineAction({
  name: 'notifications.delete',
  schema: notificationIdSchema,
  rateLimit: { bucket: 'notifications.write', max: 60, windowSec: 60 },
  revalidatePaths: NOTIF_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('notifications')
      .delete()
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Notification not found.');
    return { deleted: true };
  },
});
