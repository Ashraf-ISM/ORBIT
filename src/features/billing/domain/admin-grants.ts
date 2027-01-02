import type { PlanId, SubscriptionStatus } from '@/types/database';

export type GrantPlanId = 'plus' | 'pro';
export type GrantDuration = 'lifetime' | '30d' | '90d' | '1y';

export const GRANT_PLAN_OPTIONS: readonly {
  id: GrantPlanId;
  label: string;
  summary: string;
}[] = [
  {
    id: 'pro',
    label: 'Pro',
    summary: 'Full access: 1,500 AI msgs/mo, 20 GB Vault, monthly reports, automations & priority support.',
  },
  {
    id: 'plus',
    label: 'Plus',
    summary: '400 AI msgs/mo, 5 GB Vault, weekly AI reviews, advanced analytics & unlimited accounts.',
  },
] as const;

export const GRANT_DURATION_OPTIONS: readonly {
  id: GrantDuration;
  label: string;
  days: number | null;
}[] = [
  { id: 'lifetime', label: 'Lifetime (no expiry)', days: null },
  { id: '30d', label: '30 days', days: 30 },
  { id: '90d', label: '90 days', days: 90 },
  { id: '1y', label: '1 year (365 days)', days: 365 },
] as const;

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Parses a comma-, semicolon-, or whitespace-separated list of owner admin emails.
 * Fail-closed: returns an empty set when unset or blank.
 */
export function parseAdminEmails(raw: string | undefined | null): Set<string> {
  const result = new Set<string>();
  if (!raw) return result;
  for (const token of raw.split(/[,;\s]+/)) {
    const normalized = token.trim().toLowerCase();
    if (normalized && SIMPLE_EMAIL_RE.test(normalized)) {
      result.add(normalized);
    }
  }
  return result;
}

/**
 * Fail-closed check whether `email` is listed in `rawAdminEmails`.
 */
export function isAdminEmail(
  email: string | null | undefined,
  rawAdminEmails: string | undefined | null,
): boolean {
  if (!email || !rawAdminEmails) return false;
  const normalized = email.trim().toLowerCase();
  if (!SIMPLE_EMAIL_RE.test(normalized)) return false;
  return parseAdminEmails(rawAdminEmails).has(normalized);
}

/**
 * Computes the ISO timestamp for a complimentary grant end date, or `null` for lifetime access.
 */
export function computeGrantPeriodEnd(duration: GrantDuration, now: Date = new Date()): string | null {
  const option = GRANT_DURATION_OPTIONS.find((opt) => opt.id === duration);
  if (!option || option.days === null) return null;
  const end = new Date(now.getTime() + option.days * 24 * 60 * 60 * 1000);
  return end.toISOString();
}

export interface ExistingSubscriptionCandidate {
  id: string;
  planId: PlanId;
  status: SubscriptionStatus;
  provider: 'razorpay' | 'stripe' | 'manual';
  currentPeriodEnd: string | null;
}

export type ManualGrantDecision =
  | { action: 'block_paid_conflict'; reason: string }
  | { action: 'update_manual'; subscriptionId: string }
  | { action: 'expire_and_insert'; previousSubscriptionId: string }
  | { action: 'insert_new' };

/**
 * Determines how a complimentary grant should interact with an existing active/pending row
 * while respecting `subscriptions_one_active_per_user_idx` and protecting live paid billing.
 */
export function evaluateManualGrantTarget(params: {
  activeSub: ExistingSubscriptionCandidate | null;
  latestSubId: string | null;
  now?: Date;
}): ManualGrantDecision {
  const { activeSub, latestSubId } = params;
  if (!activeSub) {
    return { action: 'insert_new' };
  }

  if (
    activeSub.provider !== 'manual' &&
    ['active', 'trialing', 'past_due'].includes(activeSub.status)
  ) {
    return {
      action: 'block_paid_conflict',
      reason: `This user already has a paid ${activeSub.provider} subscription (${activeSub.planId}, ${activeSub.status}). Ask them to cancel paid billing first so they are not double-charged.`,
    };
  }

  if (activeSub.status === 'pending') {
    return {
      action: 'expire_and_insert',
      previousSubscriptionId: activeSub.id,
    };
  }

  if (activeSub.provider === 'manual' && ['active', 'trialing'].includes(activeSub.status)) {
    // If the active manual row is already the newest subscription row, update in-place cleanly.
    // Otherwise expire it and insert a fresh row so `ORDER BY created_at DESC LIMIT 1` selects it.
    if (latestSubId === activeSub.id) {
      return {
        action: 'update_manual',
        subscriptionId: activeSub.id,
      };
    }
    return {
      action: 'expire_and_insert',
      previousSubscriptionId: activeSub.id,
    };
  }

  return { action: 'insert_new' };
}

export function isManualGrantExpired(
  sub: {
    provider: 'razorpay' | 'stripe' | 'manual';
    status: SubscriptionStatus;
    currentPeriodEnd: string | null;
  },
  now: Date = new Date(),
): boolean {
  if (sub.provider !== 'manual') return false;
  if (!['active', 'trialing'].includes(sub.status)) return false;
  if (!sub.currentPeriodEnd) return false;
  return now.getTime() > new Date(sub.currentPeriodEnd).getTime();
}

export interface ManualGrantMetadata {
  grantedByEmail: string | null;
  recipientEmail: string | null;
  reason: string | null;
  duration: GrantDuration | null;
  revokedByEmail: string | null;
  revokedAt: string | null;
}

export function extractManualGrantMetadata(metadata: unknown): ManualGrantMetadata {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    return {
      grantedByEmail: null,
      recipientEmail: null,
      reason: null,
      duration: null,
      revokedByEmail: null,
      revokedAt: null,
    };
  }
  const obj = metadata as Record<string, unknown>;
  const asStr = (val: unknown): string | null =>
    typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
  const rawDuration = asStr(obj.duration);
  const duration: GrantDuration | null =
    rawDuration === 'lifetime' ||
    rawDuration === '30d' ||
    rawDuration === '90d' ||
    rawDuration === '1y'
      ? rawDuration
      : null;

  return {
    grantedByEmail: asStr(obj.granted_by_email),
    recipientEmail: asStr(obj.recipient_email),
    reason: asStr(obj.reason),
    duration,
    revokedByEmail: asStr(obj.revoked_by_email),
    revokedAt: asStr(obj.revoked_at),
  };
}

