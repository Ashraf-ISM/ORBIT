import type { Metadata } from 'next';
import { z } from 'zod';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { listAccountsWithBalances, listCategories } from '@/features/finance/server/queries';
import { listPeople, listPeopleMoneyEntries } from '@/features/finance/server/people-queries';
import {
  computeOverallTotals,
  computePersonBalances,
  summarizePeopleMonth,
} from '@/features/finance/domain/people';
import {
  getMonthRange,
  isValidYearMonth,
  shiftYearMonth,
} from '@/features/finance/domain/monthly-report';
import { PeopleMoneyClient } from '@/features/finance/components/people-money-client';

export const metadata: Metadata = { title: 'People & Family Money' };

export default async function FinancePeoplePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireWorkspaceContext();
  const sp = await searchParams;
  const today = todayLocal(ctx.profile.timezone);
  const currency = ctx.profile.default_currency || 'INR';

  const rawPerson = typeof sp.person === 'string' ? sp.person : null;
  const selectedPersonId =
    rawPerson && z.string().uuid().safeParse(rawPerson).success ? rawPerson : null;
  const rawMonth = typeof sp.month === 'string' ? sp.month : null;
  const month = isValidYearMonth(rawMonth) ? rawMonth : today.slice(0, 7);
  const monthRange = getMonthRange(month);

  const [people, entries, accounts, categories] = await Promise.all([
    listPeople(true),
    listPeopleMoneyEntries(),
    listAccountsWithBalances(false),
    listCategories(false),
  ]);

  const balancesMap = computePersonBalances(entries.items, today);
  const overall = computeOverallTotals(balancesMap, currency);
  const monthSummary = summarizePeopleMonth(entries.items, month, currency);
  const personBalances = Object.fromEntries(
    people.map((p) => [p.id, balancesMap.get(p.id)?.find((b) => b.currency === currency) ?? null]),
  );
  const history = entries.items.filter(
    (e) =>
      (!selectedPersonId || e.personId === selectedPersonId) &&
      e.entryDate >= monthRange.from &&
      e.entryDate <= monthRange.to,
  );

  return (
    <PeopleMoneyClient
      people={people}
      personBalances={personBalances}
      overall={overall}
      monthSummary={monthSummary}
      history={history}
      entriesTruncated={entries.truncated}
      accounts={accounts}
      categories={categories}
      currency={currency}
      todayLocal={today}
      monthRange={monthRange}
      prevMonth={shiftYearMonth(month, -1)}
      nextMonth={shiftYearMonth(month, 1)}
      selectedPersonId={selectedPersonId}
    />
  );
}
