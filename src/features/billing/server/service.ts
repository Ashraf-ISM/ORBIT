import 'server-only';
import { revalidatePath } from 'next/cache';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getServerEnv } from '@/lib/env';
import { mapDatabaseError, OrbitError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import {
  evaluateCheckoutEligibility,
  mapRazorpayEventToTransition,
} from '@/features/billing/domain/state-machine';
import {
  parseRazorpayWebhookPayload,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from '@/features/billing/domain/webhooks';
import {
  parseStripeWebhookPayload,
  verifyStripeWebhookSignature,
} from '@/features/billing/domain/stripe-webhooks';
import { getBillingProvider } from '@/features/billing/server/provider';
import type { WorkspaceContext } from '@/lib/auth/session';
import type { Json, PlanId, SubscriptionStatus } from '@/types/database';

export interface StartCheckoutResult {
  subscriptionId: string;
  providerSubscriptionId: string;
  razorpayKeyId: string;
  shortUrl: string | null;
  planId: PlanId;
  planName: string;
  interval: 'month' | 'year';
  amount: string;
  currency: string;
  requiresMandateReauth: boolean;
}

/**
 * Initiates a server-created Razorpay subscription checkout (BILL-02, ADR-11).
 * Inserts a `pending` subscription row; NEVER grants entitlements until a verified webhook arrives.
 */
export async function startCheckoutService(params: {
  ctx: WorkspaceContext;
  priceId: string;
}): Promise<StartCheckoutResult> {
  const { ctx, priceId } = params;
  const supabase = await createSupabaseServerClient();

  const { data: price, error: priceErr } = await supabase
    .from('plan_prices')
    .select('id, plan_id, interval, currency, amount, provider, provider_plan_id, is_active')
    .eq('id', priceId)
    .eq('is_active', true)
    .maybeSingle();

  if (priceErr) throw mapDatabaseError(priceErr);
  if (!price) {
    throw new OrbitError('NOT_FOUND', 'Selected subscription price is unavailable.');
  }

  const { data: plan } = await supabase
    .from('plans')
    .select('id, name')
    .eq('id', price.plan_id)
    .maybeSingle();

  // Check current user's active/pending subscription under RLS
  const { data: existingSubs } = await supabase
    .from('subscriptions')
    .select('id, plan_id, status, provider, price_id, current_period_end, cancel_at_period_end, provider_subscription_id')
    .in('status', ['pending', 'trialing', 'active', 'past_due', 'cancelled'])
    .order('created_at', { ascending: false })
    .limit(5);

  const activeSub = existingSubs?.[0] ?? null;
  if (
    activeSub &&
    activeSub.provider === 'manual' &&
    ['active', 'trialing'].includes(activeSub.status) &&
    (!activeSub.current_period_end || new Date(activeSub.current_period_end).getTime() > Date.now())
  ) {
    throw new OrbitError(
      'CONFLICT',
      `Your account already has complimentary ${activeSub.plan_id.toUpperCase()} access — no payment is needed. Contact the workspace administrator if you need a plan adjustment.`,
    );
  }
  let activeInterval: 'month' | 'year' | null = null;
  if (activeSub?.price_id) {
    const { data: activePrice } = await supabase
      .from('plan_prices')
      .select('interval')
      .eq('id', activeSub.price_id)
      .maybeSingle();
    activeInterval = activePrice?.interval ?? null;
  }

  const eligibility = evaluateCheckoutEligibility({
    activeSub: activeSub
      ? {
          planId: activeSub.plan_id,
          status: activeSub.status,
          priceId: activeSub.price_id,
          interval: activeInterval,
          cancelAtPeriodEnd: activeSub.cancel_at_period_end,
        }
      : null,
    targetPlanId: price.plan_id,
    targetPriceId: price.id,
    targetInterval: price.interval,
  });

  if (!eligibility.allowed) {
    throw new OrbitError('CONFLICT', eligibility.reason ?? 'Cannot start checkout for this plan.');
  }

  const provider = getBillingProvider();
  const totalCount = price.interval === 'year' ? 10 : 120; // up to 10 years of cycles
  const remoteSub = await provider.createSubscription({
    providerPlanId: price.provider_plan_id,
    userId: ctx.user.id,
    email: ctx.user.email,
    totalCount,
  });

  const admin = createSupabaseAdminClient();

  // Expire any stale pending checkout so partial unique index (one active/pending per user) stays clean
  if (activeSub && activeSub.status === 'pending') {
    await admin
      .from('subscriptions')
      .update({ status: 'expired' })
      .eq('id', activeSub.id)
      .eq('user_id', ctx.user.id)
      .eq('status', 'pending');
  }

  // If upgrading an active subscription (Plus -> Pro), schedule old subscription cancellation at period end
  // or mark metadata so webhook reconciliation cleanly avoids double-charging (ADR-11).
  const metadata: Record<string, Json> = {
    replaces_subscription_id: activeSub && activeSub.status === 'active' ? activeSub.id : null,
  };

  const { data: inserted, error: insErr } = await admin
    .from('subscriptions')
    .insert({
      user_id: ctx.user.id,
      plan_id: price.plan_id,
      status: 'pending',
      provider: 'razorpay',
      provider_customer_id: remoteSub.providerCustomerId,
      provider_subscription_id: remoteSub.providerSubscriptionId,
      price_id: price.id,
      cancel_at_period_end: false,
      metadata,
    })
    .select('id')
    .single();

  if (insErr || !inserted) {
    throw insErr ? mapDatabaseError(insErr) : new OrbitError('INTERNAL', 'Could not create pending subscription.');
  }

  const env = getServerEnv();
  revalidatePath('/settings/billing');

  return {
    subscriptionId: inserted.id,
    providerSubscriptionId: remoteSub.providerSubscriptionId,
    razorpayKeyId: env.NEXT_PUBLIC_RAZORPAY_KEY_ID || env.RAZORPAY_KEY_ID || '',
    shortUrl: remoteSub.shortUrl,
    planId: price.plan_id,
    planName: plan?.name ?? price.plan_id,
    interval: price.interval,
    amount: String(price.amount),
    currency: price.currency,
    requiresMandateReauth: Boolean(eligibility.requiresMandateReauth),
  };
}

/**
 * Cancels an active user subscription at the end of the current billing period (BILL-04).
 */
export async function cancelSubscriptionService(params: {
  ctx: WorkspaceContext;
  subscriptionId: string;
}): Promise<{ subscriptionId: string; currentPeriodEnd: string | null }> {
  const supabase = await createSupabaseServerClient();
  const { data: sub, error } = await supabase
    .from('subscriptions')
    .select('id, status, provider, provider_subscription_id, current_period_end')
    .eq('id', params.subscriptionId)
    .maybeSingle();

  if (error) throw mapDatabaseError(error);
  if (!sub) throw new OrbitError('NOT_FOUND', 'Subscription not found.');

  if (!['active', 'trialing', 'past_due', 'pending'].includes(sub.status)) {
    throw new OrbitError('CONFLICT', 'This subscription is already cancelled or expired.');
  }

  if (sub.provider === 'manual') {
    throw new OrbitError(
      'CONFLICT',
      'Complimentary plans have no recurring charges and are managed by the workspace administrator.',
    );
  }

  if (sub.provider === 'razorpay' && sub.provider_subscription_id && getBillingProvider().isConfigured()) {
    await getBillingProvider().cancelSubscription(sub.provider_subscription_id, sub.status !== 'pending');
  }

  const admin = createSupabaseAdminClient();
  const nextStatus: SubscriptionStatus = sub.status === 'pending' ? 'expired' : 'cancelled';
  const { error: updErr } = await admin
    .from('subscriptions')
    .update({
      status: nextStatus,
      cancel_at_period_end: sub.status !== 'pending',
      cancelled_at: new Date().toISOString(),
    })
    .eq('id', sub.id)
    .eq('user_id', params.ctx.user.id);

  if (updErr) throw mapDatabaseError(updErr);

  revalidatePath('/settings/billing');
  return {
    subscriptionId: sub.id,
    currentPeriodEnd: sub.current_period_end,
  };
}

/**
 * Optional client-side checkout callback signature check (UI hint only — NEVER updates entitlements).
 */
export function verifyCheckoutHintService(params: {
  razorpayPaymentId: string;
  razorpaySubscriptionId: string;
  razorpaySignature: string;
}): { signatureValid: boolean } {
  const env = getServerEnv();
  const secret = env.RAZORPAY_KEY_SECRET?.trim() ?? '';
  if (!secret) return { signatureValid: false };
  return {
    signatureValid: verifyRazorpayCheckoutSignature({
      ...params,
      keySecret: secret,
    }),
  };
}

/**
 * Authoritative Razorpay webhook processor (§4, ADR-11):
 * 1. Constant-time HMAC-SHA256 verification over raw body
 * 2. Parse normalized event + Decimal paise conversion
 * 3. Atomic row-locked, idempotent, monotonic DB apply via `internal_apply_billing_event`
 */
export async function processRazorpayWebhookService(params: {
  rawBody: string;
  signatureHeader: string | null;
  eventIdHeader: string | null;
}): Promise<{ outcome: string; eventType: string }> {
  const env = getServerEnv();
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? '';
  if (!webhookSecret || webhookSecret.includes('REPLACE_ME')) {
    throw new OrbitError('CONFIG_ERROR', 'RAZORPAY_WEBHOOK_SECRET is not configured.');
  }

  const valid = verifyRazorpayWebhookSignature(
    params.rawBody,
    params.signatureHeader,
    webhookSecret,
  );
  if (!valid) {
    throw new OrbitError('UNAUTHENTICATED', 'Invalid Razorpay webhook signature.');
  }

  const normalized = parseRazorpayWebhookPayload(params.rawBody, params.eventIdHeader);
  if (!normalized) {
    throw new OrbitError('VALIDATION', 'Malformed Razorpay webhook JSON payload.');
  }

  const admin = createSupabaseAdminClient();
  const rawPayloadJson = JSON.parse(params.rawBody) as Json;

  // Unknown event types are stored & ignored cleanly (returns 200 per spec §8)
  if (!normalized.transition.recognized) {
    await admin.from('billing_events').upsert(
      {
        provider: 'razorpay',
        provider_event_id: normalized.providerEventId,
        event_type: normalized.eventType,
        payload: rawPayloadJson,
        processed_at: new Date().toISOString(),
        error: 'unhandled_event_type_ignored',
      },
      { onConflict: 'provider,provider_event_id', ignoreDuplicates: true },
    );
    return { outcome: 'ignored', eventType: normalized.eventType };
  }

  const { data, error } = await admin.rpc('internal_apply_billing_event', {
    p_provider: 'razorpay',
    p_provider_event_id: normalized.providerEventId,
    p_event_type: normalized.eventType,
    p_event_occurred_at: normalized.occurredAtIso,
    p_raw_payload: rawPayloadJson,
    p_provider_subscription_id: normalized.providerSubscriptionId,
    p_new_status: normalized.transition.nextStatus,
    p_period_start: normalized.periodStartIso,
    p_period_end: normalized.periodEndIso,
    p_cancel_at_period_end: normalized.transition.cancelAtPeriodEnd,
    p_mark_authenticated: normalized.transition.markAuthenticated,
    p_provider_payment_id: normalized.providerPaymentId,
    p_payment_amount: normalized.paymentAmountDecimal,
    p_payment_currency: normalized.paymentCurrency,
    p_payment_status: normalized.transition.paymentStatus,
    p_paid_at: normalized.paidAtIso,
    p_provider_invoice_id: normalized.providerInvoiceId,
    p_revoke_on_full_refund: normalized.isFullRefund,
  });

  if (error) {
    logger.error({ err: error, eventType: normalized.eventType }, 'billing.webhook_apply_failed');
    throw mapDatabaseError(error);
  }

  const row = Array.isArray(data) ? data[0] : null;
  return {
    outcome: row?.outcome ?? 'processed',
    eventType: normalized.eventType,
  };
}

/**
 * 15-minute reconciliation job (ADR-08 Phase 6 resolution & §4):
 * Expires abandoned pending/grace/cancelled subs and polls Razorpay for stuck subscriptions.
 */
export async function reconcileSubscriptionsService(): Promise<{
  expiredCount: number;
  polledCount: number;
  reconciledCount: number;
}> {
  const admin = createSupabaseAdminClient();
  const { data: expiredCountRaw, error: expErr } = await admin.rpc(
    'internal_expire_stale_subscriptions',
  );
  if (expErr) throw mapDatabaseError(expErr);
  const expiredCount = Number(expiredCountRaw ?? 0);

  const provider = getBillingProvider();
  if (!provider.isConfigured()) {
    return { expiredCount, polledCount: 0, reconciledCount: 0 };
  }

  const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { data: candidates } = await admin
    .from('subscriptions')
    .select('id, provider, provider_subscription_id, status, updated_at, current_period_end')
    .eq('provider', 'razorpay')
    .in('status', ['pending', 'active', 'past_due'])
    .not('provider_subscription_id', 'is', null)
    .limit(30);

  const nowMs = Date.now();
  const staleSubs = (candidates ?? []).filter((s) => {
    if (s.status === 'pending') return s.updated_at < tenMinAgo;
    if (s.current_period_end) return new Date(s.current_period_end).getTime() < nowMs;
    return false;
  });

  let reconciledCount = 0;
  for (const sub of staleSubs) {
    if (!sub.provider_subscription_id) continue;
    try {
      const snap = await provider.fetchSubscription(sub.provider_subscription_id);
      const mappedEvent =
        snap.providerStatus === 'active'
          ? 'subscription.activated'
          : snap.providerStatus === 'authenticated'
            ? 'subscription.authenticated'
            : snap.providerStatus === 'halted' || snap.providerStatus === 'pending'
              ? 'subscription.halted'
              : snap.providerStatus === 'cancelled'
                ? 'subscription.cancelled'
                : snap.providerStatus === 'completed'
                  ? 'subscription.completed'
                  : null;

      if (!mappedEvent) continue;
      const transition = mapRazorpayEventToTransition(mappedEvent);
      const nowIso = new Date().toISOString();

      await admin.rpc('internal_apply_billing_event', {
        p_provider: 'razorpay',
        p_provider_event_id: `reconcile_${sub.provider_subscription_id}_${snap.providerStatus}_${nowIso.slice(0, 16)}`,
        p_event_type: mappedEvent,
        p_event_occurred_at: nowIso,
        p_raw_payload: { source: 'reconcile', snapshot: snap } as unknown as Json,
        p_provider_subscription_id: sub.provider_subscription_id,
        p_new_status: transition.nextStatus,
        p_period_start: snap.currentStartIso,
        p_period_end: snap.currentEndIso,
        p_cancel_at_period_end: transition.cancelAtPeriodEnd,
        p_mark_authenticated: transition.markAuthenticated,
      });
      reconciledCount += 1;
    } catch (err) {
      logger.warn({ err, subscriptionId: sub.id }, 'billing.reconcile_item_failed');
    }
  }

  return {
    expiredCount,
    polledCount: staleSubs.length,
    reconciledCount,
  };
}

/**
 * Verifies & applies international Stripe webhook events idempotently via the shared
 * row-locked PostgreSQL `internal_apply_billing_event('stripe', ...)` processor.
 */
export async function processStripeWebhookService(params: {
  rawBody: string;
  signatureHeader: string | null;
}): Promise<{ outcome: string; eventType: string }> {
  const env = getServerEnv();
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim() ?? '';
  if (!webhookSecret || webhookSecret.includes('REPLACE_ME')) {
    throw new OrbitError('CONFIG_ERROR', 'Stripe webhook secret is not configured.');
  }

  const valid = verifyStripeWebhookSignature({
    rawBody: params.rawBody,
    signatureHeader: params.signatureHeader,
    webhookSecret,
  });
  if (!valid) {
    logger.warn({ provider: 'stripe' }, 'billing.webhook_invalid_signature');
    throw new OrbitError('UNAUTHENTICATED', 'Invalid Stripe webhook signature.');
  }

  const normalized = parseStripeWebhookPayload(params.rawBody);
  if (!normalized) {
    throw new OrbitError('VALIDATION', 'Malformed Stripe webhook payload.');
  }

  if (!normalized.transition.recognized) {
    return { outcome: 'ignored_event', eventType: normalized.eventType };
  }

  let rawJson: Json = {};
  try {
    rawJson = JSON.parse(params.rawBody) as Json;
  } catch {
    rawJson = {};
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc('internal_apply_billing_event', {
    p_provider: 'stripe',
    p_provider_event_id: normalized.providerEventId,
    p_event_type: normalized.eventType,
    p_event_occurred_at: normalized.occurredAtIso,
    p_raw_payload: rawJson,
    p_provider_subscription_id: normalized.providerSubscriptionId,
    p_new_status: normalized.transition.nextStatus,
    p_period_start: normalized.periodStartIso,
    p_period_end: normalized.periodEndIso,
    p_cancel_at_period_end: normalized.transition.cancelAtPeriodEnd,
    p_mark_authenticated: normalized.transition.markAuthenticated,
    p_provider_payment_id: normalized.providerPaymentId,
    p_payment_amount: normalized.paymentAmountDecimal,
    p_payment_currency: normalized.paymentCurrency,
    p_payment_status: normalized.transition.paymentStatus,
    p_paid_at: normalized.paidAtIso,
    p_provider_invoice_id: normalized.providerInvoiceId,
    p_revoke_on_full_refund: normalized.isFullRefund,
  });

  if (error) {
    logger.error({ err: error, eventType: normalized.eventType }, 'billing.stripe_webhook_failed');
    throw mapDatabaseError(error);
  }

  const row = Array.isArray(data) ? data[0] : null;
  return {
    outcome: row?.outcome ?? 'processed',
    eventType: normalized.eventType,
  };
}
