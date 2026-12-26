import { AppShell } from '@/components/layout/app-shell';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/entitlements';
import {
  getUnreadNotificationCount,
  listNotifications,
  type NotificationRow,
} from '@/features/notifications/server/queries';

const PLAN_LABELS: Record<string, string> = {
  free: 'Free',
  plus: 'Plus',
  pro: 'Pro',
};

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireWorkspaceContext();

  let planName = 'Free';
  let notifications: NotificationRow[] = [];
  let unreadNotificationsCount = 0;

  try {
    const [ent, notifRows, unreadCount] = await Promise.all([
      getEntitlements(),
      listNotifications(8),
      getUnreadNotificationCount(),
    ]);
    planName = PLAN_LABELS[ent.planId] ?? 'Free';
    notifications = notifRows;
    unreadNotificationsCount = unreadCount;
  } catch {
    planName = 'Free';
  }

  return (
    <AppShell
      user={{
        displayName: ctx.profile.display_name,
        email: ctx.user.email,
        planName,
      }}
      notifications={notifications}
      unreadNotificationsCount={unreadNotificationsCount}
    >
      {children}
    </AppShell>
  );
}
