'use client';

import * as React from 'react';
import Link from 'next/link';
import { Bell, Check, CheckCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { NotificationRow } from '@/features/notifications/server/queries';
import {
  deleteNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from '@/features/notifications/server/actions';
import { cn } from '@/lib/utils/cn';

export function NotificationBell({
  initialItems,
  initialUnreadCount,
}: {
  initialItems: NotificationRow[];
  initialUnreadCount: number;
}) {
  const [open, setOpen] = React.useState(false);
  const [localReadIds, setLocalReadIds] = React.useState<Set<string>>(() => new Set());
  const [localDeletedIds, setLocalDeletedIds] = React.useState<Set<string>>(() => new Set());
  const [markedAllAt, setMarkedAllAt] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const items = React.useMemo(
    () =>
      initialItems
        .filter((n) => !localDeletedIds.has(n.id))
        .map((n) => ({
          ...n,
          read_at: n.read_at ?? (markedAllAt || (localReadIds.has(n.id) ? 'local' : null)),
        })),
    [initialItems, localDeletedIds, localReadIds, markedAllAt],
  );

  const localDeltaRead = initialItems.filter(
    (n) => n.read_at === null && (localReadIds.has(n.id) || localDeletedIds.has(n.id)),
  ).length;
  const unreadCount = markedAllAt ? 0 : Math.max(0, initialUnreadCount - localDeltaRead);

  React.useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleMarkRead = async (id: string) => {
    const res = await markNotificationReadAction({ id });
    if (res.ok) {
      setLocalReadIds((prev) => new Set(prev).add(id));
    } else {
      toast.error(res.error.message);
    }
  };

  const handleMarkAll = async () => {
    setBusy(true);
    const res = await markAllNotificationsReadAction({});
    setBusy(false);
    if (res.ok) {
      setMarkedAllAt(new Date().toISOString());
      toast.success('All notifications marked read.');
    } else {
      toast.error(res.error.message);
    }
  };

  const handleDelete = async (id: string) => {
    const res = await deleteNotificationAction({ id });
    if (res.ok) {
      setLocalDeletedIds((prev) => new Set(prev).add(id));
    } else {
      toast.error(res.error.message);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={
          unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
        }
        aria-expanded={open}
        aria-controls="orbit-notifications-popover"
        onClick={() => setOpen((v) => !v)}
        className="relative h-9 w-9 min-h-9 min-w-9"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[0.625rem] font-semibold tabular-nums text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : null}
      </Button>

      {open ? (
        <div
          id="orbit-notifications-popover"
          role="region"
          aria-label="Recent notifications"
          className="absolute right-0 z-50 mt-2 w-[min(92vw,22rem)] rounded-[14px] border border-border bg-surface-raised shadow-[var(--shadow-3)]"
        >
          <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
            <span className="text-[0.875rem] font-semibold text-text-primary">Notifications</span>
            {unreadCount > 0 ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleMarkAll()}
                className="inline-flex cursor-pointer items-center gap-1 text-[0.75rem] font-medium text-primary hover:underline disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Mark all read
              </button>
            ) : null}
          </div>

          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-[0.8125rem] text-text-secondary">
                No notifications yet. Reminders and habit check-ins appear here.
              </p>
            ) : (
              <ul className="divide-y divide-border/70">
                {items.map((item) => {
                  const unread = item.read_at === null;
                  return (
                    <li
                      key={item.id}
                      className={cn(
                        'flex items-start gap-2.5 px-3.5 py-2.5',
                        unread && 'bg-primary-soft/35',
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        {item.link_path ? (
                          <Link
                            href={item.link_path}
                            onClick={() => {
                              if (unread) void handleMarkRead(item.id);
                              setOpen(false);
                            }}
                            className="block text-[0.8125rem] font-medium text-text-primary hover:text-primary"
                          >
                            {item.title}
                          </Link>
                        ) : (
                          <p className="text-[0.8125rem] font-medium text-text-primary">
                            {item.title}
                          </p>
                        )}
                        {item.body ? (
                          <p className="mt-0.5 text-[0.75rem] text-text-secondary">{item.body}</p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {unread ? (
                          <button
                            type="button"
                            aria-label="Mark as read"
                            onClick={() => void handleMarkRead(item.id)}
                            className="cursor-pointer rounded p-1 text-text-secondary hover:bg-surface-sunken hover:text-primary"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          aria-label="Delete notification"
                          onClick={() => void handleDelete(item.id)}
                          className="cursor-pointer rounded p-1 text-text-secondary hover:bg-surface-sunken hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border px-3.5 py-2 text-[0.75rem]">
            <Link
              href="/notifications"
              onClick={() => setOpen(false)}
              className="font-medium text-primary hover:underline"
            >
              View all history
            </Link>
            <Link
              href="/settings/notifications"
              onClick={() => setOpen(false)}
              className="text-text-secondary hover:text-text-primary"
            >
              Preferences
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
