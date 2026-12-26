'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bell, Check, CheckCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/shared/empty-state';
import type { NotificationRow } from '@/features/notifications/server/queries';
import {
  deleteNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from '@/features/notifications/server/actions';
import { cn } from '@/lib/utils/cn';

export function NotificationsHistory({ initialItems }: { initialItems: NotificationRow[] }) {
  const [items, setItems] = React.useState(initialItems);
  const [busy, setBusy] = React.useState(false);

  const unreadCount = items.filter((n) => n.read_at === null).length;

  const markRead = async (id: string) => {
    const res = await markNotificationReadAction({ id });
    if (res.ok) {
      setItems((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)),
      );
    } else {
      toast.error(res.error.message);
    }
  };

  const markAll = async () => {
    setBusy(true);
    const res = await markAllNotificationsReadAction({});
    setBusy(false);
    if (res.ok) {
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? nowIso })));
      toast.success('All notifications marked read.');
    } else {
      toast.error(res.error.message);
    }
  };

  const remove = async (id: string) => {
    const res = await deleteNotificationAction({ id });
    if (res.ok) {
      setItems((prev) => prev.filter((n) => n.id !== id));
      toast.success('Notification removed.');
    } else {
      toast.error(res.error.message);
    }
  };

  if (items.length === 0) {
    return (
      <EmptyState
        icon={<Bell className="h-5 w-5" />}
        title="You're all caught up"
        description="Task reminders, calendar alerts, and daily habit check-ins will show up here when triggered."
        action={
          <Link
            href="/settings/notifications"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            Configure preferences
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[0.875rem] text-text-secondary">
          {unreadCount > 0 ? `${unreadCount} unread` : 'All read'} · {items.length} total
        </p>
        {unreadCount > 0 ? (
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => void markAll()}>
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            Mark all read
          </Button>
        ) : null}
      </div>

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {items.map((item) => {
            const unread = item.read_at === null;
            return (
              <div
                key={item.id}
                className={cn(
                  'flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between',
                  unread && 'bg-primary-soft/30',
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={unread ? 'primary' : 'default'}>
                      {item.kind.replace(/_/g, ' ')}
                    </Badge>
                    <span className="text-[0.75rem] text-text-tertiary">
                      {new Date(item.created_at).toLocaleString()}
                    </span>
                  </div>
                  {item.link_path ? (
                    <Link
                      href={item.link_path}
                      onClick={() => {
                        if (unread) void markRead(item.id);
                      }}
                      className="block text-[0.9375rem] font-medium text-text-primary hover:text-primary"
                    >
                      {item.title}
                    </Link>
                  ) : (
                    <p className="text-[0.9375rem] font-medium text-text-primary">{item.title}</p>
                  )}
                  {item.body ? (
                    <p className="text-[0.8125rem] text-text-secondary">{item.body}</p>
                  ) : null}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {unread ? (
                    <Button variant="secondary" size="sm" onClick={() => void markRead(item.id)}>
                      <Check className="h-4 w-4" aria-hidden="true" />
                      Mark read
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Delete notification ${item.title}`}
                    onClick={() => void remove(item.id)}
                  >
                    <Trash2 className="h-4 w-4 text-text-secondary hover:text-danger" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
