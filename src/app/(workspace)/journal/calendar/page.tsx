import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { getJournalMonthCounts } from '@/features/journal/server/queries';
import { JournalCalendarClient } from '@/features/journal/components/journal-calendar-client';

export const metadata: Metadata = {
  title: 'Calendar — Private Journal',
};

function parseYearMonth(
  raw: string | undefined,
  fallbackToday: string,
): { year: number; month1Based: number } {
  if (raw && /^\d{4}-\d{2}$/.test(raw)) {
    const [yStr, mStr] = raw.split('-');
    const y = Number(yStr);
    const m = Number(mStr);
    if (y >= 1970 && y <= 2100 && m >= 1 && m <= 12) {
      return { year: y, month1Based: m };
    }
  }
  const [yStr, mStr] = fallbackToday.split('-');
  return { year: Number(yStr), month1Based: Number(mStr) };
}

export default async function JournalCalendarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const sp = await searchParams;
  const monthParam = typeof sp.month === 'string' ? sp.month : undefined;
  const { year, month1Based } = parseYearMonth(monthParam, today);

  const { counts, entries } = await getJournalMonthCounts(year, month1Based);

  return (
    <JournalCalendarClient
      year={year}
      month1Based={month1Based}
      todayLocal={today}
      counts={counts}
      entries={entries}
      hideJournalPreviews={ctx.settings.hide_journal_previews}
    />
  );
}
