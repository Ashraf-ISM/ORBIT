import { describe, expect, it } from 'vitest';
import {
  computeWeeklyInsights,
  defaultDashboardLayout,
  moveDashboardWidget,
  normalizeDashboardLayout,
  toggleDashboardWidget,
} from '@/features/dashboard/domain/widgets';

describe('dashboard/domain/widgets (DASH-05 & DASH-07)', () => {
  it('normalizes partial or invalid saved layouts and supports keyboard reorder & visibility toggles', () => {
    const normalized = normalizeDashboardLayout([
      { widget: 'recent_notes', visible: false, order: 0 },
      { widget: 'unknown_widget', visible: true, order: 1 },
    ]);
    expect(normalized[0]).toEqual({ widget: 'recent_notes', visible: false, order: 0 });
    expect(normalized.length).toBe(defaultDashboardLayout().length);

    const movedDown = moveDashboardWidget(normalized, 'recent_notes', 'down');
    expect(movedDown[1]?.widget).toBe('recent_notes');

    const toggled = toggleDashboardWidget(movedDown, 'recent_notes');
    expect(toggled[1]?.visible).toBe(true);
  });

  it('returns empty insights when user has no recorded data (never fabricates insights)', () => {
    const insights = computeWeeklyInsights({
      tasksCompletedLast7Days: 0,
      overdueTasksCount: 0,
      todayTasksRemaining: 0,
      activeHabitsCount: 0,
      habitCheckinsLast7Days: 0,
      averageHabitConsistencyPct: null,
      activeGoalsCount: 0,
      goalsNearCompletionCount: 0,
      notesUpdatedLast7Days: 0,
    });
    expect(insights).toEqual([]);
  });

  it('cites exact recorded numbers in rule-based weekly insights', () => {
    const insights = computeWeeklyInsights({
      tasksCompletedLast7Days: 9,
      overdueTasksCount: 2,
      todayTasksRemaining: 3,
      activeHabitsCount: 4,
      habitCheckinsLast7Days: 18,
      averageHabitConsistencyPct: 82,
      activeGoalsCount: 3,
      goalsNearCompletionCount: 1,
      notesUpdatedLast7Days: 5,
    });

    expect(insights.length).toBeGreaterThanOrEqual(3);
    expect(insights[0]?.headline).toContain('9 tasks completed');
    expect(insights.some((i) => i.headline.includes('2 overdue tasks'))).toBe(true);
    expect(insights.some((i) => i.headline.includes('82%'))).toBe(true);
  });
});
