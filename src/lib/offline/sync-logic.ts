/**
 * Pure offline Quick-Add outbox queue logic (SET-06, Master Spec §12).
 * Only Tasks (idempotent via `clientId`) and Notes are eligible for offline queuing.
 */

export const MAX_OFFLINE_QUEUE_ITEMS = 50;
export const MAX_SYNC_ATTEMPTS = 5;

export interface OfflineTaskPayload {
  title: string;
  description: string;
  priority: 'none' | 'low' | 'medium' | 'high' | 'urgent';
  dueDate: string | null;
  scheduledDate: string | null;
}

export interface OfflineNotePayload {
  title: string;
  contentMd: string;
}

export type OfflineQueueItem =
  | {
      id: string;
      kind: 'task';
      payload: OfflineTaskPayload;
      createdAt: string;
      attempts: number;
      lastError: string | null;
    }
  | {
      id: string;
      kind: 'note';
      payload: OfflineNotePayload;
      createdAt: string;
      attempts: number;
      lastError: string | null;
    };

export type EnqueueResult =
  | { ok: true; queue: OfflineQueueItem[] }
  | { ok: false; reason: 'duplicate' | 'queue_full' };

export function enqueueOfflineItem(
  queue: readonly OfflineQueueItem[],
  item: OfflineQueueItem,
): EnqueueResult {
  if (queue.some((existing) => existing.id === item.id)) {
    return { ok: false, reason: 'duplicate' };
  }
  if (queue.length >= MAX_OFFLINE_QUEUE_ITEMS) {
    return { ok: false, reason: 'queue_full' };
  }
  return {
    ok: true,
    queue: [...queue, item],
  };
}

export function removeSyncedItem(
  queue: readonly OfflineQueueItem[],
  id: string,
): OfflineQueueItem[] {
  return queue.filter((item) => item.id !== id);
}

export function markItemFailed(
  queue: readonly OfflineQueueItem[],
  id: string,
  errorMessage: string,
): OfflineQueueItem[] {
  const safeMessage = errorMessage.trim().slice(0, 200) || 'Sync failed';
  return queue.map((item) =>
    item.id === id
      ? {
          ...item,
          attempts: item.attempts + 1,
          lastError: safeMessage,
        }
      : item,
  );
}

export function resetItemAttempts(
  queue: readonly OfflineQueueItem[],
  id: string,
): OfflineQueueItem[] {
  return queue.map((item) =>
    item.id === id
      ? {
          ...item,
          attempts: 0,
          lastError: null,
        }
      : item,
  );
}

export function partitionQueueForSync(queue: readonly OfflineQueueItem[]): {
  retryable: OfflineQueueItem[];
  quarantined: OfflineQueueItem[];
} {
  const sorted = [...queue].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const retryable: OfflineQueueItem[] = [];
  const quarantined: OfflineQueueItem[] = [];

  for (const item of sorted) {
    if (item.attempts < MAX_SYNC_ATTEMPTS) {
      retryable.push(item);
    } else {
      quarantined.push(item);
    }
  }

  return { retryable, quarantined };
}

export interface OfflineQueueSummary {
  total: number;
  tasks: number;
  notes: number;
  retryable: number;
  quarantined: number;
}

export function summarizeOfflineQueue(queue: readonly OfflineQueueItem[]): OfflineQueueSummary {
  let tasks = 0;
  let notes = 0;
  let retryable = 0;
  let quarantined = 0;

  for (const item of queue) {
    if (item.kind === 'task') tasks += 1;
    else notes += 1;

    if (item.attempts < MAX_SYNC_ATTEMPTS) retryable += 1;
    else quarantined += 1;
  }

  return {
    total: queue.length,
    tasks,
    notes,
    retryable,
    quarantined,
  };
}
