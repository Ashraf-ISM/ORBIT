import { NextResponse } from 'next/server';
import { mapDatabaseError, OrbitError } from '@/lib/errors';
import { processStripeWebhookService } from '@/features/billing/server/service';

/**
 * International Stripe Billing Webhook Endpoint (Phase 8 International Expansion).
 * Reads raw request body before parsing, verifies `Stripe-Signature` HMAC-SHA256
 * with timestamp replay tolerance, and applies state changes atomically & idempotently.
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signatureHeader = request.headers.get('stripe-signature');

    const result = await processStripeWebhookService({
      rawBody,
      signatureHeader,
    });

    return NextResponse.json({ ok: true, ...result }, { status: 200 });
  } catch (err) {
    const mapped = err instanceof OrbitError ? err : mapDatabaseError(err);
    const status =
      mapped.code === 'UNAUTHENTICATED'
        ? 401
        : mapped.code === 'VALIDATION'
          ? 400
          : mapped.code === 'CONFIG_ERROR'
            ? 503
            : 500;
    return NextResponse.json(
      { error: { code: mapped.code, message: mapped.message } },
      { status },
    );
  }
}
