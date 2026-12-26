import 'server-only';
import crypto from 'node:crypto';
import { logger } from '@/lib/logger';
import { parseSentryDsn, redactSecretPatterns, redactSensitiveData } from './redaction';

export interface ServerErrorContext {
  area: string;
  requestId?: string;
  userHash?: string;
  extra?: Record<string, unknown>;
}

const APP_RELEASE = 'orbit@0.7.0';

/**
 * Logs a redacted structured server error and optionally ships a lightweight,
 * zero-SDK Sentry HTTP Envelope when `NEXT_PUBLIC_SENTRY_DSN` is configured.
 * Guaranteed never to throw or block request error handling.
 */
export async function reportServerError(
  error: unknown,
  context: ServerErrorContext,
): Promise<void> {
  const errName = error instanceof Error ? error.name : 'UnknownError';
  const errMessage =
    error instanceof Error ? redactSecretPatterns(error.message) : redactSecretPatterns(String(error));
  const redactedExtra = context.extra
    ? (redactSensitiveData(context.extra) as Record<string, unknown>)
    : undefined;

  logger.error({
    event: 'server.error',
    area: context.area,
    requestId: context.requestId,
    userHash: context.userHash ?? 'anon',
    errorName: errName,
    errorMessage: errMessage,
    extra: redactedExtra,
  });

  const parsedDsn = parseSentryDsn(process.env.NEXT_PUBLIC_SENTRY_DSN);
  if (!parsedDsn) return;

  try {
    const eventId = crypto.randomBytes(16).toString('hex');
    const nowIso = new Date().toISOString();
    const header = JSON.stringify({
      event_id: eventId,
      sent_at: nowIso,
      dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
    });
    const itemHeader = JSON.stringify({ type: 'event' });
    const payload = JSON.stringify({
      event_id: eventId,
      timestamp: nowIso,
      level: 'error',
      platform: 'javascript',
      release: APP_RELEASE,
      environment: process.env.NEXT_PUBLIC_APP_ENV ?? 'development',
      tags: {
        area: context.area,
        ...(context.requestId ? { request_id: context.requestId } : {}),
      },
      user: context.userHash ? { id: context.userHash } : undefined,
      exception: {
        values: [
          {
            type: errName,
            value: errMessage,
          },
        ],
      },
      extra: redactedExtra,
    });

    await fetch(parsedDsn.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_client=orbit/0.7.0, sentry_key=${parsedDsn.publicKey}`,
      },
      body: `${header}\n${itemHeader}\n${payload}`,
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    // Monitoring dispatch must never escalate or hide the primary application error.
  }
}
