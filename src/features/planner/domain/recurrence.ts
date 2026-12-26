import { TZDate } from '@date-fns/tz';

export type RecurrenceFreq = 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface RecurrenceRule {
  freq: RecurrenceFreq;
  interval: number;
  by_weekday?: number[]; // ISO 1=Mon..7=Sun
  by_month_day?: number; // 1..31 (clamped to month end)
  until?: string; // YYYY-MM-DD inclusive
}

function parseYmd(ymd: string): { year: number; month: number; day: number } {
  const parts = ymd.split('-').map(Number);
  return {
    year: parts[0] ?? 2026,
    month: parts[1] ?? 1,
    day: parts[2] ?? 1,
  };
}

function formatYmd(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addDays(ymd: string, days: number): string {
  const { year, month, day } = parseYmd(ymd);
  const d = new Date(Date.UTC(year, month - 1, day + days));
  return formatYmd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

function isoWeekday(ymd: string): number {
  const { year, month, day } = parseYmd(ymd);
  const wd = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

function diffDays(fromYmd: string, toYmd: string): number {
  const a = parseYmd(fromYmd);
  const b = parseYmd(toYmd);
  const ms = Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day);
  return Math.round(ms / 86_400_000);
}

/**
 * Computes the next recurrence local date strictly after `currentYmd`,
 * clamping monthly/yearly month-end dates (29/30/31 -> Feb 28/29, Apr 30, etc.).
 */
export function computeNextRecurrenceDate(
  rule: RecurrenceRule,
  currentYmd: string,
): string | null {
  const interval = Math.max(1, Math.min(365, Math.floor(rule.interval)));
  let next: string;

  if (rule.freq === 'daily') {
    next = addDays(currentYmd, interval);
  } else if (rule.freq === 'weekly') {
    const weekdays = [...new Set((rule.by_weekday ?? []).filter((d) => d >= 1 && d <= 7))].sort(
      (a, b) => a - b,
    );
    if (weekdays.length === 0) {
      next = addDays(currentYmd, 7 * interval);
    } else {
      const currWd = isoWeekday(currentYmd);
      const laterSameWeek = weekdays.find((wd) => wd > currWd);
      if (laterSameWeek !== undefined) {
        next = addDays(currentYmd, laterSameWeek - currWd);
      } else {
        const firstWd = weekdays[0] ?? currWd;
        // Jump to Monday of current week + 7*interval + (firstWd - 1)
        const mondayOffset = -(currWd - 1);
        next = addDays(currentYmd, mondayOffset + 7 * interval + (firstWd - 1));
      }
    }
  } else if (rule.freq === 'monthly') {
    const { year, month, day } = parseYmd(currentYmd);
    const totalMonths = year * 12 + (month - 1) + interval;
    const nextYear = Math.floor(totalMonths / 12);
    const nextMonth = (totalMonths % 12) + 1;
    const desiredDay = rule.by_month_day ?? day;
    const clampedDay = Math.min(desiredDay, daysInMonth(nextYear, nextMonth));
    next = formatYmd(nextYear, nextMonth, clampedDay);
  } else {
    // yearly
    const { year, month, day } = parseYmd(currentYmd);
    const nextYear = year + interval;
    const desiredDay = rule.by_month_day ?? day;
    const clampedDay = Math.min(desiredDay, daysInMonth(nextYear, month));
    next = formatYmd(nextYear, month, clampedDay);
  }

  if (rule.until && next > rule.until) {
    return null;
  }
  return next;
}

export interface CalendarEventLike {
  id: string;
  title: string;
  description: string;
  location: string;
  all_day: boolean;
  start_at: string | null;
  end_at: string | null;
  start_date: string | null;
  end_date: string | null;
  timezone: string;
  recurrence: RecurrenceRule | null;
  color: string;
}

export interface CalendarEventExceptionLike {
  event_id: string;
  original_start: string;
  is_cancelled: boolean;
  title: string | null;
  start_at: string | null;
  end_at: string | null;
  start_date: string | null;
  end_date: string | null;
  location: string | null;
}

export interface ExpandedCalendarOccurrence {
  eventId: string;
  occurrenceKey: string;
  originalStart: string;
  title: string;
  description: string;
  location: string;
  allDay: boolean;
  startDate: string; // YYYY-MM-DD in display timezone
  endDate: string; // YYYY-MM-DD inclusive
  startAt: string | null; // ISO UTC instant when timed
  endAt: string | null;
  color: string;
  isRecurring: boolean;
  isException: boolean;
}

function localDateOfInstant(iso: string, tz: string): string {
  const z = new TZDate(new Date(iso), tz);
  return formatYmd(z.getFullYear(), z.getMonth() + 1, z.getDate());
}

/**
 * DST-safe local wall-clock instant construction: preserves hour/minute/second
 * in `tz` on the target `localYmd`.
 */
function wallClockOnDateIso(localYmd: string, templateIso: string, tz: string): string {
  const tpl = new TZDate(new Date(templateIso), tz);
  const { year, month, day } = parseYmd(localYmd);
  const constructed = new TZDate(
    year,
    month - 1,
    day,
    tpl.getHours(),
    tpl.getMinutes(),
    tpl.getSeconds(),
    tpl.getMilliseconds(),
    tz,
  );
  return new Date(constructed.getTime()).toISOString();
}

export function expandCalendarEvents(
  events: readonly CalendarEventLike[],
  exceptions: readonly CalendarEventExceptionLike[],
  rangeStartYmd: string,
  rangeEndYmd: string,
  displayTimezone: string,
): ExpandedCalendarOccurrence[] {
  const excByKey = new Map<string, CalendarEventExceptionLike>();
  for (const ex of exceptions) {
    excByKey.set(`${ex.event_id}::${ex.original_start}`, ex);
  }

  const occurrences: ExpandedCalendarOccurrence[] = [];

  for (const ev of events) {
    const evTz = ev.timezone || displayTimezone || 'Asia/Kolkata';

    if (ev.all_day) {
      if (!ev.start_date || !ev.end_date) continue;
      const spanDays = Math.max(0, diffDays(ev.start_date, ev.end_date));

      let occStart: string | null = ev.start_date;
      let guard = 0;

      while (occStart && occStart <= rangeEndYmd && guard < 400) {
        const occEnd = addDays(occStart, spanDays);
        const ex = excByKey.get(`${ev.id}::${occStart}`);
        if (!ex?.is_cancelled) {
          const effStart = ex?.start_date ?? occStart;
          const effEnd = ex?.end_date ?? occEnd;
          if (effEnd >= rangeStartYmd && effStart <= rangeEndYmd) {
            occurrences.push({
              eventId: ev.id,
              occurrenceKey: `${ev.id}:${occStart}`,
              originalStart: occStart,
              title: ex?.title ?? ev.title,
              description: ev.description,
              location: ex?.location ?? ev.location,
              allDay: true,
              startDate: effStart,
              endDate: effEnd,
              startAt: null,
              endAt: null,
              color: ev.color,
              isRecurring: ev.recurrence !== null,
              isException: Boolean(ex),
            });
          }
        }
        if (!ev.recurrence) break;
        occStart = computeNextRecurrenceDate(ev.recurrence, occStart);
        guard += 1;
      }
      continue;
    }

    // Timed event
    if (!ev.start_at || !ev.end_at) continue;
    const durationMs = Math.max(60_000, new Date(ev.end_at).getTime() - new Date(ev.start_at).getTime());
    const baseLocalDate = localDateOfInstant(ev.start_at, evTz);

    let occLocalDate: string | null = baseLocalDate;
    let guard = 0;

    while (occLocalDate && occLocalDate <= addDays(rangeEndYmd, 1) && guard < 400) {
      const occStartIso =
        occLocalDate === baseLocalDate
          ? new Date(ev.start_at).toISOString()
          : wallClockOnDateIso(occLocalDate, ev.start_at, evTz);
      const occEndIso = new Date(new Date(occStartIso).getTime() + durationMs).toISOString();

      const ex = excByKey.get(`${ev.id}::${occStartIso}`) ?? excByKey.get(`${ev.id}::${occLocalDate}`);
      if (!ex?.is_cancelled) {
        const effStartIso = ex?.start_at ? new Date(ex.start_at).toISOString() : occStartIso;
        const effEndIso = ex?.end_at ? new Date(ex.end_at).toISOString() : occEndIso;
        const displayStartDate = localDateOfInstant(effStartIso, displayTimezone);
        const displayEndDate = localDateOfInstant(effEndIso, displayTimezone);

        if (displayEndDate >= rangeStartYmd && displayStartDate <= rangeEndYmd) {
          occurrences.push({
            eventId: ev.id,
            occurrenceKey: `${ev.id}:${occStartIso}`,
            originalStart: occStartIso,
            title: ex?.title ?? ev.title,
            description: ev.description,
            location: ex?.location ?? ev.location,
            allDay: false,
            startDate: displayStartDate,
            endDate: displayEndDate,
            startAt: effStartIso,
            endAt: effEndIso,
            color: ev.color,
            isRecurring: ev.recurrence !== null,
            isException: Boolean(ex),
          });
        }
      }

      if (!ev.recurrence) break;
      occLocalDate = computeNextRecurrenceDate(ev.recurrence, occLocalDate);
      guard += 1;
    }
  }

  return occurrences.sort((a, b) => {
    if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
    return (a.startAt ?? '').localeCompare(b.startAt ?? '');
  });
}

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = ALPHABET.length;

/**
 * Generates a deterministic ASCII sort key strictly between `before` and `after`
 * under PostgreSQL `COLLATE "C"` ordering (for Kanban tasks, subtasks, milestones).
 */
export function computeSortKeyBetween(
  before: string | null | undefined,
  after: string | null | undefined,
): string {
  const a = before ?? '';
  const b = after ?? '';

  if (!a && !b) return 'V';
  if (!a) {
    // Strictly less than b
    const firstIdx = ALPHABET.indexOf(b[0] ?? 'V');
    if (firstIdx > 1) {
      return ALPHABET[Math.floor(firstIdx / 2)] ?? '0';
    }
    return `0${computeSortKeyBetween('', b.slice(1) || 'V')}`;
  }
  if (!b) {
    // Strictly greater than a
    const lastIdx = ALPHABET.indexOf(a[0] ?? 'V');
    if (lastIdx >= 0 && lastIdx < BASE - 2) {
      return ALPHABET[Math.ceil((lastIdx + BASE - 1) / 2)] ?? 'z';
    }
    return `${a}V`;
  }

  if (a >= b) {
    return `${a}V`;
  }

  // Lexicographical midpoint between a and b (a < b)
  let prefix = '';
  let i = 0;
  while (true) {
    const ai = i < a.length ? ALPHABET.indexOf(a[i]!) : 0;
    const bi = i < b.length ? ALPHABET.indexOf(b[i]!) : BASE - 1;
    const safeA = ai < 0 ? 0 : ai;
    const safeB = bi < 0 ? BASE - 1 : bi;

    if (safeA === safeB) {
      prefix += ALPHABET[safeA]!;
      i += 1;
      continue;
    }

    if (safeB - safeA > 1) {
      const mid = Math.floor((safeA + safeB) / 2);
      return prefix + ALPHABET[mid]!;
    }

    // Adjacent chars: keep a's char and bisect remainder strictly > a
    prefix += ALPHABET[safeA]!;
    i += 1;
    while (true) {
      const nextA = i < a.length ? ALPHABET.indexOf(a[i]!) : -1;
      if (nextA < BASE - 2) {
        const mid = Math.floor(((nextA < 0 ? 0 : nextA) + BASE) / 2);
        return prefix + ALPHABET[mid]!;
      }
      prefix += ALPHABET[BASE - 1]!;
      i += 1;
    }
  }
}
