import { describe, expect, it } from 'vitest';
import {
  computeGoalProgress,
  computeHabitStats,
  isHabitScheduledOn,
  type HabitLike,
  type HabitLogLike,
} from '@/features/growth/domain/habits';

describe('growth/domain/habits (§6 Growth semantics)', () => {
  it('keeps daily streak intact when today is not yet logged and treats skips transparently', () => {
    const habit: HabitLike = {
      schedule: 'daily',
      target_per_week: null,
      days_of_week: null,
      target_count: 1,
      start_date: '2026-12-20',
    };
    const logs: HabitLogLike[] = [
      { log_date: '2026-12-22', status: 'done', count: 1 },
      { log_date: '2026-12-23', status: 'done', count: 1 },
      { log_date: '2026-12-24', status: 'skipped', count: 0 },
      { log_date: '2026-12-25', status: 'done', count: 1 },
    ];

    const stats = computeHabitStats(habit, logs, '2026-12-26', 1, 7);
    expect(stats.currentStreak).toBe(3); // 22, 23, (skip 24 transparent), 25; today 26 unlogged doesn't break
    expect(stats.bestStreak).toBe(3);
    expect(stats.skippedInWindow).toBe(1);
    expect(stats.completedInWindow).toBe(3);
    // Scheduled days before today: 20,21 (missed), 22,23 (done), 24 (skipped), 25 (done) -> 6 - 1 = 5 denom -> 3/5 = 60%
    expect(stats.consistencyPct).toBe(60);
    expect(stats.heatmap).toHaveLength(84);
  });

  it('uses supportive, non-punitive messaging after a missed streak', () => {
    const habit: HabitLike = {
      schedule: 'daily',
      target_per_week: null,
      days_of_week: null,
      target_count: 1,
      start_date: '2026-12-10',
    };
    const logs: HabitLogLike[] = [
      { log_date: '2026-12-15', status: 'done', count: 1 },
      { log_date: '2026-12-16', status: 'done', count: 1 },
    ];
    const stats = computeHabitStats(habit, logs, '2026-12-26', 1, 30);
    expect(stats.currentStreak).toBe(0);
    expect(stats.bestStreak).toBe(2);
    expect(stats.supportiveMessage).toMatch(/Welcome back/i);
  });

  it('evaluates specific_days schedules accurately and ignores unscheduled days', () => {
    const habit: HabitLike = {
      schedule: 'specific_days',
      target_per_week: null,
      days_of_week: [1, 3, 5], // Mon, Wed, Fri
      target_count: 1,
      start_date: '2026-12-14', // Monday
    };
    expect(isHabitScheduledOn(habit, '2026-12-14')).toBe(true); // Mon
    expect(isHabitScheduledOn(habit, '2026-12-15')).toBe(false); // Tue
    expect(isHabitScheduledOn(habit, '2026-12-16')).toBe(true); // Wed

    const logs: HabitLogLike[] = [
      { log_date: '2026-12-21', status: 'done', count: 1 }, // Mon
      { log_date: '2026-12-23', status: 'done', count: 1 }, // Wed
      { log_date: '2026-12-25', status: 'done', count: 1 }, // Fri
    ];
    const stats = computeHabitStats(habit, logs, '2026-12-26', 1, 14);
    expect(stats.currentStreak).toBe(3);
  });

  it('evaluates weekly_target streaks across completed weeks and current week', () => {
    const habit: HabitLike = {
      schedule: 'weekly_target',
      target_per_week: 2,
      days_of_week: null,
      target_count: 1,
      start_date: '2026-12-07', // Mon
    };
    const logs: HabitLogLike[] = [
      // Week of Dec 7: 2 logs -> met
      { log_date: '2026-12-08', status: 'done', count: 1 },
      { log_date: '2026-12-10', status: 'done', count: 1 },
      // Week of Dec 14: 2 logs -> met
      { log_date: '2026-12-15', status: 'done', count: 1 },
      { log_date: '2026-12-18', status: 'done', count: 1 },
      // Week of Dec 21 (current week on Sat Dec 26): 1 log so far -> not yet met, shouldn't erase prior 2 weeks
      { log_date: '2026-12-22', status: 'done', count: 1 },
    ];

    const stats = computeHabitStats(habit, logs, '2026-12-26', 1, 30);
    expect(stats.currentStreak).toBe(2);
    expect(stats.bestStreak).toBe(2);

    // Meeting current week increases currentStreak to 3
    const statsMet = computeHabitStats(
      habit,
      [...logs, { log_date: '2026-12-26', status: 'done', count: 1 }],
      '2026-12-26',
      1,
      30,
    );
    expect(statsMet.currentStreak).toBe(3);
    expect(statsMet.bestStreak).toBe(3);
  });

  it('computes goal progress accurately across milestones, numeric, manual, and tasks modes', () => {
    expect(
      computeGoalProgress(
        { status: 'active', progress_mode: 'milestones', target_value: null, current_value: '0', manual_progress: 0 },
        [{ completed_at: '2026-12-01T00:00:00Z' }, { completed_at: null }, { completed_at: '2026-12-10T00:00:00Z' }],
      ).percent,
    ).toBe(67);

    expect(
      computeGoalProgress(
        { status: 'active', progress_mode: 'numeric', target_value: '100', current_value: '125', manual_progress: 0 },
        [],
      ).percent,
    ).toBe(100);

    expect(
      computeGoalProgress(
        { status: 'active', progress_mode: 'manual', target_value: null, current_value: '0', manual_progress: 45 },
        [],
      ).percent,
    ).toBe(45);

    expect(
      computeGoalProgress(
        { status: 'active', progress_mode: 'tasks', target_value: null, current_value: '0', manual_progress: 0 },
        [],
        [{ status: 'done' }, { status: 'todo' }, { status: 'cancelled' }],
      ),
    ).toMatchObject({ percent: 50, completedCount: 1, totalCount: 2 });
  });
});
