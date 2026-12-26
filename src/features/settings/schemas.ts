import { z } from 'zod';
import { isValidTimeZone } from '@/lib/dates';

export const updateProfileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, 'Display name is required.')
    .max(80, 'Display name must be 80 characters or fewer.'),
  timezone: z.string().refine(isValidTimeZone, 'Enter a valid IANA time zone (e.g. Asia/Kolkata).'),
  defaultCurrency: z.string().regex(/^[A-Z]{3}$/, 'Select a valid 3-letter ISO currency code.'),
  locale: z.string().min(2).max(20),
  weekStart: z.coerce.number().int().min(1).max(7),
});

export const updateAppearanceSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']),
});

export const updatePrivacySchema = z.object({
  aiAccessFinance: z.boolean(),
  aiAccessPlanner: z.boolean(),
  aiAccessGrowth: z.boolean(),
  aiAccessCareer: z.boolean(),
  aiAccessNotes: z.boolean(),
  aiAccessDocuments: z.boolean(),
  aiAccessJournal: z.boolean(),
  aiHistoryEnabled: z.boolean(),
  analyticsConsent: z.boolean(),
  hideJournalPreviews: z.boolean(),
  includeJournalInSearch: z.boolean(),
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Enter your current password to confirm.'),
  confirmation: z.literal('DELETE', {
    error: 'Type DELETE in capital letters to confirm account deletion.',
  }),
});

export const updateNotificationPrefsSchema = z.object({
  inApp: z.boolean(),
  push: z.boolean(),
  email: z.boolean(),
  taskReminders: z.boolean(),
  eventReminders: z.boolean(),
  habitReminders: z.boolean(),
});

export const updateDashboardLayoutSchema = z.object({
  widgets: z
    .array(
      z.object({
        widget: z.enum([
          'today_tasks',
          'habits_today',
          'upcoming_events',
          'active_goals',
          'recent_notes',
          'weekly_insights',
          'finance_preview',
          'career_progress',
          'recent_journal',
        ]),
        visible: z.boolean(),
        order: z.number().int().min(0).max(50),
      }),
    )
    .max(20),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpdateAppearanceInput = z.infer<typeof updateAppearanceSchema>;
export type UpdatePrivacyInput = z.infer<typeof updatePrivacySchema>;
export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
export type UpdateNotificationPrefsInput = z.infer<typeof updateNotificationPrefsSchema>;
export type UpdateDashboardLayoutInput = z.infer<typeof updateDashboardLayoutSchema>;
