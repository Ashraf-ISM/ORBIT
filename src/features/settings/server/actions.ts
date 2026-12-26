'use server';

import { cookies } from 'next/headers';
import { THEME_COOKIE_NAME } from '@/config/legal';
import { defineAction } from '@/lib/actions/define-action';
import { requireFreshAuthUser } from '@/lib/auth/session';
import { mapDatabaseError } from '@/lib/errors';
import { executeAccountDeletion } from '@/features/auth/server/account-deletion';
import {
  deleteAccountSchema,
  updateAppearanceSchema,
  updateDashboardLayoutSchema,
  updateNotificationPrefsSchema,
  updatePrivacySchema,
  updateProfileSchema,
} from '@/features/settings/schemas';
import type { Json } from '@/types/database';

export const updateProfileAction = defineAction({
  name: 'settings.updateProfile',
  schema: updateProfileSchema,
  rateLimit: { bucket: 'settings.write', max: 30, windowSec: 60 },
  revalidatePaths: ['/settings/profile', '/dashboard'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('profiles')
      .update({
        display_name: input.displayName,
        timezone: input.timezone,
        default_currency: input.defaultCurrency,
        locale: input.locale,
        week_start: input.weekStart,
      })
      .eq('id', ctx.user.id);

    if (error) throw mapDatabaseError(error);
    return { updated: true };
  },
});

export const updateAppearanceAction = defineAction({
  name: 'settings.updateAppearance',
  schema: updateAppearanceSchema,
  rateLimit: { bucket: 'settings.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/settings/appearance'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('user_settings')
      .update({ theme: input.theme })
      .eq('user_id', ctx.user.id);

    if (error) throw mapDatabaseError(error);

    const cookieStore = await cookies();
    cookieStore.set(THEME_COOKIE_NAME, input.theme, {
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
    });

    return { theme: input.theme };
  },
});

export const updatePrivacySettingsAction = defineAction({
  name: 'settings.updatePrivacy',
  schema: updatePrivacySchema,
  rateLimit: { bucket: 'settings.write', max: 30, windowSec: 60 },
  revalidatePaths: ['/settings/privacy'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('user_settings')
      .update({
        ai_access_finance: input.aiAccessFinance,
        ai_access_planner: input.aiAccessPlanner,
        ai_access_growth: input.aiAccessGrowth,
        ai_access_career: input.aiAccessCareer,
        ai_access_notes: input.aiAccessNotes,
        ai_access_documents: input.aiAccessDocuments,
        ai_access_journal: input.aiAccessJournal,
        ai_history_enabled: input.aiHistoryEnabled,
        analytics_consent: input.analyticsConsent,
        hide_journal_previews: input.hideJournalPreviews,
        include_journal_in_search: input.includeJournalInSearch,
      })
      .eq('user_id', ctx.user.id);

    if (error) throw mapDatabaseError(error);
    return { updated: true };
  },
});

export const deleteAccountAction = defineAction({
  name: 'settings.deleteAccount',
  schema: deleteAccountSchema,
  allowMissingConsent: true,
  rateLimit: { bucket: 'settings.delete', max: 3, windowSec: 3600 },
  handler: async ({ input }) => {
    const freshUser = await requireFreshAuthUser();
    await executeAccountDeletion({
      userId: freshUser.id,
      email: freshUser.email,
      password: input.password,
    });
    return { deleted: true };
  },
});

export const updateNotificationPrefsAction = defineAction({
  name: 'settings.updateNotificationPrefs',
  schema: updateNotificationPrefsSchema,
  rateLimit: { bucket: 'settings.write', max: 30, windowSec: 60 },
  revalidatePaths: ['/settings/notifications', '/notifications'],
  handler: async ({ input, ctx }) => {
    const payload: Json = {
      in_app: input.inApp,
      push: input.push,
      email: input.email,
      task_reminders: input.taskReminders,
      event_reminders: input.eventReminders,
      habit_reminders: input.habitReminders,
    };

    const { error } = await ctx.supabase
      .from('user_settings')
      .update({ notification_prefs: payload })
      .eq('user_id', ctx.user.id);

    if (error) throw mapDatabaseError(error);
    return { updated: true };
  },
});

export const updateDashboardLayoutAction = defineAction({
  name: 'settings.updateDashboardLayout',
  schema: updateDashboardLayoutSchema,
  rateLimit: { bucket: 'settings.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/dashboard'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('user_settings')
      .update({ dashboard_layout: input.widgets as unknown as Json })
      .eq('user_id', ctx.user.id);

    if (error) throw mapDatabaseError(error);
    return { updated: true };
  },
});
