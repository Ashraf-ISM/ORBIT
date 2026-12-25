import { describe, expect, it } from 'vitest';
import {
  formatLocalDateDisplay,
  greetingForLocalTime,
  isValidLocalDate,
  isValidTimeZone,
  todayLocal,
} from '@/lib/dates';

describe('lib/dates', () => {
  it('validates calendar local dates accurately including leap years', () => {
    expect(isValidLocalDate('2024-02-29')).toBe(true);
    expect(isValidLocalDate('2026-02-29')).toBe(false);
    expect(isValidLocalDate('2026-13-01')).toBe(false);
    expect(isValidLocalDate('2026-12-26')).toBe(true);
  });

  it('validates IANA timezones', () => {
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('America/New_York')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
  });

  it('computes todayLocal accurately across timezone date boundaries', () => {
    // 2026-12-25T20:00:00Z is 2026-12-26 01:30 in IST (+05:30), 2026-12-25 15:00 in New York (-05:00)
    const instant = new Date('2026-12-25T20:00:00.000Z');
    expect(todayLocal('Asia/Kolkata', instant)).toBe('2026-12-26');
    expect(todayLocal('America/New_York', instant)).toBe('2026-12-25');
    expect(todayLocal('UTC', instant)).toBe('2026-12-25');
  });

  it('returns contextual greetings in user local time', () => {
    expect(greetingForLocalTime('Asia/Kolkata', new Date('2026-12-26T04:00:00.000Z'))).toBe('Good morning');
    expect(greetingForLocalTime('Asia/Kolkata', new Date('2026-12-26T08:30:00.000Z'))).toBe('Good afternoon');
    expect(greetingForLocalTime('Asia/Kolkata', new Date('2026-12-26T14:00:00.000Z'))).toBe('Good evening');
  });

  it('formats local dates without timezone-shift drift', () => {
    const formatted = formatLocalDateDisplay('2026-12-26', 'en-IN');
    expect(formatted).toContain('26');
    expect(formatted).toContain('Dec');
    expect(formatted).toContain('2026');
  });
});
