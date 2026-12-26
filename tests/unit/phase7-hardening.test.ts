import { describe, expect, it } from 'vitest';
import {
  buildContentSecurityPolicy,
  generateCspNonce,
  isStatelessApiPath,
  shouldNoStoreResponse,
} from '@/lib/security/csp';
import {
  parseSentryDsn,
  redactSecretPatterns,
  redactSensitiveData,
} from '@/lib/monitoring/redaction';
import {
  enqueueOfflineItem,
  markItemFailed,
  MAX_OFFLINE_QUEUE_ITEMS,
  MAX_SYNC_ATTEMPTS,
  partitionQueueForSync,
  removeSyncedItem,
  resetItemAttempts,
  summarizeOfflineQueue,
  type OfflineQueueItem,
} from '@/lib/offline/sync-logic';

describe('Phase 7 Security — Per-Request CSP Nonces & Cache Controls', () => {
  it('generates high-entropy, unique base64 CSP nonces', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 25; i += 1) {
      const nonce = generateCspNonce();
      expect(nonce.length).toBeGreaterThanOrEqual(20);
      expect(/^[A-Za-z0-9+/=]+$/.test(nonce)).toBe(true);
      seen.add(nonce);
    }
    expect(seen.size).toBe(25);
  });

  it('builds strict production CSP without unsafe-inline or unsafe-eval in script-src', () => {
    const csp = buildContentSecurityPolicy({
      nonce: 'abc123XYZ==',
      supabaseUrl: 'https://demo.supabase.co/rest/v1',
      sentryDsn: 'https://publickey@o12345.ingest.sentry.io/999',
      isDev: false,
      upgradeInsecureRequests: true,
    });

    expect(csp).toContain("script-src 'self' 'nonce-abc123XYZ==' 'strict-dynamic' https://checkout.razorpay.com");
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-eval'/);
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com");
    expect(csp).toContain('https://demo.supabase.co');
    expect(csp).toContain('https://o12345.ingest.sentry.io');
    expect(csp).toContain('upgrade-insecure-requests');
  });

  it('enables unsafe-eval only in dev and tolerates missing/malformed optional URLs', () => {
    const csp = buildContentSecurityPolicy({
      nonce: 'devNonce!@#',
      supabaseUrl: 'not-a-valid-url',
      sentryDsn: 'ftp://invalid.example.com/1',
      isDev: true,
      upgradeInsecureRequests: false,
    });

    expect(csp).toContain("'nonce-devNonce'");
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain('upgrade-insecure-requests');
    expect(csp).not.toContain('not-a-valid-url');
    expect(csp).not.toContain('ftp://');
  });

  it('flags protected workspace, auth, and API paths as no-store while keeping marketing public', () => {
    expect(shouldNoStoreResponse('/dashboard')).toBe(true);
    expect(shouldNoStoreResponse('/finance/transactions')).toBe(true);
    expect(shouldNoStoreResponse('/api/health')).toBe(true);
    expect(shouldNoStoreResponse('/auth/callback')).toBe(true);
    expect(shouldNoStoreResponse('/')).toBe(false);
    expect(shouldNoStoreResponse('/pricing')).toBe(false);
    expect(shouldNoStoreResponse('/privacy')).toBe(false);
  });

  it('recognizes stateless machine endpoints cleanly', () => {
    expect(isStatelessApiPath('/api/health')).toBe(true);
    expect(isStatelessApiPath('/api/webhooks/razorpay')).toBe(true);
    expect(isStatelessApiPath('/api/billing/reconcile')).toBe(true);
    expect(isStatelessApiPath('/api/ai/chat')).toBe(false);
    expect(isStatelessApiPath('/dashboard')).toBe(false);
  });
});

describe('Phase 7 Monitoring — Redaction & Sentry DSN Parsing', () => {
  it('redacts bearer tokens, API keys, JWTs, and query secrets from strings', () => {
    const raw =
      'Auth failed: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123def456 ' +
      'with sb_secret_superSecret12345 sk-liveSecretKey987654321 rzp_live_AbCdEf12345 ' +
      'url=https://orbit.app/auth/confirm?token=topsecret999&next=/dashboard';

    const clean = redactSecretPatterns(raw);
    expect(clean).not.toContain('eyJhbGciOi');
    expect(clean).not.toContain('sb_secret_');
    expect(clean).not.toContain('sk-liveSecretKey');
    expect(clean).not.toContain('rzp_live_');
    expect(clean).not.toContain('topsecret999');
    expect(clean).toContain('[REDACTED]');
  });

  it('recursively redacts sensitive keys, Error messages, arrays, and caps depth', () => {
    const payload = {
      action: 'finance.create',
      password: 'my-password',
      email: 'ashraf@example.com',
      contentMd: 'Private journal entry text',
      nested: {
        authorization: 'Bearer secret-token-123456',
        ok: true,
        count: 3,
      },
      err: new Error('Key leaked: sb_secret_xyz123456'),
      items: ['safe', 'sk-abcdefghijklmnop'],
    };

    const clean = redactSensitiveData(payload) as Record<string, unknown>;
    expect(clean.action).toBe('finance.create');
    expect(clean.password).toBe('[REDACTED]');
    expect(clean.email).toBe('[REDACTED]');
    expect(clean.contentMd).toBe('[REDACTED]');
    expect((clean.nested as Record<string, unknown>).authorization).toBe('[REDACTED]');
    expect((clean.nested as Record<string, unknown>).ok).toBe(true);
    expect((clean.err as { message: string }).message).toContain('[REDACTED_SUPABASE_SECRET]');
    expect((clean.items as string[])[1]).toBe('[REDACTED_API_KEY]');
    expect(redactSensitiveData({ a: { b: 1 } }, 0)).toBe('[MAX_DEPTH]');
    expect(redactSensitiveData(null)).toBeNull();
  });

  it('parses valid Sentry DSNs and rejects invalid ones', () => {
    expect(parseSentryDsn('https://abc123@o456.ingest.sentry.io/7890')).toEqual({
      endpoint: 'https://o456.ingest.sentry.io/api/7890/envelope/',
      publicKey: 'abc123',
      projectId: '7890',
    });
    expect(parseSentryDsn('https://key@sentry.example.com/sub/42')).toEqual({
      endpoint: 'https://sentry.example.com/sub/api/42/envelope/',
      publicKey: 'key',
      projectId: '42',
    });
    expect(parseSentryDsn('')).toBeNull();
    expect(parseSentryDsn('https://no-user.sentry.io/123')).toBeNull();
    expect(parseSentryDsn('https://key@sentry.io/not-numeric')).toBeNull();
    expect(parseSentryDsn('not-a-url')).toBeNull();
  });
});

describe('Phase 7 Offline Quick-Add Queue Logic (SET-06)', () => {
  const makeTask = (id: string, createdAt: string, attempts = 0): OfflineQueueItem => ({
    id,
    kind: 'task',
    createdAt,
    attempts,
    lastError: null,
    payload: {
      title: `Task ${id}`,
      description: '',
      priority: 'medium',
      dueDate: '2026-12-27',
      scheduledDate: '2026-12-27',
    },
  });

  const makeNote = (id: string, createdAt: string, attempts = 0): OfflineQueueItem => ({
    id,
    kind: 'note',
    createdAt,
    attempts,
    lastError: null,
    payload: {
      title: `Note ${id}`,
      contentMd: '# Draft',
    },
  });

  it('enqueues items, rejects duplicates, and enforces the 50-item cap', () => {
    let queue: OfflineQueueItem[] = [];
    const first = enqueueOfflineItem(queue, makeTask('t1', '2026-12-26T10:00:00Z'));
    expect(first.ok).toBe(true);
    if (first.ok) queue = first.queue;

    const dup = enqueueOfflineItem(queue, makeTask('t1', '2026-12-26T10:01:00Z'));
    expect(dup).toEqual({ ok: false, reason: 'duplicate' });

    for (let i = 2; i <= MAX_OFFLINE_QUEUE_ITEMS; i += 1) {
      const res = enqueueOfflineItem(queue, makeNote(`n${i}`, `2026-12-26T10:${String(i).padStart(2, '0')}:00Z`));
      expect(res.ok).toBe(true);
      if (res.ok) queue = res.queue;
    }

    const overflow = enqueueOfflineItem(queue, makeTask('overflow', '2026-12-26T12:00:00Z'));
    expect(overflow).toEqual({ ok: false, reason: 'queue_full' });
  });

  it('tracks failures, partitions retryable vs quarantined oldest-first, resets, and removes synced items', () => {
    let queue: OfflineQueueItem[] = [
      makeNote('n2', '2026-12-26T10:05:00Z', 0),
      makeTask('t1', '2026-12-26T10:01:00Z', MAX_SYNC_ATTEMPTS - 1),
    ];

    queue = markItemFailed(queue, 't1', 'Temporary server error');
    expect(queue.find((i) => i.id === 't1')?.attempts).toBe(MAX_SYNC_ATTEMPTS);

    const partitioned = partitionQueueForSync(queue);
    expect(partitioned.retryable.map((i) => i.id)).toEqual(['n2']);
    expect(partitioned.quarantined.map((i) => i.id)).toEqual(['t1']);

    expect(summarizeOfflineQueue(queue)).toEqual({
      total: 2,
      tasks: 1,
      notes: 1,
      retryable: 1,
      quarantined: 1,
    });

    queue = resetItemAttempts(queue, 't1');
    const afterReset = partitionQueueForSync(queue);
    expect(afterReset.retryable.map((i) => i.id)).toEqual(['t1', 'n2']);
    expect(afterReset.quarantined).toEqual([]);

    queue = removeSyncedItem(queue, 't1');
    expect(queue.map((i) => i.id)).toEqual(['n2']);
  });
});
