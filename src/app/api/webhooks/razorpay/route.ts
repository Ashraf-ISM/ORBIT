import { NextResponse } from 'next/server';
import { mapDatabaseError, OrbitError } from '@/lib/errors';
import { processRazorpayWebhookService } from '@/features/billing/server/service';

/**
 * Razorpay Subscription Webhook Endpoint (docs/architecture/11-subscriptions-and-entitlements.md §4).
 * Reads raw request body before parsing, verifies HMAC-SHA256 in constant time,
 * and applies state changes atomically & idempotently.
 */
export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signatureHeader = request.headers.get('x-razorpay-signature');
    const eventIdHeader = request.headers.get('x-razorpay-event-id');

    const result = await processRazorpayWebhookService({
      rawBody,
      signatureHeader,
      eventIdHeader,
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
