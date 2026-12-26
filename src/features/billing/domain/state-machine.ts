import type { PlanId, SubscriptionStatus } from '@/types/database';

/**
 * Pure SaaS subscription state machine, monotonic event guard, plan-change classifier,
 * and graceful over-quota downgrade policy (docs/architecture/11-subscriptions-and-entitlements.md; ADR-11).
 */

export const PLAN_RANK: Record<PlanId, number> = {
  free: 0,
  plus: 1,
  pro: 2,
};

export type PlanChangeKind =
  | 'new_subscription'
  | 'upgrade'
  | 'downgrade'
  | 'interval_switch'
  | 'same';

export function classifyPlanChange(params: {
  currentPlanId: PlanId;
  currentStatus: SubscriptionStatus | null;
  currentInterval: 'month' | 'year' | null;
  targetPlanId: PlanId;
  targetInterval: 'month' | 'year';
}): PlanChangeKind {
  const hasPaidActive =
    params.currentPlanId !== 'free' &&
    params.currentStatus !== null &&
    ['active', 'trialing', 'past_due', 'cancelled'].includes(params.currentStatus);

  if (!hasPaidActive) {
    return 'new_subscription';
  }

  if (PLAN_RANK[params.targetPlanId] > PLAN_RANK[params.currentPlanId]) {
    return 'upgrade';
  }

  if (PLAN_RANK[params.targetPlanId] < PLAN_RANK[params.currentPlanId]) {
    return 'downgrade';
  }

  if (params.currentInterval && params.currentInterval !== params.targetInterval) {
    return 'interval_switch';
  }

  return 'same';
}

export interface CheckoutGuardResult {
  allowed: boolean;
  reason?: string;
  requiresMandateReauth?: boolean;
}

/**
 * Resubscribe overlap & upgrade/downgrade guard (ADR-11):
 * - Prevents creating duplicate overlapping active subscriptions on the same price.
 * - Flags India UPI Autopay mandate re-authorization on Plus -> Pro upgrades.
 * - Guides active Pro -> Plus downgrades to cancel at cycle end rather than double-charging.
 */
export function evaluateCheckoutEligibility(params: {
  activeSub: {
    planId: PlanId;
    status: SubscriptionStatus;
    priceId: string | null;
    interval: 'month' | 'year' | null;
    cancelAtPeriodEnd: boolean;
  } | null;
  targetPlanId: PlanId;
  targetPriceId: string;
  targetInterval: 'month' | 'year';
}): CheckoutGuardResult {
  if (!params.activeSub || params.activeSub.status === 'expired') {
    return { allowed: true };
  }

  const { activeSub } = params;

  if (activeSub.status === 'pending') {
    return {
      allowed: true,
      reason: 'Replaces your incomplete pending checkout.',
    };
  }

  if (activeSub.status === 'cancelled' && activeSub.cancelAtPeriodEnd) {
    return {
      allowed: false,
      reason:
        'Your current subscription is scheduled to end at the close of this billing cycle. You can start a new plan right after it expires to avoid overlapping charges.',
    };
  }

  if (activeSub.priceId === params.targetPriceId && activeSub.status === 'active') {
    return {
      allowed: false,
      reason: 'You are already subscribed to this exact plan and billing interval.',
    };
  }

  const change = classifyPlanChange({
    currentPlanId: activeSub.planId,
    currentStatus: activeSub.status,
    currentInterval: activeSub.interval,
    targetPlanId: params.targetPlanId,
    targetInterval: params.targetInterval,
  });

  if (change === 'downgrade') {
    return {
      allowed: false,
      reason:
        'To move from Pro to Plus without double-billing, cancel your current Pro renewal first — your Pro access continues until period end, after which you can select Plus.',
    };
  }

  if (change === 'upgrade' || change === 'interval_switch') {
    return {
      allowed: true,
      requiresMandateReauth: true,
      reason:
        'Upgrading or switching billing intervals requires authorizing a new UPI Autopay / card mandate. Your previous subscription will be cancelled automatically once activated.',
    };
  }

  return { allowed: true };
}

export function isStaleBillingEvent(params: {
  lastAppliedEventIso: string | null;
  incomingEventIso: string;
  eventType: string;
}): boolean {
  if (!params.lastAppliedEventIso) return false;
  // Refund revocations always apply even if dated close to renewal
  if (params.eventType === 'refund.processed') return false;
  return new Date(params.incomingEventIso).getTime() < new Date(params.lastAppliedEventIso).getTime();
}

export interface BillingEventTransition {
  recognized: boolean;
  nextStatus: SubscriptionStatus | null;
  cancelAtPeriodEnd: boolean | null;
  markAuthenticated: boolean;
  paymentStatus: 'captured' | 'failed' | 'refunded' | null;
  revokeOnFullRefund: boolean;
}

/**
 * Maps all 11 supported Razorpay webhook events into deterministic subscription
 * & payment state transitions (docs/architecture/11-subscriptions-and-entitlements.md §4–5).
 */
export function mapRazorpayEventToTransition(eventType: string): BillingEventTransition {
  switch (eventType) {
    case 'subscription.authenticated':
      return {
        recognized: true,
        nextStatus: 'pending',
        cancelAtPeriodEnd: false,
        markAuthenticated: true,
        paymentStatus: null,
        revokeOnFullRefund: false,
      };
    case 'subscription.activated':
    case 'subscription.resumed':
      return {
        recognized: true,
        nextStatus: 'active',
        cancelAtPeriodEnd: false,
        markAuthenticated: false,
        paymentStatus: null,
        revokeOnFullRefund: false,
      };
    case 'subscription.charged':
      return {
        recognized: true,
        nextStatus: 'active',
        cancelAtPeriodEnd: false,
        markAuthenticated: false,
        paymentStatus: 'captured',
        revokeOnFullRefund: false,
      };
    case 'subscription.pending':
    case 'subscription.halted':
      return {
        recognized: true,
        nextStatus: 'past_due',
        cancelAtPeriodEnd: null,
        markAuthenticated: false,
        paymentStatus: null,
        revokeOnFullRefund: false,
      };
    case 'payment.failed':
      return {
        recognized: true,
        nextStatus: 'past_due',
        cancelAtPeriodEnd: null,
        markAuthenticated: false,
        paymentStatus: 'failed',
        revokeOnFullRefund: false,
      };
    case 'subscription.cancelled':
      return {
        recognized: true,
        nextStatus: 'cancelled',
        cancelAtPeriodEnd: true,
        markAuthenticated: false,
        paymentStatus: null,
        revokeOnFullRefund: false,
      };
    case 'subscription.completed':
    case 'subscription.paused':
      return {
        recognized: true,
        nextStatus: 'expired',
        cancelAtPeriodEnd: true,
        markAuthenticated: false,
        paymentStatus: null,
        revokeOnFullRefund: false,
      };
    case 'refund.processed':
      return {
        recognized: true,
        nextStatus: null,
        cancelAtPeriodEnd: null,
        markAuthenticated: false,
        paymentStatus: 'refunded',
        revokeOnFullRefund: true,
      };
    default:
      return {
        recognized: false,
        nextStatus: null,
        cancelAtPeriodEnd: null,
        markAuthenticated: false,
        paymentStatus: null,
        revokeOnFullRefund: false,
      };
  }
}

export interface OverQuotaPolicyState {
  isOverStorageQuota: boolean;
  isOverAccountsLimit: boolean;
  canUploadNewDocuments: boolean;
  canCreateNewAccounts: boolean;
  canReadDownloadDeleteExisting: true;
}

/**
 * Graceful downgrade & over-limit policy (§6):
 * Never deletes user data; existing records stay readable, downloadable, and deletable.
 */
export function evaluateOverQuotaAccess(params: {
  storageUsedBytes: number;
  storageLimitBytes: number | null;
  activeAccountsCount: number;
  accountsLimit: number | null;
}): OverQuotaPolicyState {
  const isOverStorageQuota =
    params.storageLimitBytes !== null && params.storageUsedBytes >= params.storageLimitBytes;
  const isOverAccountsLimit =
    params.accountsLimit !== null && params.activeAccountsCount >= params.accountsLimit;

  return {
    isOverStorageQuota,
    isOverAccountsLimit,
    canUploadNewDocuments: !isOverStorageQuota,
    canCreateNewAccounts: !isOverAccountsLimit,
    canReadDownloadDeleteExisting: true,
  };
}
