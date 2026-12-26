import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { NotificationPrefsForm } from '@/features/settings/components/notification-prefs-form';

export const metadata: Metadata = {
  title: 'Notification Preferences',
};

export default async function SettingsNotificationsPage() {
  const ctx = await requireWorkspaceContext();
  const raw = (ctx.settings.notification_prefs ?? {}) as Record<string, unknown>;

  return (
    <NotificationPrefsForm
      initialValues={{
        inApp: raw.in_app !== false,
        push: raw.push === true,
        email: raw.email === true,
        taskReminders: raw.task_reminders !== false,
        eventReminders: raw.event_reminders !== false,
        habitReminders: raw.habit_reminders !== false,
      }}
    />
  );
}
