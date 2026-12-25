import 'server-only';
import crypto from 'node:crypto';
import pino from 'pino';

export const logger = pino({
  level: process.env.NODE_ENV === 'production' ? 'info' : 'debug',
  redact: {
    paths: [
      '*.password',
      '*.newPassword',
      '*.token',
      '*.accessToken',
      '*.refreshToken',
      '*.authorization',
      '*.cookie',
      '*.cookies',
      '*.amount',
      '*.content',
      '*.contentMd',
      '*.notes',
      '*.description',
      '*.email',
      'password',
      'token',
      'authorization',
      'cookie',
      'email',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'orbit-web',
    env: process.env.NEXT_PUBLIC_APP_ENV ?? 'development',
  },
});

/**
 * Produces a stable, non-reversible log pseudonym for a user ID.
 */
export function hashUserIdForLog(userId: string): string {
  return crypto.createHash('sha256').update(userId).digest('hex').slice(0, 12);
}

/**
 * Produces an HMAC-SHA256 hash of userId for private.account_deletions & anonymized billing (ADR-04).
 */
export function hmacUserIdForErasure(userId: string): string {
  const key = process.env.ACCOUNT_DELETION_HMAC_KEY;
  if (!key || key.length < 16) {
    throw new Error('ACCOUNT_DELETION_HMAC_KEY must be set (min 16 chars) for account deletion.');
  }
  return crypto.createHmac('sha256', key).update(userId).digest('hex');
}
