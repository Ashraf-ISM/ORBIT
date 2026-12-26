import Decimal from 'decimal.js';
import type { DecimalString } from '@/lib/money';
import type { AccountType, CashflowKind, RecurrenceFreq } from '@/types/database';

/**
 * Pure Personal Finance calculation engine (zero Next.js / Supabase imports).
 * Mirrors PostgreSQL views/RPCs in 0008_finance.sql using decimal.js (D-003, D-007).
 */

export function toDecimalString(
  value: string | number | Decimal | null | undefined,
  dp = 4,
): DecimalString {
  if (value === null || value === undefined || value === '') {
    return new Decimal(0).toFixed(dp);
  }
  return new Decimal(String(value).trim())
    .toDecimalPlaces(dp, Decimal.ROUND_HALF_EVEN)
    .toFixed(dp);
}

export interface CalcAccountInput {
  id: string;
  currency: string;
  type: AccountType;
  openingBalance: DecimalString;
  openingBalanceDate: string;
  isActive: boolean;
}

export interface CalcTransactionInput {
  id?: string;
  accountId: string;
  categoryId: string | null;
  type: CashflowKind;
  amount: DecimalString;
  currency: string;
  transactionDate: string;
  isDebtRepayment?: boolean;
}

export interface CalcTransferInput {
  fromAccountId: string;
  fromCurrency: string;
  fromAmount: DecimalString;
  toAccountId: string;
  toCurrency: string;
  toAmount: DecimalString;
  transferDate: string;
}

export function computeAccountBalance(
  account: Pick<CalcAccountInput, 'id' | 'openingBalance' | 'openingBalanceDate'>,
  transactions: ReadonlyArray<
    Pick<CalcTransactionInput, 'accountId' | 'type' | 'amount' | 'transactionDate'>
  >,
  transfers: ReadonlyArray<
    Pick<CalcTransferInput, 'fromAccountId' | 'fromAmount' | 'toAccountId' | 'toAmount' | 'transferDate'>
  >,
): DecimalString {
  let balance = new Decimal(account.openingBalance);

  for (const tx of transactions) {
    if (tx.accountId !== account.id) continue;
    if (tx.transactionDate < account.openingBalanceDate) continue;
    balance = tx.type === 'income' ? balance.plus(tx.amount) : balance.minus(tx.amount);
  }

  for (const tr of transfers) {
    if (tr.transferDate < account.openingBalanceDate) continue;
    if (tr.toAccountId === account.id) {
      balance = balance.plus(tr.toAmount);
    }
    if (tr.fromAccountId === account.id) {
      balance = balance.minus(tr.fromAmount);
    }
  }

  return balance.toDecimalPlaces(4, Decimal.ROUND_HALF_EVEN).toFixed(4);
}

/**
 * Credit-card display helper (ADR-07):
 * Negative balance => outstanding liability = -balance; positive => credit surplus.
 */
export function computeCreditCardDisplay(balance: DecimalString): {
  outstanding: DecimalString;
  creditSurplus: DecimalString;
} {
  const dec = new Decimal(balance);
  if (dec.isNegative()) {
    return {
      outstanding: dec.negated().toFixed(4),
      creditSurplus: '0.0000',
    };
  }
  return {
    outstanding: '0.0000',
    creditSurplus: dec.toFixed(4),
  };
}

export interface AccountBalanceSnapshot {
  currency: string;
  isActive: boolean;
  currentBalance: DecimalString;
}

export interface LoanBalanceSnapshot {
  currency: string;
  status: 'active' | 'closed';
  outstandingAmount: DecimalString;
}

/**
 * Liquid position per currency across active accounts (never sums distinct currencies — D-007).
 */
export function computeLiquidPositionByCurrency(
  accounts: ReadonlyArray<AccountBalanceSnapshot>,
): Record<string, DecimalString> {
  const totals = new Map<string, Decimal>();
  for (const acc of accounts) {
    if (!acc.isActive) continue;
    const prev = totals.get(acc.currency) ?? new Decimal(0);
    totals.set(acc.currency, prev.plus(acc.currentBalance));
  }

  const out: Record<string, DecimalString> = {};
  for (const currency of [...totals.keys()].sort()) {
    out[currency] = totals.get(currency)!.toDecimalPlaces(4, Decimal.ROUND_HALF_EVEN).toFixed(4);
  }
  return out;
}

/**
 * Net worth per currency: sum(active account balances) - sum(active loans outstanding).
 */
export function computeNetWorthByCurrency(
  accounts: ReadonlyArray<AccountBalanceSnapshot>,
  loans: ReadonlyArray<LoanBalanceSnapshot>,
): Record<string, DecimalString> {
  const totals = new Map<string, Decimal>();
  for (const acc of accounts) {
    if (!acc.isActive) continue;
    const prev = totals.get(acc.currency) ?? new Decimal(0);
    totals.set(acc.currency, prev.plus(acc.currentBalance));
  }

  for (const loan of loans) {
    if (loan.status !== 'active') continue;
    const prev = totals.get(loan.currency) ?? new Decimal(0);
    totals.set(loan.currency, prev.minus(loan.outstandingAmount));
  }

  const out: Record<string, DecimalString> = {};
  for (const currency of [...totals.keys()].sort()) {
    out[currency] = totals.get(currency)!.toDecimalPlaces(4, Decimal.ROUND_HALF_EVEN).toFixed(4);
  }
  return out;
}

export interface PeriodSummaryRow {
  currency: string;
  income: DecimalString;
  expense: DecimalString;
  expenseExclDebt: DecimalString;
  netCashflow: DecimalString;
  savingsRatePct: number | null;
}

export function computePeriodSummaryByCurrency(
  transactions: ReadonlyArray<
    Pick<CalcTransactionInput, 'type' | 'amount' | 'currency' | 'transactionDate' | 'isDebtRepayment'>
  >,
  from: string,
  to: string,
): Record<string, PeriodSummaryRow> {
  const map = new Map<string, { income: Decimal; expense: Decimal; expenseExclDebt: Decimal }>();

  for (const tx of transactions) {
    if (tx.transactionDate < from || tx.transactionDate > to) continue;
    const bucket = map.get(tx.currency) ?? {
      income: new Decimal(0),
      expense: new Decimal(0),
      expenseExclDebt: new Decimal(0),
    };
    if (tx.type === 'income') {
      bucket.income = bucket.income.plus(tx.amount);
    } else {
      bucket.expense = bucket.expense.plus(tx.amount);
      if (!tx.isDebtRepayment) {
        bucket.expenseExclDebt = bucket.expenseExclDebt.plus(tx.amount);
      }
    }
    map.set(tx.currency, bucket);
  }

  const result: Record<string, PeriodSummaryRow> = {};
  for (const currency of [...map.keys()].sort()) {
    const b = map.get(currency)!;
    const net = b.income.minus(b.expense);
    const rate = b.income.gt(0)
      ? Number(net.div(b.income).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2))
      : null;

    result[currency] = {
      currency,
      income: b.income.toFixed(4),
      expense: b.expense.toFixed(4),
      expenseExclDebt: b.expenseExclDebt.toFixed(4),
      netCashflow: net.toFixed(4),
      savingsRatePct: rate,
    };
  }

  return result;
}

export interface CalcBudgetInput {
  currency: string;
  startDate: string;
  endDate: string;
  warningThresholdPct: number;
}

export interface CalcBudgetLineInput {
  lineId: string;
  categoryId: string;
  categoryName: string;
  limitAmount: DecimalString;
}

export interface ComputedBudgetLine {
  lineId: string;
  categoryId: string;
  categoryName: string;
  limitAmount: DecimalString;
  spentAmount: DecimalString;
  remainingAmount: DecimalString;
  utilizationPct: number;
  state: 'ok' | 'warning' | 'over';
}

export function computeBudgetStatus(
  budget: CalcBudgetInput,
  lines: ReadonlyArray<CalcBudgetLineInput>,
  transactions: ReadonlyArray<
    Pick<CalcTransactionInput, 'type' | 'amount' | 'currency' | 'categoryId' | 'transactionDate'>
  >,
): {
  lines: ComputedBudgetLine[];
  excludedOtherCurrencyCount: number;
} {
  const categoryIds = new Set(lines.map((l) => l.categoryId));
  let excludedOtherCurrencyCount = 0;
  const spentByCategory = new Map<string, Decimal>();

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    if (tx.transactionDate < budget.startDate || tx.transactionDate > budget.endDate) continue;
    if (!tx.categoryId || !categoryIds.has(tx.categoryId)) continue;

    if (tx.currency !== budget.currency) {
      excludedOtherCurrencyCount += 1;
      continue;
    }

    const prev = spentByCategory.get(tx.categoryId) ?? new Decimal(0);
    spentByCategory.set(tx.categoryId, prev.plus(tx.amount));
  }

  const computedLines: ComputedBudgetLine[] = lines.map((line) => {
    const limit = new Decimal(line.limitAmount);
    const spent = spentByCategory.get(line.categoryId) ?? new Decimal(0);
    const remaining = limit.minus(spent);
    const utilization = Number(
      spent.div(limit).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
    );
    const state: 'ok' | 'warning' | 'over' = spent.gt(limit)
      ? 'over'
      : utilization >= budget.warningThresholdPct
        ? 'warning'
        : 'ok';

    return {
      lineId: line.lineId,
      categoryId: line.categoryId,
      categoryName: line.categoryName,
      limitAmount: limit.toFixed(4),
      spentAmount: spent.toFixed(4),
      remainingAmount: remaining.toFixed(4),
      utilizationPct: utilization,
      state,
    };
  });

  return { lines: computedLines, excludedOtherCurrencyCount };
}

export function computeSavingsGoalStatus(
  targetAmount: DecimalString,
  contributions: ReadonlyArray<DecimalString>,
): {
  currentAmount: DecimalString;
  remainingAmount: DecimalString;
  progressPct: number;
} {
  const target = new Decimal(targetAmount);
  let saved = new Decimal(0);
  for (const amt of contributions) {
    saved = saved.plus(amt);
  }
  const remaining = Decimal.max(new Decimal(0), target.minus(saved));
  const rawPct = target.gt(0)
    ? saved.div(target).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    : new Decimal(0);
  const clamped = Decimal.min(new Decimal(100), Decimal.max(new Decimal(0), rawPct));

  return {
    currentAmount: saved.toFixed(4),
    remainingAmount: remaining.toFixed(4),
    progressPct: Number(clamped.toFixed(2)),
  };
}

export interface CalcLoanPaymentInput {
  principalComponent: DecimalString;
  interestComponent: DecimalString;
}

export function computeLoanStatus(
  loan: { principalAmount: DecimalString; openingOutstanding: DecimalString },
  payments: ReadonlyArray<CalcLoanPaymentInput>,
): {
  outstandingAmount: DecimalString;
  principalRepaid: DecimalString;
  interestPaid: DecimalString;
  progressPct: number;
} {
  const principal = new Decimal(loan.principalAmount);
  const opening = new Decimal(loan.openingOutstanding);
  let paidPrincipal = new Decimal(0);
  let paidInterest = new Decimal(0);

  for (const p of payments) {
    paidPrincipal = paidPrincipal.plus(p.principalComponent);
    paidInterest = paidInterest.plus(p.interestComponent);
  }

  const outstanding = Decimal.max(new Decimal(0), opening.minus(paidPrincipal));
  const repaid = principal.minus(outstanding);
  const rawPct = principal.gt(0)
    ? repaid.div(principal).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    : new Decimal(0);
  const clamped = Decimal.min(new Decimal(100), Decimal.max(new Decimal(0), rawPct));

  return {
    outstandingAmount: outstanding.toFixed(4),
    principalRepaid: repaid.toFixed(4),
    interestPaid: paidInterest.toFixed(4),
    progressPct: Number(clamped.toFixed(2)),
  };
}

export type AnalyticsPeriodPreset =
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'last_12_months'
  | 'indian_fy';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function lastDayOfMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function formatUtcYmd(year: number, month1Based: number, day: number): string {
  return `${year}-${pad2(month1Based)}-${pad2(day)}`;
}

/**
 * Resolves analytics presets including Indian Financial Year (Apr 1 – Mar 31, ADR-07).
 */
export function resolveAnalyticsPeriod(
  preset: AnalyticsPeriodPreset,
  todayLocal: string,
): { from: string; to: string; label: string } {
  const [yStr, mStr] = todayLocal.split('-');
  const year = Number(yStr ?? 2026);
  const month = Number(mStr ?? 1);

  if (preset === 'this_month') {
    return {
      from: formatUtcYmd(year, month, 1),
      to: formatUtcYmd(year, month, lastDayOfMonth(year, month)),
      label: 'This month',
    };
  }

  if (preset === 'last_month') {
    const prevYear = month === 1 ? year - 1 : year;
    const prevMonth = month === 1 ? 12 : month - 1;
    return {
      from: formatUtcYmd(prevYear, prevMonth, 1),
      to: formatUtcYmd(prevYear, prevMonth, lastDayOfMonth(prevYear, prevMonth)),
      label: 'Last month',
    };
  }

  if (preset === 'last_3_months') {
    const d = new Date(Date.UTC(year, month - 1 - 2, 1));
    return {
      from: formatUtcYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, 1),
      to: formatUtcYmd(year, month, lastDayOfMonth(year, month)),
      label: 'Last 3 months',
    };
  }

  if (preset === 'last_12_months') {
    const d = new Date(Date.UTC(year, month - 1 - 11, 1));
    return {
      from: formatUtcYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, 1),
      to: formatUtcYmd(year, month, lastDayOfMonth(year, month)),
      label: 'Last 12 months',
    };
  }

  // Indian Financial Year: April 1 -> March 31
  const fyStartYear = month >= 4 ? year : year - 1;
  const fyEndYear = fyStartYear + 1;
  return {
    from: `${fyStartYear}-04-01`,
    to: `${fyEndYear}-03-31`,
    label: `FY ${fyStartYear}–${String(fyEndYear).slice(-2)}`,
  };
}

/**
 * Advances a recurring transaction rule date identically to SQL `private.advance_recurring_date`.
 */
export function advanceRecurringDate(
  freq: RecurrenceFreq,
  interval: number,
  byMonthDay: number | null,
  currentDate: string,
): string {
  const step = Math.max(1, Math.trunc(interval));
  const [y, m, d] = currentDate.split('-').map(Number);
  const year = y ?? 2026;
  const month = m ?? 1;
  const day = d ?? 1;

  if (freq === 'daily') {
    const next = new Date(Date.UTC(year, month - 1, day + step));
    return formatUtcYmd(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
  }

  if (freq === 'weekly') {
    const next = new Date(Date.UTC(year, month - 1, day + 7 * step));
    return formatUtcYmd(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
  }

  const totalMonths = freq === 'monthly' ? (year * 12 + (month - 1)) + step : (year * 12 + (month - 1)) + step * 12;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const desiredDay = byMonthDay ?? day;
  const clampedDay = Math.min(desiredDay, lastDayOfMonth(targetYear, targetMonth));
  return formatUtcYmd(targetYear, targetMonth, clampedDay);
}

export function addDaysLocal(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const next = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + days));
  return formatUtcYmd(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate());
}

export function nextMonthRange(startDate: string): { startDate: string; endDate: string; suggestedName: string } {
  const [y, m] = startDate.split('-').map(Number);
  const year = y ?? 2026;
  const month = m ?? 1;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const monthLabel = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(nextYear, nextMonth - 1, 1)));

  return {
    startDate: formatUtcYmd(nextYear, nextMonth, 1),
    endDate: formatUtcYmd(nextYear, nextMonth, lastDayOfMonth(nextYear, nextMonth)),
    suggestedName: `${monthLabel} Budget`,
  };
}
