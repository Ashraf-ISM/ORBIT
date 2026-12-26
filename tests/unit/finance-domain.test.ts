import { describe, expect, it } from 'vitest';
import vectors from '../fixtures/finance/vectors.json';
import {
  addDaysLocal,
  advanceRecurringDate,
  computeAccountBalance,
  computeBudgetStatus,
  computeCreditCardDisplay,
  computeLiquidPositionByCurrency,
  computeLoanStatus,
  computeNetWorthByCurrency,
  computePeriodSummaryByCurrency,
  computeSavingsGoalStatus,
  nextMonthRange,
  resolveAnalyticsPeriod,
  toDecimalString,
} from '@/features/finance/domain/calculations';
import {
  buildImportFingerprint,
  mapCsvRows,
  neutralizeCsvCell,
  parseCsvAmount,
  parseCsvDate,
  parseCsvText,
  serializeTransactionsCsv,
} from '@/features/finance/domain/csv';
import type { AccountType, CashflowKind } from '@/types/database';

describe('Finance domain calculations (shared golden vectors D-031)', () => {
  const accounts = vectors.accounts.map((a) => ({
    ...a,
    type: a.type as AccountType,
  }));
  const transactions = vectors.transactions.map((t) => ({
    ...t,
    type: t.type as CashflowKind,
  }));

  it('computes exact account balances including transfers and excluding pre-opening transactions', () => {
    const snapshots = accounts.map((acc) => ({
      id: acc.id,
      currency: acc.currency,
      isActive: acc.isActive,
      currentBalance: computeAccountBalance(acc, transactions, vectors.transfers),
    }));

    for (const snap of snapshots) {
      expect(snap.currentBalance).toBe(
        vectors.expectedAccountBalances[snap.id as keyof typeof vectors.expectedAccountBalances],
      );
    }

    const ccDisplay = computeCreditCardDisplay(
      snapshots.find((s) => s.id === 'acc-inr-cc')!.currentBalance,
    );
    expect(ccDisplay).toEqual(vectors.expectedCreditCard['acc-inr-cc']);
    expect(computeCreditCardDisplay('250.0000')).toEqual({
      outstanding: '0.0000',
      creditSurplus: '250.0000',
    });

    const liquid = computeLiquidPositionByCurrency(snapshots);
    expect(liquid).toEqual(vectors.expectedLiquidPositionByCurrency);

    const loanStatus = computeLoanStatus(vectors.loan, vectors.loan.payments);
    expect(loanStatus).toEqual(vectors.expectedLoan);

    const netWorth = computeNetWorthByCurrency(snapshots, [
      {
        currency: vectors.loan.currency,
        status: 'active',
        outstandingAmount: loanStatus.outstandingAmount,
      },
    ]);
    expect(netWorth).toEqual(vectors.expectedNetWorthByCurrency);
  });

  it('computes per-currency period summary with null savings rate when income is 0 and excludes debt repayment', () => {
    const summary = computePeriodSummaryByCurrency(
      transactions,
      vectors.period.from,
      vectors.period.to,
    );
    expect(summary).toEqual({
      INR: { currency: 'INR', ...vectors.expectedPeriodSummaryByCurrency.INR },
      USD: { currency: 'USD', ...vectors.expectedPeriodSummaryByCurrency.USD },
    });
  });

  it('computes budget utilization, warning/over states, and excluded other-currency count', () => {
    const result = computeBudgetStatus(
      {
        currency: vectors.budget.currency,
        startDate: vectors.budget.startDate,
        endDate: vectors.budget.endDate,
        warningThresholdPct: vectors.budget.warningThresholdPct,
      },
      vectors.budget.lines,
      transactions,
    );

    expect(result.excludedOtherCurrencyCount).toBe(
      vectors.expectedBudgetExcludedOtherCurrencyCount,
    );
    expect(
      result.lines.map((l) => ({
        lineId: l.lineId,
        spentAmount: l.spentAmount,
        remainingAmount: l.remainingAmount,
        utilizationPct: l.utilizationPct,
        state: l.state,
      })),
    ).toEqual(vectors.expectedBudgetLines);
  });

  it('computes savings goal progress and caps at 100%', () => {
    expect(
      computeSavingsGoalStatus(
        vectors.savingsGoal.targetAmount,
        vectors.savingsGoal.contributions,
      ),
    ).toEqual(vectors.expectedSavingsGoal);

    expect(computeSavingsGoalStatus('1000.0000', ['1500.0000'])).toEqual({
      currentAmount: '1500.0000',
      remainingAmount: '0.0000',
      progressPct: 100,
    });
  });

  it('resolves analytics periods including Indian Financial Year (Apr 1 – Mar 31)', () => {
    expect(resolveAnalyticsPeriod('indian_fy', '2026-06-15')).toEqual({
      from: '2026-04-01',
      to: '2027-03-31',
      label: 'FY 2026–27',
    });
    expect(resolveAnalyticsPeriod('indian_fy', '2026-02-10')).toEqual({
      from: '2025-04-01',
      to: '2026-03-31',
      label: 'FY 2025–26',
    });
    expect(resolveAnalyticsPeriod('this_month', '2026-03-14')).toEqual({
      from: '2026-03-01',
      to: '2026-03-31',
      label: 'This month',
    });
    expect(resolveAnalyticsPeriod('last_month', '2026-01-10')).toEqual({
      from: '2025-12-01',
      to: '2025-12-31',
      label: 'Last month',
    });
    expect(resolveAnalyticsPeriod('last_3_months', '2026-03-10').from).toBe('2026-01-01');
    expect(resolveAnalyticsPeriod('last_12_months', '2026-03-10').from).toBe('2025-04-01');
  });

  it('advances recurring dates across daily/weekly/monthly/yearly and clamps month-end dates', () => {
    expect(advanceRecurringDate('daily', 2, null, '2026-03-01')).toBe('2026-03-03');
    expect(advanceRecurringDate('weekly', 1, null, '2026-03-01')).toBe('2026-03-08');
    expect(advanceRecurringDate('monthly', 1, 31, '2026-01-31')).toBe('2026-02-28');
    expect(advanceRecurringDate('monthly', 1, 31, '2024-01-31')).toBe('2024-02-29');
    expect(advanceRecurringDate('monthly', 1, 31, '2026-02-28')).toBe('2026-03-31');
    expect(advanceRecurringDate('yearly', 1, 29, '2024-02-29')).toBe('2025-02-28');
    expect(addDaysLocal('2026-03-30', 3)).toBe('2026-04-02');
    expect(nextMonthRange('2026-12-01')).toEqual({
      startDate: '2027-01-01',
      endDate: '2027-01-31',
      suggestedName: 'January 2027 Budget',
    });
    expect(toDecimalString(null)).toBe('0.0000');
  });
});

describe('Finance CSV import & export engine', () => {
  it('parses RFC-4180 CSV with BOM, quotes, embedded commas, and escaped quotes', () => {
    const csv = '\uFEFFDate,Narration,Withdrawal,Deposit\r\n15/03/2026,"Swiggy, ""Lunch""",₹450.50,\r\n16/03/2026,Salary Credit,,"1,00,000.00"\r\n';
    const parsed = parseCsvText(csv);
    expect(parsed.headers).toEqual(['Date', 'Narration', 'Withdrawal', 'Deposit']);
    expect(parsed.rows).toHaveLength(2);
    expect(parsed.rows[0]).toEqual(['15/03/2026', 'Swiggy, "Lunch"', '₹450.50', '']);
  });

  it('parses Indian dates, ISO dates, US dates, and currency-formatted amounts', () => {
    expect(parseCsvDate('15/03/2026', 'DD/MM/YYYY')).toBe('2026-03-15');
    expect(parseCsvDate('15-03-2026', 'DD-MM-YYYY')).toBe('2026-03-15');
    expect(parseCsvDate('2026-03-15', 'YYYY-MM-DD')).toBe('2026-03-15');
    expect(parseCsvDate('03/15/2026', 'MM/DD/YYYY')).toBe('2026-03-15');
    expect(parseCsvDate('31/02/2026', 'DD/MM/YYYY')).toBeNull();

    expect(parseCsvAmount('₹1,25,450.50')?.toFixed(2)).toBe('125450.50');
    expect(parseCsvAmount('(500.25)')?.toFixed(2)).toBe('-500.25');
    expect(parseCsvAmount('--')).toBeNull();
  });

  it('maps Indian bank dual Withdrawal/Deposit columns and detects duplicate fingerprints', () => {
    const rows = [
      ['15/03/2026', 'Swiggy Lunch', '450.50', ''],
      ['16/03/2026', 'Freelance Payout', '', '25,000.00'],
      ['10/01/2025', 'Too Old Entry', '100', ''],
      ['17/03/2026', 'Both Columns Filled', '100', '200'],
    ];

    const existingFp = buildImportFingerprint({
      accountId: 'acc-1',
      transactionDate: '2026-03-15',
      type: 'expense',
      amount: '450.5000',
      description: 'Swiggy Lunch',
      occurrenceOrdinal: 1,
    });

    const preview = mapCsvRows({
      rows,
      mapping: {
        mode: 'debit_credit',
        dateColumn: 0,
        descriptionColumn: 1,
        withdrawalColumn: 2,
        depositColumn: 3,
        dateFormat: 'DD/MM/YYYY',
      },
      accountId: 'acc-1',
      accountCurrency: 'INR',
      accountOpeningBalanceDate: '2026-01-01',
      existingFingerprints: new Set([existingFp]),
    });

    expect(preview.validRows).toHaveLength(2);
    expect(preview.duplicateCount).toBe(1);
    expect(preview.validRows[0]!.isDuplicate).toBe(true);
    expect(preview.validRows[1]!.type).toBe('income');
    expect(preview.validRows[1]!.amount).toBe('25000.0000');
    expect(preview.errors).toHaveLength(2);
  });

  it('maps single Amount column with signed values or explicit type column', () => {
    const preview = mapCsvRows({
      rows: [
        ['2026-03-01', 'Groceries', '-450.00', ''],
        ['2026-03-02', 'Bonus', '5000.00', 'CR'],
      ],
      mapping: {
        mode: 'single_amount',
        dateColumn: 0,
        descriptionColumn: 1,
        amountColumn: 2,
        typeColumn: 3,
        dateFormat: 'YYYY-MM-DD',
      },
      accountId: 'acc-1',
      accountCurrency: 'INR',
      accountOpeningBalanceDate: '2026-01-01',
    });

    expect(preview.errors).toHaveLength(0);
    expect(preview.validRows[0]!.type).toBe('expense');
    expect(preview.validRows[0]!.amount).toBe('450.0000');
    expect(preview.validRows[1]!.type).toBe('income');
    expect(preview.validRows[1]!.amount).toBe('5000.0000');
  });

  it('exports UTF-8 BOM CSV with plain decimal strings and neutralizes formula injection', () => {
    expect(neutralizeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(neutralizeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(neutralizeCsvCell('Normal Lunch')).toBe('Normal Lunch');

    const csv = serializeTransactionsCsv([
      {
        transactionDate: '2026-03-15',
        type: 'expense',
        amount: '450.5000',
        currency: 'INR',
        accountName: 'HDFC Savings',
        categoryName: 'Food',
        paymentMethod: 'upi',
        description: '=HYPERLINK("http://evil")',
        notes: 'Team, "lunch"',
        tags: ['food', 'work'],
      },
    ]);

    expect(csv.startsWith('\uFEFFDate,Type,Amount,Currency')).toBe(true);
    expect(csv).toContain(',450.50,INR,HDFC Savings,Food,upi,"\'=HYPERLINK(""http://evil"")","Team, ""lunch""",food; work');
  });
});
