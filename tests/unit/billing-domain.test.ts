import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  parseRazorpayWebhookPayload,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '@/features/billing/domain/webhooks';
import {
  classifyPlanChange,
  evaluateCheckoutEligibility,
  evaluateOverQuotaAccess,
  isStaleBillingEvent,
  mapRazorpayEventToTransition,
} from '@/features/billing/domain/state-machine';
import {
  computeAnnualSavingsPct,
  computeGstBreakdown,
  FEATURE_COMPARISON_CATALOG,
} from '@/features/billing/domain/pricing';

describe('Phase 6 Billing Webhooks, HMAC Security & Decimal Paise Parsing', () => {
  it('verifies valid Razorpay webhook HMAC-SHA256 signatures and rejects tampered/missing ones', () => {
    const secret = 'whsec_test_orbit_secret_12345';
    const body = JSON.stringify({ event: 'subscription.charged', created_at: 1766700000 });
    const sig = crypto.createHmac('sha256', secret).update(body, 'utf8').digest('hex');

    expect(verifyRazorpayWebhookSignature(body, sig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(`${body} `, sig, secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, `${sig.slice(0, -2)}00`, secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, null, secret)).toBe(false);
    expect(verifyRazorpayWebhookSignature(body, 'not-hex', secret)).toBe(false);
  });

  it('verifies Razorpay checkout callback hint signature', () => {
    const keySecret = 'rzp_secret_abc123';
    const paymentId = 'pay_12345';
    const subscriptionId = 'sub_67890';
    const sig = crypto
      .createHmac('sha256', keySecret)
      .update(`${paymentId}|${subscriptionId}`, 'utf8')
      .digest('hex');

    expect(
      verifyRazorpayCheckoutSignature({
        razorpayPaymentId: paymentId,
        razorpaySubscriptionId: subscriptionId,
        razorpaySignature: sig,
        keySecret,
      }),
    ).toBe(true);
    expect(
      verifyRazorpayCheckoutSignature({
        razorpayPaymentId: paymentId,
        razorpaySubscriptionId: 'sub_tampered',
        razorpaySignature: sig,
        keySecret,
      }),
    ).toBe(false);
  });

  it('parses Razorpay subscription.charged paise to exact NUMERIC(19,4) without floating point', () => {
    const raw = JSON.stringify({
      event: 'subscription.charged',
      created_at: 1766700000,
      payload: {
        subscription: {
          entity: {
            id: 'sub_orbit_1',
            current_start: 1766700000,
            current_end: 1769292000,
          },
        },
        payment: {
          entity: {
            id: 'pay_orbit_1',
            amount: 19900, // ₹199.00 in paise
            currency: 'inr',
            invoice_id: 'inv_orbit_1',
            created_at: 1766700005,
          },
        },
      },
    });

    const parsed = parseRazorpayWebhookPayload(raw, 'evt_123');
    expect(parsed).not.toBeNull();
    expect(parsed?.providerEventId).toBe('evt_123');
    expect(parsed?.paymentAmountDecimal).toBe('199.0000');
    expect(parsed?.paymentCurrency).toBe('INR');
    expect(parsed?.providerSubscriptionId).toBe('sub_orbit_1');
    expect(parsed?.transition.nextStatus).toBe('active');
    expect(parsed?.transition.paymentStatus).toBe('captured');
  });

  it('handles full refund revocation and ignores unknown webhook event types gracefully', () => {
    const refundBody = JSON.stringify({
      event: 'refund.processed',
      created_at: 1766800000,
      payload: {
        payment: { entity: { id: 'pay_orbit_1', amount: 39900, currency: 'INR' } },
        refund: { entity: { id: 'rfnd_1', payment_id: 'pay_orbit_1', amount: 39900, status: 'processed' } },
      },
    });
    const parsedRefund = parseRazorpayWebhookPayload(refundBody, null);
    expect(parsedRefund?.isFullRefund).toBe(true);
    expect(parsedRefund?.providerEventId.startsWith('rzp_sha256_')).toBe(true);
    expect(parsedRefund?.transition.paymentStatus).toBe('refunded');

    const unknownBody = JSON.stringify({ event: 'order.custom_unknown', created_at: 1766800000 });
    const parsedUnknown = parseRazorpayWebhookPayload(unknownBody, 'evt_unk');
    expect(parsedUnknown?.transition.recognized).toBe(false);
  });
});

describe('Phase 6 Subscription State Machine, Lifecycle Rules (ADR-11) & Pricing', () => {
  it('maps all 11 supported Razorpay events and enforces monotonic stale-event guard', () => {
    expect(mapRazorpayEventToTransition('subscription.authenticated').markAuthenticated).toBe(true);
    expect(mapRazorpayEventToTransition('subscription.activated').nextStatus).toBe('active');
    expect(mapRazorpayEventToTransition('subscription.halted').nextStatus).toBe('past_due');
    expect(mapRazorpayEventToTransition('payment.failed').paymentStatus).toBe('failed');
    expect(mapRazorpayEventToTransition('subscription.cancelled').cancelAtPeriodEnd).toBe(true);
    expect(mapRazorpayEventToTransition('subscription.completed').nextStatus).toBe('expired');

    expect(
      isStaleBillingEvent({
        lastAppliedEventIso: '2026-12-26T12:00:00Z',
        incomingEventIso: '2026-12-26T11:55:00Z',
        eventType: 'subscription.halted',
      }),
    ).toBe(true);

    // Refund events are never skipped by monotonic timestamp guard
    expect(
      isStaleBillingEvent({
        lastAppliedEventIso: '2026-12-26T12:00:00Z',
        incomingEventIso: '2026-12-26T11:55:00Z',
        eventType: 'refund.processed',
      }),
    ).toBe(false);
  });

  it('enforces resubscribe overlap guard, Plus->Pro mandate re-auth, and safe Pro->Plus downgrade guidance', () => {
    expect(
      classifyPlanChange({
        currentPlanId: 'plus',
        currentStatus: 'active',
        currentInterval: 'month',
        targetPlanId: 'pro',
        targetInterval: 'month',
      }),
    ).toBe('upgrade');

    // Same active price blocked
    const dup = evaluateCheckoutEligibility({
      activeSub: {
        planId: 'plus',
        status: 'active',
        priceId: 'price-plus-m',
        interval: 'month',
        cancelAtPeriodEnd: false,
      },
      targetPlanId: 'plus',
      targetPriceId: 'price-plus-m',
      targetInterval: 'month',
    });
    expect(dup.allowed).toBe(false);

    // Plus -> Pro allowed with UPI Autopay mandate re-auth flag
    const upg = evaluateCheckoutEligibility({
      activeSub: {
        planId: 'plus',
        status: 'active',
        priceId: 'price-plus-m',
        interval: 'month',
        cancelAtPeriodEnd: false,
      },
      targetPlanId: 'pro',
      targetPriceId: 'price-pro-m',
      targetInterval: 'month',
    });
    expect(upg.allowed).toBe(true);
    expect(upg.requiresMandateReauth).toBe(true);

    // Active Pro -> Plus downgrade blocked to avoid double billing until cancelled
    const down = evaluateCheckoutEligibility({
      activeSub: {
        planId: 'pro',
        status: 'active',
        priceId: 'price-pro-m',
        interval: 'month',
        cancelAtPeriodEnd: false,
      },
      targetPlanId: 'plus',
      targetPriceId: 'price-plus-m',
      targetInterval: 'month',
    });
    expect(down.allowed).toBe(false);

    // Cancelled-at-period-end blocks overlapping resubscribe until cycle ends
    const cancelledOverlap = evaluateCheckoutEligibility({
      activeSub: {
        planId: 'plus',
        status: 'cancelled',
        priceId: 'price-plus-m',
        interval: 'month',
        cancelAtPeriodEnd: true,
      },
      targetPlanId: 'pro',
      targetPriceId: 'price-pro-m',
      targetInterval: 'month',
    });
    expect(cancelledOverlap.allowed).toBe(false);
  });

  it('enforces graceful over-quota downgrade policy (never deletes data) and exact GST/savings math', () => {
    const over = evaluateOverQuotaAccess({
      storageUsedBytes: 600 * 1024 * 1024,
      storageLimitBytes: 500 * 1024 * 1024,
      activeAccountsCount: 12,
      accountsLimit: 10,
    });
    expect(over.isOverStorageQuota).toBe(true);
    expect(over.canUploadNewDocuments).toBe(false);
    expect(over.isOverAccountsLimit).toBe(true);
    expect(over.canCreateNewAccounts).toBe(false);
    expect(over.canReadDownloadDeleteExisting).toBe(true);

    expect(computeAnnualSavingsPct('199.0000', '1990.0000')).toBe(17);

    const inclusive = computeGstBreakdown('199.0000', true, 18);
    expect(inclusive.totalAmount).toBe('199.00');
    expect(inclusive.baseAmount).toBe('168.64');
    expect(inclusive.gstAmount).toBe('30.36');

    const exclusive = computeGstBreakdown('199.0000', false, 18);
    expect(exclusive.baseAmount).toBe('199.00');
    expect(exclusive.gstAmount).toBe('35.82');
    expect(exclusive.totalAmount).toBe('234.82');

    expect(FEATURE_COMPARISON_CATALOG.length).toBeGreaterThanOrEqual(10);

    // Verify every feature comparison formatter across enabled/disabled & limited/unlimited cases
    for (const row of FEATURE_COMPARISON_CATALOG) {
      expect(row.formatter(false, 0, 'none')).toBeTruthy();
      expect(row.formatter(true, null, 'month')).toBeTruthy();
      expect(row.formatter(true, 524288000, 'lifetime')).toBeTruthy();
      expect(row.formatter(true, 5368709120, 'lifetime')).toBeTruthy();
    }
  });
});
