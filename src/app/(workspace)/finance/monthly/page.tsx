import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import {
  buildMonthlyExpenseReport,
  getMonthRange,
  isValidYearMonth,
  shiftYearMonth,
} from '@/features/finance/domain/monthly-report';
import { summarizePeopleMonth } from '@/features/finance/domain/people';
import { getFinancePeriodSummary } from '@/features/finance/server/queries';
import {
  listPeople,
  listPeopleMoneyEntries,
  listTransactionsForRange,
} from '@/features/finance/server/people-queries';
import { MonthlyReportClient } from '@/features/finance/components/monthly-report-client';
import { COMMON_CURRENCIES } from '@/features/finance/schemas';

export const metadata: Metadata = { title: 'Monthly Expense Report' };

export default async function FinanceMonthlyReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireWorkspaceContext();
  const sp = await searchParams;
  const today = todayLocal(ctx.profile.timezone);

  const rawMonth = typeof sp.month === 'string' ? sp.month : null;
  const month = isValidYearMonth(rawMonth) ? rawMonth : today.slice(0, 7);
  const range = getMonthRange(month);

  const [txs, periodSummary, peopleEntries, people] = await Promise.all([
    listTransactionsForRange(range.from, range.to),
    getFinancePeriodSummary(range.from, range.to),
    listPeopleMoneyEntries({ from: range.from, to: range.to }),
    listPeople(true),
  ]);

  // Currencies actually used this month (never mix — D-007); default to profile currency.
  const usedCurrencies = [
    ...new Set([...periodSummary.map((p) => p.currency), ...txs.items.map((t) => t.currency)]),
  ].sort();
  const rawCurrency = typeof sp.currency === 'string' ? sp.currency.toUpperCase() : null;
  const fallback = usedCurrencies.includes(ctx.profile.default_currency)
    ? ctx.profile.default_currency
    : (usedCurrencies[0] ?? ctx.profile.default_currency);
  const currency =
    rawCurrency &&
    (usedCurrencies.includes(rawCurrency) ||
      (COMMON_CURRENCIES as readonly string[]).includes(rawCurrency))
      ? rawCurrency
      : fallback;

  const report = buildMonthlyExpenseReport(txs.items, month, currency, today);
  const peopleSummary = summarizePeopleMonth(peopleEntries.items, month, currency);
  const personNames = Object.fromEntries(people.map((p) => [p.id, p.name]));

  return (
    <MonthlyReportClient
      report={report}
      peopleSummary={peopleSummary}
      personNames={personNames}
      currencies={usedCurrencies.length > 0 ? usedCurrencies : [currency]}
      todayMonth={today.slice(0, 7)}
      prevMonth={shiftYearMonth(month, -1)}
      nextMonth={shiftYearMonth(month, 1)}
      truncated={txs.truncated}
    />
  );
}
