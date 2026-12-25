import { describe, expect, it } from 'vitest';
import { sanitizeNextPath } from '@/lib/auth/redirects';
import { enforceBffCookieOptions } from '@/lib/supabase/cookie-options';
import { resolveEffectivePlan } from '@/lib/entitlements';
import { signUpSchema } from '@/features/auth/schemas';
import { deleteAccountSchema, updateProfileSchema } from '@/features/settings/schemas';

describe('Security & Auth Contracts (ADR-03, ADR-05)', () => {
  it('blocks open redirects in sanitizeNextPath', () => {
    expect(sanitizeNextPath('/finance/transactions?type=expense')).toBe(
      '/finance/transactions?type=expense',
    );
    expect(sanitizeNextPath('https://evil.example/phish')).toBe('/dashboard');
    expect(sanitizeNextPath('//evil.example/phish')).toBe('/dashboard');
    expect(sanitizeNextPath('/\\evil.example')).toBe('/dashboard');
    expect(sanitizeNextPath('javascript:alert(1)')).toBe('/dashboard');
    expect(sanitizeNextPath('/ok\r\nSet-Cookie: a=b')).toBe('/dashboard');
  });

  it('always enforces httpOnly: true & SameSite=Lax on BFF cookies (ADR-03)', () => {
    const opts = enforceBffCookieOptions({ httpOnly: false, sameSite: 'none', maxAge: 3600 });
    expect(opts.httpOnly).toBe(true);
    expect(opts.sameSite).toBe('lax');
    expect(opts.path).toBe('/');
    expect(opts.maxAge).toBe(3600);
  });

  it('requires 18+ and separate ToS and Privacy Policy consents on signup (ADR-05)', () => {
    const missingPrivacy = signUpSchema.safeParse({
      displayName: 'Riya',
      email: 'riya@example.com',
      password: 'SecurePassword123',
      ageConfirmed: true,
      acceptTerms: true,
      acceptPrivacy: false,
    });
    expect(missingPrivacy.success).toBe(false);

    const valid = signUpSchema.safeParse({
      displayName: 'Riya',
      email: 'riya@example.com',
      password: 'SecurePassword123',
      ageConfirmed: true,
      acceptTerms: true,
      acceptPrivacy: true,
    });
    expect(valid.success).toBe(true);
  });

  it('validates profile timezone and delete-account confirmation strictly', () => {
    expect(
      updateProfileSchema.safeParse({
        displayName: 'Riya',
        timezone: 'Invalid/Zone',
        defaultCurrency: 'INR',
        locale: 'en-IN',
        weekStart: 1,
      }).success,
    ).toBe(false);

    expect(
      deleteAccountSchema.safeParse({ password: 'secret', confirmation: 'delete' }).success,
    ).toBe(false);
    expect(
      deleteAccountSchema.safeParse({ password: 'secret', confirmation: 'DELETE' }).success,
    ).toBe(true);
  });
});

describe('Entitlement Plan Resolution Matrix', () => {
  const now = new Date('2026-12-26T12:00:00Z');

  it('defaults to free when no subscription exists', () => {
    expect(resolveEffectivePlan(null, now)).toEqual({ planId: 'free', status: 'active' });
  });

  it('grants active and trialing subscriptions immediately', () => {
    expect(
      resolveEffectivePlan(
        { planId: 'plus', status: 'active', currentPeriodEnd: null, cancelAtPeriodEnd: false },
        now,
      ),
    ).toEqual({ planId: 'plus', status: 'active' });
  });

  it('honors 7-day grace window for past_due and reverts to free afterward', () => {
    const withinGrace = new Date('2026-12-22T12:00:00Z'); // 4 days ago
    const expiredGrace = new Date('2026-12-15T12:00:00Z'); // 11 days ago

    expect(
      resolveEffectivePlan(
        { planId: 'pro', status: 'past_due', currentPeriodEnd: withinGrace, cancelAtPeriodEnd: false },
        now,
      ),
    ).toEqual({ planId: 'pro', status: 'past_due' });

    expect(
      resolveEffectivePlan(
        { planId: 'pro', status: 'past_due', currentPeriodEnd: expiredGrace, cancelAtPeriodEnd: false },
        now,
      ),
    ).toEqual({ planId: 'free', status: 'active' });
  });

  it('keeps access until current_period_end when cancel_at_period_end is true', () => {
    const future = new Date('2027-01-05T00:00:00Z');
    const past = new Date('2026-12-20T00:00:00Z');

    expect(
      resolveEffectivePlan(
        { planId: 'plus', status: 'cancelled', currentPeriodEnd: future, cancelAtPeriodEnd: true },
        now,
      ),
    ).toEqual({ planId: 'plus', status: 'cancelled' });

    expect(
      resolveEffectivePlan(
        { planId: 'plus', status: 'cancelled', currentPeriodEnd: past, cancelAtPeriodEnd: true },
        now,
      ),
    ).toEqual({ planId: 'free', status: 'active' });
  });
});
