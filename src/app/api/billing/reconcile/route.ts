import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env';
import { mapDatabaseError, OrbitError } from '@/lib/errors';
import { reconcileSubscriptionsService } from '@/features/billing/server/service';

/**
 * Scheduled 15-minute billing reconciliation endpoint (ADR-08 Phase 6 resolution).
 * Authenticated via constant-time `Authorization: Bearer <CRON_SECRET>` header.
 */
function isAuthorizedCron(authHeader: string | null): boolean {
  const secret = getServerEnv().CRON_SECRET?.trim() ?? '';
  if (!secret || secret.includes('replace-with') || !authHeader) return false;
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(authHeader.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!isAuthorizedCron(request.headers.get('authorization'))) {
    return NextResponse.json(
      { error: { code: 'UNAUTHENTICATED', message: 'Invalid or missing cron authorization.' } },
      { status: 401 },
    );
  }

  try {
    const summary = await reconcileSubscriptionsService();
    return NextResponse.json({ ok: true, ...summary }, { status: 200 });
  } catch (err) {
    const mapped = err instanceof OrbitError ? err : mapDatabaseError(err);
    return NextResponse.json(
      { error: { code: mapped.code, message: mapped.message } },
      { status: 500 },
    );
  }
}
