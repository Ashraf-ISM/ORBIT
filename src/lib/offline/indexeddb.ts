'use client';

import {
  enqueueOfflineItem,
  type OfflineQueueItem,
} from './sync-logic';

const DB_NAME = 'orbit-offline-v1';
const DB_VERSION = 1;
const STORE_NAME = 'quick_add_outbox';
const FALLBACK_STORAGE_KEY = 'orbit-offline-outbox-v1';
const CHANGE_EVENT = 'orbit-offline-queue-changed';

function notifyQueueChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  }
}

function openOutboxDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallbackStorage(): OfflineQueueItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FALLBACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueueItem[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackStorage(items: OfflineQueueItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota / private mode failures cleanly.
  }
}

export async function listOfflineQueue(): Promise<OfflineQueueItem[]> {
  const db = await openOutboxDb();
  if (!db) {
    return readFallbackStorage();
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? (req.result as OfflineQueueItem[]) : [];
        items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        db.close();
        resolve(items);
      };
      req.onerror = () => {
        db.close();
        resolve(readFallbackStorage());
      };
    } catch {
      db.close();
      resolve(readFallbackStorage());
    }
  });
}

export async function enqueueOfflineQuickAdd(
  item: OfflineQueueItem,
): Promise<{ ok: true } | { ok: false; reason: 'duplicate' | 'queue_full' }> {
  const current = await listOfflineQueue();
  const check = enqueueOfflineItem(current, item);
  if (!check.ok) return { ok: false, reason: check.reason };

  const db = await openOutboxDb();
  if (!db) {
    writeFallbackStorage(check.queue);
    notifyQueueChanged();
    return { ok: true };
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => {
        db.close();
        notifyQueueChanged();
        resolve({ ok: true });
      };
      tx.onerror = () => {
        db.close();
        writeFallbackStorage(check.queue);
        notifyQueueChanged();
        resolve({ ok: true });
      };
    } catch {
      db.close();
      writeFallbackStorage(check.queue);
      notifyQueueChanged();
      resolve({ ok: true });
    }
  });
}

export async function updateOfflineQueueItem(item: OfflineQueueItem): Promise<void> {
  const db = await openOutboxDb();
  if (!db) {
    const next = readFallbackStorage().map((existing) =>
      existing.id === item.id ? item : existing,
    );
    writeFallbackStorage(next);
    notifyQueueChanged();
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => {
        db.close();
        notifyQueueChanged();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function removeOfflineQueueItem(id: string): Promise<void> {
  const db = await openOutboxDb();
  if (!db) {
    const next = readFallbackStorage().filter((existing) => existing.id !== id);
    writeFallbackStorage(next);
    notifyQueueChanged();
    return;
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        notifyQueueChanged();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function subscribeOfflineQueue(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (event.key === FALLBACK_STORAGE_KEY) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', handleStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', handleStorage);
  };
}
