'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CloudUpload, RefreshCw, Trash2, WifiOff } from 'lucide-react';
import { toast } from 'sonner';
import { createTaskAction } from '@/features/planner/server/actions';
import { createNoteAction } from '@/features/vault/server/actions';
import {
  listOfflineQueue,
  removeOfflineQueueItem,
  subscribeOfflineQueue,
  updateOfflineQueueItem,
} from '@/lib/offline/indexeddb';
import {
  partitionQueueForSync,
  summarizeOfflineQueue,
  type OfflineQueueItem,
} from '@/lib/offline/sync-logic';

function subscribeOnlineStatus(callback: () => void): () => void {
  window.addEventListener('online', callback);
  window.addEventListener('offline', callback);
  return () => {
    window.removeEventListener('online', callback);
    window.removeEventListener('offline', callback);
  };
}

function getOnlineSnapshot(): boolean {
  return navigator.onLine;
}

function getServerOnlineSnapshot(): boolean {
  return true;
}

/**
 * Registers the static-only PWA service worker (ADR-09), displays explicit offline status,
 * and automatically syncs queued Quick-Add Tasks & Notes (SET-06) when connectivity returns.
 */
export function OfflineBanner() {
  const router = useRouter();
  const isOnline = React.useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    getServerOnlineSnapshot,
  );

  const [queue, setQueue] = React.useState<OfflineQueueItem[]>([]);
  const [syncing, setSyncing] = React.useState(false);
  const syncingRef = React.useRef(false);
  const prevOnlineRef = React.useRef<boolean | null>(null);
  const didInitialSyncRef = React.useRef(false);

  const refreshQueue = React.useCallback(async () => {
    const items = await listOfflineQueue();
    setQueue(items);
    return items;
  }, []);

  const syncPendingItems = React.useCallback(
    async (includeQuarantined = false) => {
      if (syncingRef.current || typeof navigator === 'undefined' || !navigator.onLine) return;
      const current = await listOfflineQueue();
      const { retryable, quarantined } = partitionQueueForSync(current);
      const targets = includeQuarantined ? [...retryable, ...quarantined] : retryable;
      if (targets.length === 0) return;

      syncingRef.current = true;
      setSyncing(true);
      let syncedCount = 0;
      let failedCount = 0;

      try {
        for (const item of targets) {
          if (!navigator.onLine) break;
          try {
            if (item.kind === 'task') {
              const res = await createTaskAction({
                clientId: item.id,
                title: item.payload.title,
                description: item.payload.description,
                priority: item.payload.priority,
                dueDate: item.payload.dueDate,
                scheduledDate: item.payload.scheduledDate,
              });
              if (res.ok) {
                await removeOfflineQueueItem(item.id);
                syncedCount += 1;
              } else if (res.error.code === 'UNAUTHENTICATED') {
                toast.error('Please sign in to sync your queued offline items.');
                break;
              } else {
                await updateOfflineQueueItem({
                  ...item,
                  attempts: item.attempts + 1,
                  lastError: res.error.message,
                });
                failedCount += 1;
              }
            } else {
              const res = await createNoteAction({
                title: item.payload.title,
                contentMd: item.payload.contentMd,
              });
              if (res.ok) {
                await removeOfflineQueueItem(item.id);
                syncedCount += 1;
              } else if (res.error.code === 'UNAUTHENTICATED') {
                toast.error('Please sign in to sync your queued offline items.');
                break;
              } else {
                await updateOfflineQueueItem({
                  ...item,
                  attempts: item.attempts + 1,
                  lastError: res.error.message,
                });
                failedCount += 1;
              }
            }
          } catch {
            // Network dropped mid-sync; retry on next online event without burning attempts.
            break;
          }
        }
      } finally {
        syncingRef.current = false;
        setSyncing(false);
        await refreshQueue();
      }

      if (syncedCount > 0) {
        toast.success(
          `Synced ${syncedCount} offline ${syncedCount === 1 ? 'item' : 'items'} to ORBIT.`,
        );
        router.refresh();
      }
      if (failedCount > 0) {
        toast.error(
          `${failedCount} offline ${failedCount === 1 ? 'item' : 'items'} could not sync. Use "Sync now" to retry.`,
        );
      }
    },
    [refreshQueue, router],
  );

  const discardQuarantined = React.useCallback(async () => {
    const current = await listOfflineQueue();
    const { quarantined } = partitionQueueForSync(current);
    for (const item of quarantined) {
      await removeOfflineQueueItem(item.id);
    }
    await refreshQueue();
    toast.info('Discarded failed offline queue items.');
  }, [refreshQueue]);

  React.useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Non-fatal if SW registration is blocked by browser privacy settings.
      });
    }

    let cancelled = false;
    const loadQueue = () => {
      void listOfflineQueue().then((items) => {
        if (!cancelled) setQueue(items);
      });
    };

    loadQueue();
    const unsubscribe = subscribeOfflineQueue(loadQueue);

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  React.useEffect(() => {
    const justReconnected = prevOnlineRef.current === false && isOnline;
    const needsInitialSync = !didInitialSyncRef.current && isOnline;
    prevOnlineRef.current = isOnline;

    if (justReconnected || needsInitialSync) {
      didInitialSyncRef.current = true;
      void Promise.resolve().then(() => syncPendingItems(false));
    }
  }, [isOnline, syncPendingItems]);

  const summary = summarizeOfflineQueue(queue);

  if (!isOnline) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-wrap items-center justify-center gap-2 border-b border-warning/30 bg-warning-soft px-4 py-2 text-[0.8125rem] font-medium text-text-primary"
      >
        <WifiOff className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        <span>
          You are offline — Quick-Add Tasks &amp; Notes queue locally; other saves require internet.
        </span>
        {summary.total > 0 ? (
          <span className="rounded-full bg-surface px-2 py-0.5 text-[0.75rem] font-semibold text-text-primary">
            {summary.total} queued
          </span>
        ) : null}
      </div>
    );
  }

  if (summary.total === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-center gap-3 border-b border-primary/25 bg-primary-soft px-4 py-2 text-[0.8125rem] font-medium text-text-primary"
    >
      <CloudUpload className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
      <span>
        {syncing
          ? `Syncing ${summary.total} queued offline ${summary.total === 1 ? 'item' : 'items'}…`
          : summary.quarantined > 0
            ? `${summary.quarantined} offline ${summary.quarantined === 1 ? 'item' : 'items'} failed to sync.`
            : `${summary.total} offline ${summary.total === 1 ? 'item' : 'items'} waiting to sync.`}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={syncing}
          onClick={() => void syncPendingItems(true)}
          className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-[8px] border border-border bg-surface px-2.5 text-[0.75rem] font-medium text-text-primary hover:bg-surface-raised disabled:opacity-50"
        >
          <RefreshCw className={syncing ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} aria-hidden="true" />
          Sync now
        </button>
        {summary.quarantined > 0 ? (
          <button
            type="button"
            disabled={syncing}
            onClick={() => void discardQuarantined()}
            className="inline-flex min-h-7 cursor-pointer items-center gap-1 rounded-[8px] border border-danger/30 bg-danger-soft px-2.5 text-[0.75rem] font-medium text-danger hover:opacity-90 disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Discard failed
          </button>
        ) : null}
      </div>
    </div>
  );
}
