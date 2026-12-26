import crypto from 'node:crypto';
import Decimal from 'decimal.js';
import type { BillingEventTransition } from '@/features/billing/domain/state-machine';

/**
 * Pure constant-time Stripe webhook signature verification & event normalization
 * for Phase 8 international billing expansion (USD/EUR/GBP).
 * Zero external Stripe SDK dependency; uses Node Web/Crypto HMAC-SHA256 + Decimal.
 */

export interface NormalizedStripeWebhookEvent {
  provider: 'stripe';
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

function timingSafeHexEqual(expectedHex: string, receivedHex: string): boolean {
  const aClean = expectedHex.trim().toLowerCase();
  const bClean = receivedHex.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(aClean) || !/^[0-9a-f]+$/.test(bClean)) return false;
  const a = Buffer.from(aClean, 'hex');
  const b = Buffer.from(bClean, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Verifies Stripe `Stripe-Signature` header (`t=<unix>,v1=<sig>[,v1=<sig2>]`)
 * using constant-time HMAC-SHA256 over `${timestamp}.${rawBody}` with replay tolerance.
 */
export function verifyStripeWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  webhookSecret: string;
  nowSec?: number;
  toleranceSec?: number;
}): boolean {
  const { rawBody, signatureHeader, webhookSecret } = params;
  if (!signatureHeader || !webhookSecret) return false;

  const parts = signatureHeader.split(',').map((p) => p.trim());
  let timestamp: number | null = null;
  const signatures: string[] = [];

  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key === 't' && /^\d+$/.test(val)) {
      timestamp = Number(val);
    } else if (key === 'v1' && val.length > 0) {
      signatures.push(val);
    }
  }

  if (timestamp === null || signatures.length === 0) return false;

  const nowSec = params.nowSec ?? Math.floor(Date.now() / 1000);
  const toleranceSec = params.toleranceSec ?? 300;
  if (Math.abs(nowSec - timestamp) > toleranceSec) return false;

  const signedPayload = `${timestamp}.${rawBody}`;
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(signedPayload, 'utf8')
    .digest('hex');

  return signatures.some((sig) => timingSafeHexEqual(expected, sig));
}

function unixToIso(val: unknown): string | null {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return null;
  return new Date(val * 1000).toISOString();
}

function centsToDecimal(val: unknown): string | null {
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

function mapStripeSubscriptionStatus(
  status: string,
  cancelAtPeriodEnd: boolean,
): BillingEventTransition {
  if (status === 'active') {
    return {
      nextStatus: cancelAtPeriodEnd ? 'cancelled' : 'active',
      cancelAtPeriodEnd,
      markAuthenticated: false,
      paymentStatus: null,
      revokeOnFullRefund: false,
      recognized: true,
    };
  }
  if (status === 'trialing') {
    return {
      nextStatus: 'trialing',
      cancelAtPeriodEnd,
      markAuthenticated: false,
      paymentStatus: null,
      revokeOnFullRefund: false,
      recognized: true,
    };
  }
  if (status === 'past_due' || status === 'unpaid') {
    return {
      nextStatus: 'past_due',
      cancelAtPeriodEnd: null,
      markAuthenticated: false,
      paymentStatus: null,
      revokeOnFullRefund: false,
      recognized: true,
    };
  }
  if (status === 'canceled' || status === 'incomplete_expired') {
    return {
      nextStatus: 'expired',
      cancelAtPeriodEnd: true,
      markAuthenticated: false,
      paymentStatus: null,
      revokeOnFullRefund: false,
      recognized: true,
    };
  }
  return {
    nextStatus: 'pending',
    cancelAtPeriodEnd: null,
    markAuthenticated: false,
    paymentStatus: null,
    revokeOnFullRefund: false,
    recognized: true,
  };
}

export function parseStripeWebhookPayload(rawBody: string): NormalizedStripeWebhookEvent | null {
  let parsed: Record<string, unknown>;
  try {
    parsed = asObj(JSON.parse(rawBody));
  } catch {
    return null;
  }

  const eventId = typeof parsed.id === 'string' ? parsed.id.trim() : '';
  const eventType = typeof parsed.type === 'string' ? parsed.type.trim() : '';
  if (!eventId || !eventType) return null;

  const occurredAtIso = unixToIso(parsed.created) ?? new Date().toISOString();
  const dataObj = asObj(asObj(parsed.data).object);

  if (
    eventType === 'customer.subscription.created' ||
    eventType === 'customer.subscription.updated' ||
    eventType === 'customer.subscription.deleted'
  ) {
    const subId = typeof dataObj.id === 'string' ? dataObj.id : null;
    const rawStatus =
      eventType === 'customer.subscription.deleted'
        ? 'canceled'
        : typeof dataObj.status === 'string'
          ? dataObj.status
          : 'incomplete';
    const cancelAtEnd = dataObj.cancel_at_period_end === true;

    return {
      provider: 'stripe',
      providerEventId: eventId,
      eventType,
      occurredAtIso,
      transition: mapStripeSubscriptionStatus(rawStatus, cancelAtEnd),
      providerSubscriptionId: subId,
      periodStartIso: unixToIso(dataObj.current_period_start),
      periodEndIso: unixToIso(dataObj.current_period_end),
      providerPaymentId: null,
      paymentAmountDecimal: null,
      paymentCurrency: null,
      paidAtIso: null,
      providerInvoiceId: null,
      isFullRefund: false,
    };
  }

  if (eventType === 'invoice.paid' || eventType === 'invoice.payment_failed') {
    const isPaid = eventType === 'invoice.paid';
    const subId = typeof dataObj.subscription === 'string' ? dataObj.subscription : null;
    const invoiceId = typeof dataObj.id === 'string' ? dataObj.id : null;
    const paymentId =
      typeof dataObj.payment_intent === 'string' ? dataObj.payment_intent : invoiceId;
    const currency =
      typeof dataObj.currency === 'string' ? dataObj.currency.toUpperCase() : 'USD';
    const linesArr = Array.isArray(asObj(dataObj.lines).data)
      ? (asObj(dataObj.lines).data as Record<string, unknown>[])
      : [];
    const period = asObj(linesArr[0]?.period);

    return {
      provider: 'stripe',
      providerEventId: eventId,
      eventType,
      occurredAtIso,
      transition: {
        nextStatus: isPaid ? 'active' : 'past_due',
        cancelAtPeriodEnd: isPaid ? false : null,
        markAuthenticated: false,
        paymentStatus: isPaid ? 'captured' : 'failed',
        revokeOnFullRefund: false,
        recognized: true,
      },
      providerSubscriptionId: subId,
      periodStartIso: unixToIso(period.start),
      periodEndIso: unixToIso(period.end),
      providerPaymentId: paymentId,
      paymentAmountDecimal: centsToDecimal(isPaid ? dataObj.amount_paid : dataObj.amount_due),
      paymentCurrency: currency,
      paidAtIso: isPaid ? occurredAtIso : null,
      providerInvoiceId: invoiceId,
      isFullRefund: false,
    };
  }

  if (eventType === 'charge.refunded') {
    const amount = typeof dataObj.amount === 'number' ? dataObj.amount : 0;
    const amountRefunded = typeof dataObj.amount_refunded === 'number' ? dataObj.amount_refunded : 0;
    const isFullRefund = amount > 0 && amountRefunded >= amount;
    const metadata = asObj(dataObj.metadata);
    const subId =
      typeof metadata.orbit_subscription_id === 'string' ? metadata.orbit_subscription_id : null;
    const paymentId =
      typeof dataObj.payment_intent === 'string'
        ? dataObj.payment_intent
        : typeof dataObj.id === 'string'
          ? dataObj.id
          : null;
    const currency =
      typeof dataObj.currency === 'string' ? dataObj.currency.toUpperCase() : 'USD';

    return {
      provider: 'stripe',
      providerEventId: eventId,
      eventType,
      occurredAtIso,
      transition: {
        nextStatus: null,
        cancelAtPeriodEnd: null,
        markAuthenticated: false,
        paymentStatus: 'refunded',
        revokeOnFullRefund: isFullRefund,
        recognized: true,
      },
      providerSubscriptionId: subId,
      periodStartIso: null,
      periodEndIso: null,
      providerPaymentId: paymentId,
      paymentAmountDecimal: centsToDecimal(amountRefunded),
      paymentCurrency: currency,
      paidAtIso: null,
      providerInvoiceId: typeof dataObj.invoice === 'string' ? dataObj.invoice : null,
      isFullRefund,
    };
  }

  return {
    provider: 'stripe',
    providerEventId: eventId,
    eventType,
    occurredAtIso,
    transition: {
      nextStatus: null,
      cancelAtPeriodEnd: null,
      markAuthenticated: false,
      paymentStatus: null,
      revokeOnFullRefund: false,
      recognized: false,
    },
    providerSubscriptionId: null,
    periodStartIso: null,
    periodEndIso: null,
    providerPaymentId: null,
    paymentAmountDecimal: null,
    paymentCurrency: null,
    paidAtIso: null,
    providerInvoiceId: null,
    isFullRefund: false,
  };
}
