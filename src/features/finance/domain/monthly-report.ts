import Decimal from 'decimal.js';
import type { DecimalString } from '@/lib/money';
import type { CashflowKind, PaymentMethod } from '@/types/database';

/**
 * Pure Monthly Expense Report domain. Builds a full calendar-month picture (daily spend,
 * category / payment-method / week breakdowns, top expenses) from raw transactions for ONE
 * currency (D-007). Decimal-only arithmetic; percentages are display-only numbers.
 */

const YEAR_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function isValidYearMonth(value: string | null | undefined): value is string {
  return typeof value === 'string' && YEAR_MONTH_RE.test(value);
}

export interface MonthRange {
  month: string; // YYYY-MM
  from: string; // YYYY-MM-01
  to: string; // YYYY-MM-DD (last day)
  daysInMonth: number;
  label: string; // e.g. "January 2027"
  shortLabel: string; // e.g. "Jan 2027"
}

export function getMonthRange(month: string): MonthRange {
  const m = YEAR_MONTH_RE.exec(month);
  if (!m) throw new Error(`Invalid year-month: "${month}"`);
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const daysInMonth = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate();
  return {
    month,
    from: `${month}-01`,
    to: `${month}-${String(daysInMonth).padStart(2, '0')}`,
    daysInMonth,
    label: `${LONG_MONTHS[monthIdx]} ${year}`,
    shortLabel: `${SHORT_MONTHS[monthIdx]} ${year}`,
  };
}

export function shiftYearMonth(month: string, delta: number): string {
  const m = YEAR_MONTH_RE.exec(month);
  if (!m) throw new Error(`Invalid year-month: "${month}"`);
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

export interface MonthlyTxInput {
  id: string;
  type: CashflowKind;
  amount: DecimalString;
  currency: string;
  transactionDate: string;
  categoryName: string;
  paymentMethod: PaymentMethod | null;
  description: string;
  accountName: string;
}

export interface DailySpendPoint {
  day: number;
  ymd: string;
  expense: DecimalString;
  income: DecimalString;
  /** Expense bar height relative to the busiest day (0-100). */
  heightPct: number;
  isFuture: boolean;
}

export interface ReportBreakdownRow {
  key: string;
  amount: DecimalString;
  count: number;
  pct: number;
}

export interface WeekBucket {
  label: string; // e.g. "1–7"
  expense: DecimalString;
  pct: number;
}

export interface MonthlyExpenseReport {
  range: MonthRange;
  currency: string;
  income: DecimalString;
  expense: DecimalString;
  net: DecimalString;
  savingsRatePct: number | null;
  transactionCount: number;
  expenseCount: number;
  /** Average spend per elapsed day (current month) or per calendar day (past months). */
  avgDailyExpense: DecimalString;
  elapsedDays: number;
  /** Simple linear projection for an in-progress month; null for past/future months. */
  projectedMonthExpense: DecimalString | null;
  daily: DailySpendPoint[];
  byCategory: ReportBreakdownRow[];
  byPaymentMethod: ReportBreakdownRow[];
  byWeek: WeekBucket[];
  topExpenses: MonthlyTxInput[];
  biggestSpendDay: { ymd: string; amount: DecimalString } | null;
  noSpendDays: number;
}

function pctOf(part: Decimal, total: Decimal): number {
  return total.gt(0) ? Math.round(part.div(total).times(100).toNumber()) : 0;
}

export function buildMonthlyExpenseReport(
  transactions: readonly MonthlyTxInput[],
  month: string,
  currency: string,
  todayLocal: string,
): MonthlyExpenseReport {
  const range = getMonthRange(month);
  const target = currency.trim().toUpperCase();
  const rows = transactions.filter(
    (t) =>
      t.currency.trim().toUpperCase() === target &&
      t.transactionDate >= range.from &&
      t.transactionDate <= range.to,
  );

  const dailyExp = new Array<Decimal>(range.daysInMonth).fill(new Decimal(0));
  const dailyInc = new Array<Decimal>(range.daysInMonth).fill(new Decimal(0));
  const byCat = new Map<string, { amt: Decimal; count: number }>();
  const byPm = new Map<string, { amt: Decimal; count: number }>();
  let income = new Decimal(0);
  let expense = new Decimal(0);
  let expenseCount = 0;

  for (const t of rows) {
    const amt = new Decimal(t.amount);
    const dayIdx = Number(t.transactionDate.slice(8, 10)) - 1;
    if (t.type === 'income') {
      income = income.plus(amt);
      dailyInc[dayIdx] = dailyInc[dayIdx]!.plus(amt);
      continue;
    }
    expense = expense.plus(amt);
    expenseCount += 1;
    dailyExp[dayIdx] = dailyExp[dayIdx]!.plus(amt);

    const catKey = t.categoryName || 'Uncategorized';
    const c = byCat.get(catKey) ?? { amt: new Decimal(0), count: 0 };
    byCat.set(catKey, { amt: c.amt.plus(amt), count: c.count + 1 });

    const pmKey = t.paymentMethod ?? 'unspecified';
    const p = byPm.get(pmKey) ?? { amt: new Decimal(0), count: 0 };
    byPm.set(pmKey, { amt: p.amt.plus(amt), count: p.count + 1 });
  }

  // Elapsed days: full month for past months, today's day-of-month for the current month.
  const isCurrentMonth = todayLocal.startsWith(`${month}-`);
  const isFutureMonth = !isCurrentMonth && range.from > todayLocal;
  const elapsedDays = isFutureMonth
    ? 0
    : isCurrentMonth
      ? Math.min(Number(todayLocal.slice(8, 10)), range.daysInMonth)
      : range.daysInMonth;

  const maxDay = dailyExp.reduce((m, d) => (d.gt(m) ? d : m), new Decimal(0));
  const daily: DailySpendPoint[] = dailyExp.map((d, idx) => {
    const ymd = `${month}-${String(idx + 1).padStart(2, '0')}`;
    return {
      day: idx + 1,
      ymd,
      expense: d.toFixed(4),
      income: dailyInc[idx]!.toFixed(4),
      heightPct: maxDay.gt(0) ? Math.round(d.div(maxDay).times(100).toNumber()) : 0,
      isFuture: ymd > todayLocal,
    };
  });

  let biggestSpendDay: MonthlyExpenseReport['biggestSpendDay'] = null;
  if (maxDay.gt(0)) {
    const idx = dailyExp.findIndex((d) => d.eq(maxDay));
    biggestSpendDay = { ymd: daily[idx]!.ymd, amount: maxDay.toFixed(4) };
  }

  const noSpendDays = daily
    .slice(0, elapsedDays)
    .filter((d) => new Decimal(d.expense).eq(0)).length;

  const weekDefs: Array<[number, number]> = [
    [1, 7],
    [8, 14],
    [15, 21],
    [22, 28],
    [29, range.daysInMonth],
  ];
  const byWeek: WeekBucket[] = weekDefs
    .filter(([start, end]) => start <= end)
    .map(([start, end]) => {
      const sum = dailyExp.slice(start - 1, end).reduce((acc, d) => acc.plus(d), new Decimal(0));
      return {
        label: start === end ? `${start}` : `${start}–${end}`,
        expense: sum.toFixed(4),
        pct: pctOf(sum, expense),
      };
    });

  const toRows = (map: Map<string, { amt: Decimal; count: number }>): ReportBreakdownRow[] =>
    [...map.entries()]
      .map(([key, v]) => ({ key, amount: v.amt.toFixed(4), count: v.count, pct: pctOf(v.amt, expense) }))
      .sort((a, b) => new Decimal(b.amount).comparedTo(new Decimal(a.amount)));

  const topExpenses = rows
    .filter((t) => t.type === 'expense')
    .sort((a, b) => new Decimal(b.amount).comparedTo(new Decimal(a.amount)))
    .slice(0, 5);

  const avgDaily = elapsedDays > 0 ? expense.div(elapsedDays) : new Decimal(0);
  const projected =
    isCurrentMonth && elapsedDays > 0 && elapsedDays < range.daysInMonth
      ? avgDaily.times(range.daysInMonth).toFixed(4)
      : null;

  return {
    range,
    currency: target,
    income: income.toFixed(4),
    expense: expense.toFixed(4),
    net: income.minus(expense).toFixed(4),
    savingsRatePct: income.gt(0)
      ? Math.round(income.minus(expense).div(income).times(1000).toNumber()) / 10
      : null,
    transactionCount: rows.length,
    expenseCount,
    avgDailyExpense: avgDaily.toFixed(4),
    elapsedDays,
    projectedMonthExpense: projected,
    daily,
    byCategory: toRows(byCat),
    byPaymentMethod: toRows(byPm),
    byWeek,
    topExpenses,
    biggestSpendDay,
    noSpendDays,
  };
}
