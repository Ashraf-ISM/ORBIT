import type { Metadata } from 'next';
import Link from 'next/link';
import { Settings } from 'lucide-react';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { PageHeader } from '@/components/shared/page-header';
import { buttonVariants } from '@/components/ui/button';
import { listNotifications } from '@/features/notifications/server/queries';
import { NotificationsHistory } from '@/features/notifications/components/notifications-history';

export const metadata: Metadata = {
  title: 'Notifications',
};

export default async function NotificationsPage() {
  await requireWorkspaceContext();
  const items = await listNotifications(50);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="In-app history of task reminders, calendar alerts, and daily habit nudges."
        actions={
          <Link
            href="/settings/notifications"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            Preferences
          </Link>
        }
      />
      <NotificationsHistory initialItems={items} />
    </div>
  );
}
