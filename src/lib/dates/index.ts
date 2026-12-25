import { TZDate } from '@date-fns/tz';
import { format } from 'date-fns';

/**
 * Date-only string (`YYYY-MM-DD`) in the user's local timezone.
 * Distinct from UTC timestamp instants (`timestamptz`).
 */
export type LocalDate = `${number}-${number}-${number}`;

const LOCAL_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidLocalDate(value: string): value is LocalDate {
  if (!LOCAL_DATE_REGEX.test(value)) return false;
  const parts = value.split('-').map(Number);
  const year = parts[0] ?? 0;
  const month = parts[1] ?? 0;
  const day = parts[2] ?? 0;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function isValidTimeZone(tz: string): boolean {
  if (!tz || tz.length > 64) return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function todayLocal(timezone: string, now: Date = new Date()): LocalDate {
  const safeTz = isValidTimeZone(timezone) ? timezone : 'Asia/Kolkata';
  const zoned = new TZDate(now, safeTz);
  return format(zoned, 'yyyy-MM-dd') as LocalDate;
}

export function greetingForLocalTime(timezone: string, now: Date = new Date()): string {
  const safeTz = isValidTimeZone(timezone) ? timezone : 'Asia/Kolkata';
  const zoned = new TZDate(now, safeTz);
  const hour = zoned.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function formatLocalDateDisplay(
  localDate: LocalDate,
  locale = 'en-IN',
): string {
  const parts = localDate.split('-').map(Number);
  const year = parts[0] ?? 2026;
  const month = parts[1] ?? 1;
  const day = parts[2] ?? 1;
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate);
}
