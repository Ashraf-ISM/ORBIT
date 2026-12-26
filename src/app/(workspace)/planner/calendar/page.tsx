import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { isValidLocalDate, todayLocal } from '@/lib/dates';
import { addDaysYmd, startOfWeekYmd } from '@/features/growth/domain/habits';
import { listEventsInRange, listTasksInDateRange } from '@/features/planner/server/queries';
import { CalendarClient } from '@/features/planner/components/calendar-client';

export const metadata: Metadata = {
  title: 'Calendar — Planner',
};

function buildDateGrid(
  view: 'month' | 'week' | 'day',
  anchorDate: string,
  weekStart: number,
): { days: string[]; prevDate: string; nextDate: string } {
  if (view === 'day') {
    return {
      days: [anchorDate],
      prevDate: addDaysYmd(anchorDate, -1),
      nextDate: addDaysYmd(anchorDate, 1),
    };
  }
  if (view === 'week') {
    const start = startOfWeekYmd(anchorDate, weekStart);
    const days = Array.from({ length: 7 }, (_, i) => addDaysYmd(start, i));
    return {
      days,
      prevDate: addDaysYmd(anchorDate, -7),
      nextDate: addDaysYmd(anchorDate, 7),
    };
  }
  // month (6-week calendar grid starting at weekStart)
  const firstOfMonth = `${anchorDate.slice(0, 7)}-01`;
  const gridStart = startOfWeekYmd(firstOfMonth, weekStart);
  const days = Array.from({ length: 42 }, (_, i) => addDaysYmd(gridStart, i));
  const [y, m] = anchorDate.split('-').map(Number);
  const prevMonthDate = new Date(Date.UTC((y ?? 2026), (m ?? 1) - 2, 1));
  const nextMonthDate = new Date(Date.UTC((y ?? 2026), (m ?? 1), 1));
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-01`;
  return {
    days,
    prevDate: fmt(prevMonthDate),
    nextDate: fmt(nextMonthDate),
  };
}

export default async function PlannerCalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; date?: string }>;
}) {
  const ctx = await requireWorkspaceContext();
  const params = await searchParams;
  const tz = ctx.profile.timezone || 'Asia/Kolkata';
  const today = todayLocal(tz);

  const view: 'month' | 'week' | 'day' =
    params.view === 'week' || params.view === 'day' ? params.view : 'month';
  const anchorDate = params.date && isValidLocalDate(params.date) ? params.date : today;

  const { days, prevDate, nextDate } = buildDateGrid(view, anchorDate, ctx.profile.week_start);
  const rangeStart = days[0] ?? anchorDate;
  const rangeEnd = days[days.length - 1] ?? anchorDate;

  const [events, tasks] = await Promise.all([
    listEventsInRange(rangeStart, rangeEnd, tz),
    listTasksInDateRange(rangeStart, rangeEnd),
  ]);

  return (
    <CalendarClient
      view={view}
      anchorDate={anchorDate}
      todayLocal={today}
      timezone={tz}
      days={days}
      prevDate={prevDate}
      nextDate={nextDate}
      events={events}
      tasks={tasks}
    />
  );
}
