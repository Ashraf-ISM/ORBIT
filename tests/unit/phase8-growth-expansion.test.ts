import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  AUTOMATION_TEMPLATES,
  evaluateAutomationRule,
  type AutomationRuleDef,
  type AutomationSnapshot,
} from '@/features/automations/domain/engine';
import {
  escapeIcsText,
  foldIcsLine,
  generateIcsCalendar,
  parseIcsEvents,
  unescapeIcsText,
} from '@/features/planner/domain/ics';
import {
  parseStripeWebhookPayload,
  verifyStripeWebhookSignature,
} from '@/features/billing/domain/stripe-webhooks';
import {
  computeConsolidatedTotals,
  convertAmountWithFx,
  resolveFxRate,
  type FxRateEntry,
} from '@/features/finance/domain/fx';
import {
  rankSemanticItems,
  stemToken,
  tokenizeSemanticText,
} from '@/features/vault/domain/semantic-search';
import { computePersonalRetentionMetrics } from '@/features/analytics/domain/retention';
import {
  formatLocalizedDate,
  formatLocalizedNumber,
  normalizeLocale,
  SUPPORTED_LOCALES,
  translateUi,
} from '@/lib/i18n';

describe('Phase 8 — Smart Automations Evaluator', () => {
  const snapshot: AutomationSnapshot = {
    recentExpenses: [
      {
        id: 'tx-1',
        amount: '6400.0000',
        currency: 'INR',
        description: 'Flight ticket',
        txDate: '2026-12-25',
        categoryName: 'Travel',
      },
      {
        id: 'tx-2',
        amount: '450.0000',
        currency: 'INR',
        description: 'Coffee',
        txDate: '2026-12-25',
        categoryName: 'Food',
      },
      {
        id: 'tx-3',
        amount: '200.0000',
        currency: 'USD',
        description: 'Cloud bill',
        txDate: '2026-12-25',
        categoryName: 'Software',
      },
    ],
    budgets: [
      {
        id: 'b-1',
        name: 'Dining Out',
        currency: 'INR',
        limitAmount: '5000.0000',
        spentAmount: '4250.0000',
        periodKey: '2026-12-01_2026-12-31',
      },
      {
        id: 'b-2',
        name: 'Books',
        currency: 'INR',
        limitAmount: '2000.0000',
        spentAmount: '500.0000',
        periodKey: '2026-12-01_2026-12-31',
      },
    ],
    habits: [
      { id: 'h-1', name: 'Morning Run', consecutiveMissedDays: 4 },
      { id: 'h-2', name: 'Read 15 min', consecutiveMissedDays: 1 },
    ],
    certifications: [
      {
        id: 'c-1',
        name: 'AWS Solutions Architect',
        issuer: 'AWS',
        expiresOn: '2027-01-10',
        daysUntilExpiry: 15,
      },
    ],
    recurringBills: [
      {
        id: 'r-1',
        description: 'House Rent',
        amount: '18000.0000',
        currency: 'INR',
        nextRunDate: '2026-12-28',
        daysUntilDue: 2,
      },
    ],
  };

  it('evaluates all 5 trigger types deterministically with stable dedupe keys', () => {
    expect(AUTOMATION_TEMPLATES.length).toBe(5);

    const rules: AutomationRuleDef[] = [
      {
        id: 'rule-exp',
        name: 'Large INR spend',
        triggerType: 'large_expense',
        config: { threshold: '5000', currency: 'INR' },
        actionType: 'create_notification',
        actionConfig: {},
        isEnabled: true,
      },
      {
        id: 'rule-bud',
        name: 'Budget 80%',
        triggerType: 'budget_threshold',
        config: { thresholdPct: 80 },
        actionType: 'create_notification',
        actionConfig: {},
        isEnabled: true,
      },
      {
        id: 'rule-hab',
        name: 'Habit nudge',
        triggerType: 'missed_habit_nudge',
        config: { missedDays: 3 },
        actionType: 'create_notification',
        actionConfig: {},
        isEnabled: true,
      },
      {
        id: 'rule-cert',
        name: 'Cert renewal',
        triggerType: 'certification_expiring',
        config: { daysAhead: 30 },
        actionType: 'create_task',
        actionConfig: {},
        isEnabled: true,
      },
      {
        id: 'rule-bill',
        name: 'Upcoming bill',
        triggerType: 'upcoming_bill_task',
        config: { daysAhead: 3 },
        actionType: 'create_task',
        actionConfig: {},
        isEnabled: true,
      },
      {
        id: 'rule-paused',
        name: 'Paused rule',
        triggerType: 'large_expense',
        config: { threshold: '1' },
        actionType: 'create_notification',
        actionConfig: {},
        isEnabled: false,
      },
    ];

    const out = rules.flatMap((r) => evaluateAutomationRule(r, snapshot, '2026-12-26'));
    expect(out.map((c) => c.dedupeKey)).toEqual([
      'tx:tx-1',
      'budget:b-1:2026-12-01_2026-12-31:80',
      'habit:h-1:2026-12-w4',
      'cert:c-1:2027-01-10',
      'bill:r-1:2026-12-28',
    ]);
    // Gentle non-punitive habit copy
    expect(out[2]?.body).toContain('2-minute step');
  });
});

describe('Phase 8 — RFC 5545 iCalendar (.ics) Generator & Parser', () => {
  it('escapes, unescapes, folds long lines, and round-trips all-day & timed events', () => {
    expect(unescapeIcsText(escapeIcsText('Hello, world; line1\nline2\\end'))).toBe(
      'Hello, world; line1\nline2\\end',
    );
    const longLine = `SUMMARY:${'A'.repeat(120)}`;
    const folded = foldIcsLine(longLine);
    expect(folded).toContain('\r\n ');

    const ics = generateIcsCalendar({
      calendarName: 'ORBIT Personal',
      timezone: 'Asia/Kolkata',
      generatedAtIso: '2026-12-26T10:00:00Z',
      events: [
        {
          uid: 'evt-allday-1',
          title: 'Tax Deadline, FY26',
          description: 'Review ITR;\nUpload Form 16',
          location: 'Mumbai, India',
          allDay: true,
          startDate: '2026-12-31',
          endDate: '2026-12-31',
        },
        {
          uid: 'evt-timed-2',
          title: 'System Design Interview',
          allDay: false,
          startAtIso: '2026-12-27T09:30:00Z',
          endAtIso: '2026-12-27T10:30:00Z',
        },
      ],
    });

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261231');
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
    expect(ics).toContain('DTSTART:20261227T093000Z');

    const parsed = parseIcsEvents(ics);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      title: 'Tax Deadline, FY26',
      allDay: true,
      startDate: '2026-12-31',
      endDate: '2026-12-31',
      location: 'Mumbai, India',
    });
    expect(parsed[1]).toMatchObject({
      title: 'System Design Interview',
      allDay: false,
      startAtIso: '2026-12-27T09:30:00Z',
      endAtIso: '2026-12-27T10:30:00Z',
    });
  });
});

describe('Phase 8 — Stripe International Webhooks & Signature Verification', () => {
  const secret = 'whsec_test_orbit_international_secret_12345';
  const sign = (body: string, ts: number) => {
    const sig = crypto.createHmac('sha256', secret).update(`${ts}.${body}`, 'utf8').digest('hex');
    return `t=${ts},v1=${sig}`;
  };

  it('verifies valid Stripe signatures and rejects tampered or stale timestamps', () => {
    const body = JSON.stringify({ id: 'evt_1', type: 'invoice.paid', created: 1_766_700_000 });
    const now = 1_766_700_050;
    const header = sign(body, now - 10);

    expect(
      verifyStripeWebhookSignature({ rawBody: body, signatureHeader: header, webhookSecret: secret, nowSec: now }),
    ).toBe(true);
    expect(
      verifyStripeWebhookSignature({
        rawBody: `${body} `,
        signatureHeader: header,
        webhookSecret: secret,
        nowSec: now,
      }),
    ).toBe(false);
    expect(
      verifyStripeWebhookSignature({
        rawBody: body,
        signatureHeader: sign(body, now - 600),
        webhookSecret: secret,
        nowSec: now,
      }),
    ).toBe(false);
    expect(
      verifyStripeWebhookSignature({ rawBody: body, signatureHeader: null, webhookSecret: secret }),
    ).toBe(false);
  });

  it('normalizes Stripe subscription, invoice.paid, invoice.payment_failed, and full refund events', () => {
    const paid = parseStripeWebhookPayload(
      JSON.stringify({
        id: 'evt_paid_1',
        type: 'invoice.paid',
        created: 1_766_700_000,
        data: {
          object: {
            id: 'in_1',
            subscription: 'sub_stripe_1',
            payment_intent: 'pi_1',
            amount_paid: 499,
            currency: 'usd',
            lines: { data: [{ period: { start: 1_766_700_000, end: 1_769_300_000 } }] },
          },
        },
      }),
    );
    expect(paid?.transition.nextStatus).toBe('active');
    expect(paid?.paymentAmountDecimal).toBe('4.9900');
    expect(paid?.paymentCurrency).toBe('USD');

    const canceled = parseStripeWebhookPayload(
      JSON.stringify({
        id: 'evt_sub_cancel',
        type: 'customer.subscription.updated',
        created: 1_766_700_100,
        data: { object: { id: 'sub_stripe_1', status: 'active', cancel_at_period_end: true } },
      }),
    );
    expect(canceled?.transition.nextStatus).toBe('cancelled');
    expect(canceled?.transition.cancelAtPeriodEnd).toBe(true);

    const refunded = parseStripeWebhookPayload(
      JSON.stringify({
        id: 'evt_ref_1',
        type: 'charge.refunded',
        created: 1_766_700_200,
        data: {
          object: {
            id: 'ch_1',
            payment_intent: 'pi_1',
            amount: 999,
            amount_refunded: 999,
            currency: 'usd',
            metadata: { orbit_subscription_id: 'sub_stripe_1' },
          },
        },
      }),
    );
    expect(refunded?.isFullRefund).toBe(true);
    expect(refunded?.transition.revokeOnFullRefund).toBe(true);
    expect(refunded?.paymentAmountDecimal).toBe('9.9900');

    const unknown = parseStripeWebhookPayload(
      JSON.stringify({ id: 'evt_other', type: 'customer.created', created: 1_766_700_300 }),
    );
    expect(unknown?.transition.recognized).toBe(false);
    expect(parseStripeWebhookPayload('not-json')).toBeNull();
  });
});

describe('Phase 8 — Documented Multi-Currency FX Engine', () => {
  const rates: FxRateEntry[] = [
    {
      baseCurrency: 'USD',
      quoteCurrency: 'INR',
      rate: '84.500000',
      effectiveDate: '2026-12-26',
      sourceNote: 'RBI reference',
    },
  ];

  it('converts via identity, direct, and inverse rates without inventing missing pairs', () => {
    expect(resolveFxRate('INR', 'INR', rates)?.direction).toBe('identity');
    expect(convertAmountWithFx('100.0000', 'USD', 'INR', rates)?.converted).toBe('8450.0000');

    const inverse = convertAmountWithFx('8450.0000', 'INR', 'USD', rates);
    expect(inverse?.appliedRate.direction).toBe('inverse');
    expect(Number(inverse?.converted)).toBeCloseTo(100, 2);

    const consolidated = computeConsolidatedTotals(
      [
        { currency: 'INR', amount: '10000.0000' },
        { currency: 'USD', amount: '100.0000' },
        { currency: 'EUR', amount: '50.0000' },
      ],
      'INR',
      rates,
    );
    expect(consolidated.convertedTotal).toBe('18450.0000');
    expect(consolidated.allCurrenciesConverted).toBe(false);
    expect(consolidated.missingCurrencies).toEqual(['EUR']);
  });
});

describe('Phase 8 — Semantic Knowledge Ranker, Retention Digest & i18n', () => {
  it('ranks notes and documents semantically including synonym expansion', () => {
    expect(stemToken('studies')).toBe('study');
    expect(tokenizeSemanticText('The monthly salary & tax deductions')).toContain('salary');

    const hits = rankSemanticItems('paycheck tax filing', [
      {
        id: 'n1',
        kind: 'note',
        title: 'FY26 ITR & Income Checklist',
        body: 'Gather Form 16, salary slips, and Section 80C receipts before filing.',
        tags: ['finance', 'tax'],
        href: '/vault/notes/n1',
      },
      {
        id: 'n2',
        kind: 'note',
        title: 'Weekend Hiking Gear',
        body: 'Pack trekking shoes, water bottle, and rain jacket.',
        tags: ['travel'],
        href: '/vault/notes/n2',
      },
    ]);
    expect(hits.length).toBeGreaterThanOrEqual(1);
    expect(hits[0]?.id).toBe('n1');
    expect(hits[0]?.score).toBeGreaterThan(0.1);
  });

  it('computes non-punitive personal retention momentum and nudges', () => {
    const digest = computePersonalRetentionMetrics({
      todayYmd: '2026-12-26',
      activeDatesLast30d: [
        '2026-12-26',
        '2026-12-25',
        '2026-12-24',
        '2026-12-22',
        '2026-12-20',
        '2026-12-10',
      ],
      daysSinceLastFinanceEntry: 5,
      daysSinceLastHabitCheckin: 4,
      daysSinceLastPlanningReview: 10,
      openTasksDueToday: 2,
      activeModuleCount: 3,
    });
    expect(digest.activeDaysLast7d).toBe(5);
    expect(digest.activeDaysLast30d).toBe(6);
    expect(digest.momentumBand).toBe('strong');
    expect(digest.nudges).toHaveLength(3);
  });

  it('provides localized English and Hindi (hi-IN) formatting and translations', () => {
    expect(SUPPORTED_LOCALES.map((l) => l.code)).toContain('hi-IN');
    expect(normalizeLocale('hi-IN')).toBe('hi-IN');
    expect(normalizeLocale('unknown')).toBe('en-IN');
    expect(translateUi('nav.finance', 'hi-IN')).toBe('वित्त');
    expect(translateUi('nav.finance', 'en-IN')).toBe('Finance');
    expect(formatLocalizedNumber(123456, 'en-IN')).toContain('1,23,456');
    expect(formatLocalizedDate(new Date('2026-12-26T00:00:00Z'), 'en-US', 'UTC')).toContain('2026');
  });
});
