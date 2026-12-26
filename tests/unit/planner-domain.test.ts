import { describe, expect, it } from 'vitest';
import {
  computeNextRecurrenceDate,
  computeSortKeyBetween,
  expandCalendarEvents,
  type CalendarEventLike,
} from '@/features/planner/domain/recurrence';

describe('planner/domain/recurrence', () => {
  it('clamps monthly 31st and yearly Feb 29 dates accurately to month end', () => {
    expect(
      computeNextRecurrenceDate({ freq: 'monthly', interval: 1, by_month_day: 31 }, '2026-01-31'),
    ).toBe('2026-02-28');
    expect(
      computeNextRecurrenceDate({ freq: 'monthly', interval: 1, by_month_day: 31 }, '2026-02-28'),
    ).toBe('2026-03-31');
    expect(
      computeNextRecurrenceDate({ freq: 'monthly', interval: 1, by_month_day: 31 }, '2024-01-31'),
    ).toBe('2024-02-29'); // leap year
    expect(
      computeNextRecurrenceDate({ freq: 'yearly', interval: 1, by_month_day: 29 }, '2024-02-29'),
    ).toBe('2025-02-28');
  });

  it('handles weekly by_weekday schedules and until boundary', () => {
    // 2026-12-21 is Monday (1)
    expect(
      computeNextRecurrenceDate({ freq: 'weekly', interval: 1, by_weekday: [1, 3, 5] }, '2026-12-21'),
    ).toBe('2026-12-23');
    expect(
      computeNextRecurrenceDate({ freq: 'weekly', interval: 2, by_weekday: [1, 5] }, '2026-12-25'),
    ).toBe('2027-01-04');
    expect(
      computeNextRecurrenceDate({ freq: 'daily', interval: 1, until: '2026-12-26' }, '2026-12-26'),
    ).toBeNull();
  });

  it('expands recurring calendar events with DST wall-clock stability and exceptions', () => {
    // US Spring-Forward DST happens on 2026-03-08 in America/New_York
    const timedEvent: CalendarEventLike = {
      id: 'ev-1',
      title: 'Standup',
      description: '',
      location: 'Zoom',
      all_day: false,
      start_at: '2026-03-07T14:00:00.000Z', // 09:00 EST (-05:00)
      end_at: '2026-03-07T14:30:00.000Z',
      start_date: null,
      end_date: null,
      timezone: 'America/New_York',
      recurrence: { freq: 'daily', interval: 1 },
      color: 'chart-1',
    };

    const expanded = expandCalendarEvents(
      [timedEvent],
      [
        {
          event_id: 'ev-1',
          original_start: '2026-03-08',
          is_cancelled: true,
          title: null,
          start_at: null,
          end_at: null,
          start_date: null,
          end_date: null,
          location: null,
        },
        {
          event_id: 'ev-1',
          original_start: '2026-03-09',
          is_cancelled: false,
          title: 'Monday Standup (Extended)',
          start_at: null,
          end_at: null,
          start_date: null,
          end_date: null,
          location: 'Room B',
        },
      ],
      '2026-03-07',
      '2026-03-09',
      'America/New_York',
    );

    expect(expanded).toHaveLength(2);
    expect(expanded[0]?.startAt).toBe('2026-03-07T14:00:00.000Z'); // 09:00 EST
    // After DST spring-forward, 09:00 EDT (-04:00) is 13:00Z!
    expect(expanded[1]?.startAt).toBe('2026-03-09T13:00:00.000Z');
    expect(expanded[1]?.title).toBe('Monday Standup (Extended)');
    expect(expanded[1]?.location).toBe('Room B');
  });

  it('expands multi-day all-day recurring events with cancellations and overrides', () => {
    const allDayEvent: CalendarEventLike = {
      id: 'ev-allday',
      title: 'Sprint Review',
      description: 'Bi-weekly review',
      location: '',
      all_day: true,
      start_at: null,
      end_at: null,
      start_date: '2026-12-01',
      end_date: '2026-12-02',
      timezone: 'Asia/Kolkata',
      recurrence: { freq: 'weekly', interval: 1 },
      color: 'chart-2',
    };

    const expanded = expandCalendarEvents(
      [allDayEvent],
      [
        {
          event_id: 'ev-allday',
          original_start: '2026-12-08',
          is_cancelled: true,
          title: null,
          start_at: null,
          end_at: null,
          start_date: null,
          end_date: null,
          location: null,
        },
        {
          event_id: 'ev-allday',
          original_start: '2026-12-15',
          is_cancelled: false,
          title: 'Year-End Review',
          start_at: null,
          end_at: null,
          start_date: '2026-12-16',
          end_date: '2026-12-16',
          location: 'HQ',
        },
      ],
      '2026-12-01',
      '2026-12-20',
      'Asia/Kolkata',
    );

    expect(expanded).toHaveLength(2);
    expect(expanded[0]).toMatchObject({ startDate: '2026-12-01', endDate: '2026-12-02', allDay: true });
    expect(expanded[1]).toMatchObject({
      startDate: '2026-12-16',
      endDate: '2026-12-16',
      title: 'Year-End Review',
      isException: true,
    });
  });

  it('produces strictly ordered COLLATE "C" fractional sort keys across repeated insertions', () => {
    const k1 = computeSortKeyBetween(null, null);
    const k0 = computeSortKeyBetween(null, k1);
    const k2 = computeSortKeyBetween(k1, null);
    const mid = computeSortKeyBetween(k1, k2);
    const tightMid = computeSortKeyBetween('a', 'b');

    expect(k0 < k1).toBe(true);
    expect(k1 < mid).toBe(true);
    expect(mid < k2).toBe(true);
    expect('a' < tightMid && tightMid < 'b').toBe(true);
  });
});
