import { describe, expect, it } from 'vitest';
import {
  createAccountSchema,
  createPeopleMoneyEntrySchema,
  createTransactionSchema,
} from '@/features/finance/schemas';
import {
  computeOverallTotals,
  computePersonBalances,
  summarizePeopleMonth,
  type PeopleMoneyEntryInput,
} from '@/features/finance/domain/people';
import {
  buildMonthlyExpenseReport,
  getMonthRange,
  isValidYearMonth,
  shiftYearMonth,
  type MonthlyTxInput,
} from '@/features/finance/domain/monthly-report';

const PERSON_HOME = '11111111-1111-4111-8111-111111111111';
const PERSON_BRO = '22222222-2222-4222-8222-222222222222';
const ACCOUNT = '33333333-3333-4333-8333-333333333333';

describe('Regression: finance form validation accepts normal amounts (account creation bug)', () => {
  it('creates an INR account with whole, decimal, zero and negative opening balances', () => {
    for (const openingBalance of ['5000', '0', '0.00', '1250.50', '-5000', '10,000'.replace(/,/g, '')]) {
      const r = createAccountSchema.safeParse({
        name: 'HDFC Savings',
        type: 'savings',
        currency: 'INR',
        openingBalance,
        openingBalanceDate: '2027-01-02',
        institution: null,
        creditLimit: null,
      });
      expect(r.success, `openingBalance=${openingBalance}`).toBe(true);
    }
  });

  it('still rejects amounts with more decimals than the currency supports', () => {
    const inr = createAccountSchema.safeParse({
      name: 'Cash',
      type: 'cash',
      currency: 'INR',
      openingBalance: '100.505',
      openingBalanceDate: '2027-01-02',
    });
    expect(inr.success).toBe(false);

    const jpy = createAccountSchema.safeParse({
      name: 'Yen Wallet',
      type: 'wallet',
      currency: 'JPY',
      openingBalance: '100.5',
      openingBalanceDate: '2027-01-02',
    });
    expect(jpy.success).toBe(false);
  });

  it('accepts a credit card with a credit limit', () => {
    const r = createAccountSchema.safeParse({
      name: 'ICICI Coral',
      type: 'credit_card',
      currency: 'INR',
      openingBalance: '-2500',
      openingBalanceDate: '2027-01-02',
      creditLimit: '150000',
    });
    expect(r.success).toBe(true);
  });

  it('validates a normal transaction amount', () => {
    const r = createTransactionSchema.safeParse({
      accountId: ACCOUNT,
      type: 'expense',
      amount: '450',
      transactionDate: '2027-01-02',
    });
    expect(r.success).toBe(true);
    expect(r.success && r.data.amount).toBe('450.0000');
  });
});

describe('People money entry schema', () => {
  const base = {
    personId: PERSON_HOME,
    kind: 'given' as const,
    amount: '5000',
    currency: 'INR',
    entryDate: '2027-01-02',
  };

  it('accepts a basic given entry and normalizes amount', () => {
    const r = createPeopleMoneyEntrySchema.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.success && r.data.amount).toBe('5000.0000');
  });

  it('requires an account when recording in the ledger', () => {
    const r = createPeopleMoneyEntrySchema.safeParse({ ...base, recordInLedger: true });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues.some((i) => i.path[0] === 'accountId')).toBe(true);
  });

  it('forbids posting loans to the income/expense ledger', () => {
    const r = createPeopleMoneyEntrySchema.safeParse({
      ...base,
      kind: 'lent',
      recordInLedger: true,
      accountId: ACCOUNT,
    });
    expect(r.success).toBe(false);
    expect(!r.success && r.error.issues.some((i) => i.path[0] === 'recordInLedger')).toBe(true);
  });

  it('only allows a due date for lent/borrowed and never before entry date', () => {
    expect(createPeopleMoneyEntrySchema.safeParse({ ...base, dueDate: '2027-02-01' }).success).toBe(false);
    expect(
      createPeopleMoneyEntrySchema.safeParse({ ...base, kind: 'lent', dueDate: '2026-12-01' }).success,
    ).toBe(false);
    expect(
      createPeopleMoneyEntrySchema.safeParse({ ...base, kind: 'lent', dueDate: '2027-02-01' }).success,
    ).toBe(true);
  });

  it('rejects non-positive amounts', () => {
    expect(createPeopleMoneyEntrySchema.safeParse({ ...base, amount: '0' }).success).toBe(false);
    expect(createPeopleMoneyEntrySchema.safeParse({ ...base, amount: '-10' }).success).toBe(false);
  });
});

function entry(partial: Partial<PeopleMoneyEntryInput> & Pick<PeopleMoneyEntryInput, 'kind' | 'amount'>): PeopleMoneyEntryInput {
  return {
    id: Math.random().toString(36).slice(2),
    personId: PERSON_HOME,
    currency: 'INR',
    entryDate: '2027-01-05',
    purpose: 'household',
    ...partial,
  };
}

describe('People & Family money balances', () => {
  const entries: PeopleMoneyEntryInput[] = [
    entry({ kind: 'given', amount: '5000.0000', entryDate: '2027-01-01' }),
    entry({ kind: 'given', amount: '2000.0000', entryDate: '2026-12-01' }),
    entry({ kind: 'received', amount: '1000.0000', entryDate: '2027-01-10' }),
    entry({ personId: PERSON_BRO, kind: 'lent', amount: '3000.0000', purpose: 'education', dueDate: '2027-01-15' }),
    entry({ personId: PERSON_BRO, kind: 'repaid_to_me', amount: '1000.0000', entryDate: '2027-01-20' }),
    entry({ personId: PERSON_BRO, kind: 'borrowed', amount: '500.0000', entryDate: '2027-01-21' }),
    entry({ personId: PERSON_BRO, kind: 'given', amount: '100.0000', currency: 'USD' }),
  ];

  it('computes lifetime per-person balances per currency with Decimal precision', () => {
    const balances = computePersonBalances(entries, '2027-01-25');
    const home = balances.get(PERSON_HOME)!;
    expect(home).toHaveLength(1);
    expect(home[0]).toMatchObject({
      currency: 'INR',
      given: '7000.0000',
      received: '1000.0000',
      theyOweYou: '0.0000',
      youOweThem: '0.0000',
      entryCount: 3,
      lastEntryDate: '2027-01-10',
    });

    const bro = balances.get(PERSON_BRO)!;
    expect(bro.map((b) => b.currency)).toEqual(['INR', 'USD']);
    expect(bro[0]).toMatchObject({
      lent: '3000.0000',
      repaidToMe: '1000.0000',
      theyOweYou: '2000.0000',
      youOweThem: '500.0000',
      netReceivable: '1500.0000',
      overdueLoanCount: 1,
    });
    expect(bro[1]).toMatchObject({ currency: 'USD', given: '100.0000' });
  });

  it('never reports negative outstanding when over-repaid', () => {
    const b = computePersonBalances([
      entry({ kind: 'lent', amount: '100.0000' }),
      entry({ kind: 'repaid_to_me', amount: '150.0000' }),
    ]).get(PERSON_HOME)![0]!;
    expect(b.theyOweYou).toBe('0.0000');
    expect(b.overdueLoanCount).toBe(0);
  });

  it('aggregates overall totals for one currency only (D-007)', () => {
    const overall = computeOverallTotals(computePersonBalances(entries), 'INR');
    expect(overall).toEqual({
      currency: 'INR',
      totalGiven: '7000.0000',
      totalReceived: '1000.0000',
      totalTheyOweYou: '2000.0000',
      totalYouOweThem: '500.0000',
    });
  });

  it('summarizes a calendar month by purpose and person', () => {
    const s = summarizePeopleMonth(entries, '2027-01', 'INR');
    expect(s.entryCount).toBe(5);
    expect(s.givenTotal).toBe('5000.0000');
    expect(s.lentTotal).toBe('3000.0000');
    expect(s.totalOut).toBe('8000.0000');
    expect(s.totalIn).toBe('2500.0000');
    expect(s.outByPurpose.map((r) => r.key)).toEqual(['household', 'education']);
    expect(s.outByPurpose[0]).toMatchObject({ amount: '5000.0000', pct: 63 });
    expect(s.outByPerson[0]?.key).toBe(PERSON_HOME);
  });
});

describe('Monthly expense report', () => {
  it('validates, ranges and shifts year-months across year boundaries', () => {
    expect(isValidYearMonth('2027-01')).toBe(true);
    expect(isValidYearMonth('2027-13')).toBe(false);
    expect(isValidYearMonth(null)).toBe(false);
    expect(getMonthRange('2028-02')).toMatchObject({ from: '2028-02-01', to: '2028-02-29', daysInMonth: 29 });
    expect(getMonthRange('2027-01').label).toBe('January 2027');
    expect(shiftYearMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftYearMonth('2026-12', 1)).toBe('2027-01');
    expect(() => getMonthRange('bad')).toThrow();
  });

  const tx = (p: Partial<MonthlyTxInput> & Pick<MonthlyTxInput, 'amount' | 'transactionDate'>): MonthlyTxInput => ({
    id: Math.random().toString(36).slice(2),
    type: 'expense',
    currency: 'INR',
    categoryName: 'Food',
    paymentMethod: 'upi',
    description: '',
    accountName: 'HDFC',
    ...p,
  });

  const rows: MonthlyTxInput[] = [
    tx({ type: 'income', amount: '50000.0000', transactionDate: '2027-01-01', categoryName: 'Salary' }),
    tx({ amount: '450.0000', transactionDate: '2027-01-02' }),
    tx({ amount: '1200.0000', transactionDate: '2027-01-02', categoryName: 'Transport', paymentMethod: 'cash' }),
    tx({ amount: '5000.0000', transactionDate: '2027-01-05', categoryName: 'Family & Home', paymentMethod: null }),
    tx({ amount: '999.0000', transactionDate: '2027-01-09', currency: 'USD' }),
    tx({ amount: '300.0000', transactionDate: '2026-12-31' }),
  ];

  it('builds an in-progress month report with projection and no-spend days', () => {
    const r = buildMonthlyExpenseReport(rows, '2027-01', 'INR', '2027-01-10');
    expect(r.income).toBe('50000.0000');
    expect(r.expense).toBe('6650.0000');
    expect(r.net).toBe('43350.0000');
    expect(r.savingsRatePct).toBe(86.7);
    expect(r.expenseCount).toBe(3);
    expect(r.transactionCount).toBe(4);
    expect(r.elapsedDays).toBe(10);
    expect(r.avgDailyExpense).toBe('665.0000');
    expect(r.projectedMonthExpense).toBe('20615.0000');
    expect(r.noSpendDays).toBe(8);
    expect(r.biggestSpendDay).toEqual({ ymd: '2027-01-05', amount: '5000.0000' });
    expect(r.daily).toHaveLength(31);
    expect(r.daily[1]).toMatchObject({ expense: '1650.0000', heightPct: 33 });
    expect(r.daily[20]?.isFuture).toBe(true);
    expect(r.byCategory.map((c) => c.key)).toEqual(['Family & Home', 'Transport', 'Food']);
    expect(r.byPaymentMethod.find((p) => p.key === 'unspecified')?.amount).toBe('5000.0000');
    expect(r.byWeek).toHaveLength(5);
    expect(r.byWeek[0]).toMatchObject({ label: '1–7', expense: '6650.0000', pct: 100 });
    expect(r.topExpenses[0]?.amount).toBe('5000.0000');
  });

  it('uses full calendar days and no projection for a past month', () => {
    const r = buildMonthlyExpenseReport(rows, '2027-01', 'INR', '2027-03-01');
    expect(r.elapsedDays).toBe(31);
    expect(r.projectedMonthExpense).toBeNull();
  });

  it('handles empty and future months safely', () => {
    const empty = buildMonthlyExpenseReport([], '2027-05', 'INR', '2027-01-10');
    expect(empty.expense).toBe('0.0000');
    expect(empty.savingsRatePct).toBeNull();
    expect(empty.elapsedDays).toBe(0);
    expect(empty.avgDailyExpense).toBe('0.0000');
    expect(empty.biggestSpendDay).toBeNull();
    expect(empty.noSpendDays).toBe(0);
  });

  it('isolates currencies (D-007)', () => {
    const usd = buildMonthlyExpenseReport(rows, '2027-01', 'usd', '2027-01-31');
    expect(usd.currency).toBe('USD');
    expect(usd.expense).toBe('999.0000');
  });
});
