import { describe, expect, it } from 'vitest';
import {
  computeGrantPeriodEnd,
  evaluateManualGrantTarget,
  extractManualGrantMetadata,
  GRANT_DURATION_OPTIONS,
  GRANT_PLAN_OPTIONS,
  isAdminEmail,
  isManualGrantExpired,
  parseAdminEmails,
} from '@/features/billing/domain/admin-grants';
import {
  grantComplimentaryPlanSchema,
  revokeComplimentaryPlanSchema,
} from '@/features/billing/schemas';
import { resolveEffectivePlan } from '@/lib/entitlements';

describe('Owner Complimentary Plan Grants — Authorization & Pure Domain Rules', () => {
  it('parses ORBIT_ADMIN_EMAILS safely and fails closed when empty or invalid', () => {
    expect(parseAdminEmails(undefined).size).toBe(0);
    expect(parseAdminEmails('').size).toBe(0);
    expect(parseAdminEmails('   , ;  not-an-email ').size).toBe(0);

    const parsed = parseAdminEmails(' Owner@Example.COM, second@orbit.app;\nthird@orbit.app ');
    expect(parsed.size).toBe(3);
    expect(parsed.has('owner@example.com')).toBe(true);
    expect(parsed.has('second@orbit.app')).toBe(true);
    expect(parsed.has('third@orbit.app')).toBe(true);

    // Fail-closed checks
    expect(isAdminEmail('owner@example.com', undefined)).toBe(false);
    expect(isAdminEmail('owner@example.com', '')).toBe(false);
    expect(isAdminEmail('', 'owner@example.com')).toBe(false);
    expect(isAdminEmail('stranger@example.com', 'owner@example.com')).toBe(false);
    expect(isAdminEmail('OWNER@EXAMPLE.COM ', 'owner@example.com')).toBe(true);
  });

  it('computes exact complimentary period end timestamps for lifetime, 30d, 90d, and 1y', () => {
    const base = new Date('2027-01-01T00:00:00.000Z');
    expect(computeGrantPeriodEnd('lifetime', base)).toBeNull();
    expect(computeGrantPeriodEnd('30d', base)).toBe('2027-01-31T00:00:00.000Z');
    expect(computeGrantPeriodEnd('90d', base)).toBe('2027-04-01T00:00:00.000Z');
    expect(computeGrantPeriodEnd('1y', base)).toBe('2028-01-01T00:00:00.000Z');

    expect(GRANT_PLAN_OPTIONS.map((p) => p.id)).toEqual(['pro', 'plus']);
    expect(GRANT_DURATION_OPTIONS.map((d) => d.id)).toEqual(['lifetime', '30d', '90d', '1y']);
  });

  it('protects active paid Razorpay/Stripe subscriptions while allowing manual updates & pending cleanup', () => {
    // No active subscription -> insert new
    expect(
      evaluateManualGrantTarget({ activeSub: null, latestSubId: null }),
    ).toEqual({ action: 'insert_new' });

    // Active paid Razorpay subscription -> block to avoid double-billing conflict
    const paidBlocked = evaluateManualGrantTarget({
      activeSub: {
        id: 'sub-paid-1',
        planId: 'plus',
        status: 'active',
        provider: 'razorpay',
        currentPeriodEnd: '2027-02-01T00:00:00.000Z',
      },
      latestSubId: 'sub-paid-1',
    });
    expect(paidBlocked.action).toBe('block_paid_conflict');

    // Past-due paid Stripe subscription -> block
    const stripeBlocked = evaluateManualGrantTarget({
      activeSub: {
        id: 'sub-stripe-1',
        planId: 'pro',
        status: 'past_due',
        provider: 'stripe',
        currentPeriodEnd: '2027-02-01T00:00:00.000Z',
      },
      latestSubId: 'sub-stripe-1',
    });
    expect(stripeBlocked.action).toBe('block_paid_conflict');

    // Abandoned pending checkout -> expire old pending & insert fresh manual grant
    expect(
      evaluateManualGrantTarget({
        activeSub: {
          id: 'sub-pending-1',
          planId: 'pro',
          status: 'pending',
          provider: 'razorpay',
          currentPeriodEnd: null,
        },
        latestSubId: 'sub-pending-1',
      }),
    ).toEqual({ action: 'expire_and_insert', previousSubscriptionId: 'sub-pending-1' });

    // Active manual grant that is already the latest row -> update in-place
    expect(
      evaluateManualGrantTarget({
        activeSub: {
          id: 'sub-manual-1',
          planId: 'plus',
          status: 'active',
          provider: 'manual',
          currentPeriodEnd: null,
        },
        latestSubId: 'sub-manual-1',
      }),
    ).toEqual({ action: 'update_manual', subscriptionId: 'sub-manual-1' });

    // Active manual grant that is NOT the newest row -> expire old & insert fresh so latest row wins
    expect(
      evaluateManualGrantTarget({
        activeSub: {
          id: 'sub-manual-old',
          planId: 'plus',
          status: 'active',
          provider: 'manual',
          currentPeriodEnd: null,
        },
        latestSubId: 'sub-newer-expired',
      }),
    ).toEqual({ action: 'expire_and_insert', previousSubscriptionId: 'sub-manual-old' });
  });

  it('detects manual grant expiry and mirrors SQL current_entitlements() in resolveEffectivePlan', () => {
    const now = new Date('2027-02-15T12:00:00.000Z');

    // Lifetime manual Pro stays active forever
    expect(
      isManualGrantExpired(
        { provider: 'manual', status: 'active', currentPeriodEnd: null },
        now,
      ),
    ).toBe(false);
    expect(
      resolveEffectivePlan(
        {
          planId: 'pro',
          status: 'active',
          provider: 'manual',
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
        },
        now,
      ),
    ).toEqual({ planId: 'pro', status: 'active' });

    // Future-dated manual Plus stays active
    expect(
      resolveEffectivePlan(
        {
          planId: 'plus',
          status: 'active',
          provider: 'manual',
          currentPeriodEnd: new Date('2027-03-01T00:00:00.000Z'),
          cancelAtPeriodEnd: false,
        },
        now,
      ),
    ).toEqual({ planId: 'plus', status: 'active' });

    // Past-dated manual Pro immediately expires to Free
    expect(
      isManualGrantExpired(
        { provider: 'manual', status: 'active', currentPeriodEnd: '2027-02-10T00:00:00.000Z' },
        now,
      ),
    ).toBe(true);
    expect(
      resolveEffectivePlan(
        {
          planId: 'pro',
          status: 'active',
          provider: 'manual',
          currentPeriodEnd: new Date('2027-02-10T00:00:00.000Z'),
          cancelAtPeriodEnd: false,
        },
        now,
      ),
    ).toEqual({ planId: 'free', status: 'active' });

    // Revoked manual grant (cancelled, cancelAtPeriodEnd=false) immediately resolves to Free
    expect(
      resolveEffectivePlan(
        {
          planId: 'pro',
          status: 'cancelled',
          provider: 'manual',
          currentPeriodEnd: now,
          cancelAtPeriodEnd: false,
        },
        now,
      ),
    ).toEqual({ planId: 'free', status: 'active' });
  });

  it('extracts manual grant metadata safely and validates Zod input schemas', () => {
    expect(extractManualGrantMetadata(null)).toEqual({
      grantedByEmail: null,
      recipientEmail: null,
      reason: null,
      duration: null,
      revokedByEmail: null,
      revokedAt: null,
    });

    expect(
      extractManualGrantMetadata({
        granted_by_email: 'owner@orbit.app',
        recipient_email: 'brother@gmail.com',
        reason: 'Family Pro access',
        duration: 'lifetime',
      }),
    ).toEqual({
      grantedByEmail: 'owner@orbit.app',
      recipientEmail: 'brother@gmail.com',
      reason: 'Family Pro access',
      duration: 'lifetime',
      revokedByEmail: null,
      revokedAt: null,
    });

    const validGrant = grantComplimentaryPlanSchema.safeParse({
      email: '  Friend@Gmail.COM ',
      planId: 'pro',
      duration: 'lifetime',
      note: 'Founding tester',
    });
    expect(validGrant.success).toBe(true);
    if (validGrant.success) {
      expect(validGrant.data.email).toBe('friend@gmail.com');
    }

    expect(
      grantComplimentaryPlanSchema.safeParse({
        email: 'bad-email',
        planId: 'pro',
        duration: 'lifetime',
      }).success,
    ).toBe(false);

    expect(
      grantComplimentaryPlanSchema.safeParse({
        email: 'friend@gmail.com',
        planId: 'free',
        duration: 'lifetime',
      }).success,
    ).toBe(false);

    expect(
      revokeComplimentaryPlanSchema.safeParse({
        subscriptionId: '00000000-0000-4000-8000-000000000001',
      }).success,
    ).toBe(true);
    expect(revokeComplimentaryPlanSchema.safeParse({ subscriptionId: 'not-a-uuid' }).success).toBe(
      false,
    );
  });
});

