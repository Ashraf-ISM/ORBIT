import crypto from 'node:crypto';
import Decimal from 'decimal.js';
import {
  mapRazorpayEventToTransition,
  type BillingEventTransition,
} from '@/features/billing/domain/state-machine';

/**
 * Pure constant-time Razorpay HMAC-SHA256 verification and payload normalization
 * (docs/architecture/11-subscriptions-and-entitlements.md §4).
 * Converts minor paise units to NUMERIC(19,4) strictly via Decimal (zero float math).
 */

function timingSafeHexEqual(expectedHex: string, receivedHex: string): boolean {
  const cleanExpected = expectedHex.trim().toLowerCase();
  const cleanReceived = receivedHex.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(cleanExpected) || !/^[0-9a-f]+$/.test(cleanReceived)) {
    return false;
  }
  const a = Buffer.from(cleanExpected, 'hex');
  const b = Buffer.from(cleanReceived, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies Razorpay webhook `x-razorpay-signature` over the raw request body.
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  webhookSecret: string,
): boolean {
  if (!signatureHeader || !webhookSecret) return false;
  const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody, 'utf8').digest('hex');
  return timingSafeHexEqual(expected, signatureHeader);
}

/**
 * Verifies Razorpay Checkout callback signature (`payment_id + "|" + subscription_id`).
 * Per spec §4, this is strictly a UI hint ("Activating…") and NEVER grants entitlements directly.
 */
export function verifyRazorpayCheckoutSignature(params: {
  razorpayPaymentId: string;
  razorpaySubscriptionId: string;
  razorpaySignature: string;
  keySecret: string;
}): boolean {
  if (
    !params.razorpayPaymentId ||
    !params.razorpaySubscriptionId ||
    !params.razorpaySignature ||
    !params.keySecret
  ) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', params.keySecret)
    .update(`${params.razorpayPaymentId}|${params.razorpaySubscriptionId}`, 'utf8')
    .digest('hex');
  return timingSafeHexEqual(expected, params.razorpaySignature);
}

export interface NormalizedBillingWebhookEvent {
  provider: 'razorpay';
  providerEventId: string;
  eventType: string;
  occurredAtIso: string;
  transition: BillingEventTransition;
  providerSubscriptionId: string | null;
  periodStartIso: string | null;
  periodEndIso: string | null;
  providerPaymentId: string | null;
  paymentAmountDecimal: string | null;
  paymentCurrency: string | null;
  paidAtIso: string | null;
  providerInvoiceId: string | null;
  isFullRefund: boolean;
}

function unixSecToIso(val: unknown): string | null {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return null;
  return new Date(val * 1000).toISOString();
}

function paiseToDecimalString(val: unknown): string | null {
  if (typeof val !== 'number' && typeof val !== 'string') return null;
  try {
    const d = new Decimal(val);
    if (!d.isFinite() || d.lte(0)) return null;
    return d.div(100).toFixed(4);
  } catch {
    return null;
  }
}

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

export function parseRazorpayWebhookPayload(
  rawBody: string,
  eventIdHeader: string | null,
): NormalizedBillingWebhookEvent | null {
  let parsed: Record<string, unknown>;
  try {
    parsed = asObj(JSON.parse(rawBody));
  } catch {
    return null;
  }

  const eventType = typeof parsed.event === 'string' ? parsed.event.trim() : '';
  if (!eventType) return null;

  const createdAt = typeof parsed.created_at === 'number' ? parsed.created_at : null;
  const occurredAtIso = unixSecToIso(createdAt) ?? new Date().toISOString();

  const payloadObj = asObj(parsed.payload);
  const subEntity = asObj(asObj(payloadObj.subscription).entity);
  const payEntity = asObj(asObj(payloadObj.payment).entity);
  const refundEntity = asObj(asObj(payloadObj.refund).entity);

  const providerSubscriptionId =
    typeof subEntity.id === 'string'
      ? subEntity.id
      : typeof payEntity.subscription_id === 'string'
        ? payEntity.subscription_id
        : null;

  const providerPaymentId =
    typeof refundEntity.payment_id === 'string'
      ? refundEntity.payment_id
      : typeof payEntity.id === 'string'
        ? payEntity.id
        : null;

  const periodStartIso = unixSecToIso(subEntity.current_start);
  const periodEndIso = unixSecToIso(subEntity.current_end);

  const paymentAmountDecimal = paiseToDecimalString(payEntity.amount);
  const paymentCurrency =
    typeof payEntity.currency === 'string' && /^[A-Za-z]{3}$/.test(payEntity.currency)
      ? payEntity.currency.toUpperCase()
      : null;

  const paidAtIso = unixSecToIso(payEntity.created_at);
  const providerInvoiceId =
    typeof payEntity.invoice_id === 'string' ? payEntity.invoice_id : null;

  // Determine whether a refund covers the full payment amount (ADR-11 revocation)
  let isFullRefund = false;
  if (eventType === 'refund.processed') {
    const refundAmt = paiseToDecimalString(refundEntity.amount);
    if (refundAmt && paymentAmountDecimal) {
      isFullRefund = new Decimal(refundAmt).gte(new Decimal(paymentAmountDecimal));
    } else {
      // Conservative default if payment entity omitted on full refund webhook
      isFullRefund = refundEntity.status === 'processed' || refundEntity.amount !== undefined;
    }
  }

  // Deterministic fallback event id if header omitted (SHA-256 of raw payload)
  const providerEventId =
    eventIdHeader && eventIdHeader.trim().length > 0
      ? eventIdHeader.trim().slice(0, 120)
      : `rzp_sha256_${crypto.createHash('sha256').update(rawBody, 'utf8').digest('hex').slice(0, 32)}`;

  const transition = mapRazorpayEventToTransition(eventType);

  return {
    provider: 'razorpay',
    providerEventId,
    eventType,
    occurredAtIso,
    transition,
    providerSubscriptionId,
    periodStartIso,
    periodEndIso,
    providerPaymentId,
    paymentAmountDecimal,
    paymentCurrency,
    paidAtIso,
    providerInvoiceId,
    isFullRefund,
  };
}
