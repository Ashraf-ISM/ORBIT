import { describe, expect, it } from 'vitest';
import {
  computeWeeklyInsights,
  defaultDashboardLayout,
  moveDashboardWidget,
  normalizeDashboardLayout,
  toggleDashboardWidget,
} from '@/features/dashboard/domain/widgets';
import {
  buildSixMonthCashflowSeries,
  computeDashboardFinanceKpis,
  formatCompactAxisTick,
  mergeDashboardHeroGoals,
} from '@/features/dashboard/domain/finance-metrics';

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

describe('dashboard/domain/finance-metrics (Glassmorphism Dashboard KPIs & Cash Flow)', () => {
  it('formats compact axis ticks cleanly across Indian and standard magnitudes', () => {
    expect(formatCompactAxisTick(0)).toBe('0');
    expect(formatCompactAxisTick(500)).toBe('500');
    expect(formatCompactAxisTick(40_000)).toBe('40K');
    expect(formatCompactAxisTick(150_000)).toBe('1.5L');
    expect(formatCompactAxisTick(20_000_000)).toBe('2Cr');
  });

  it('builds a 6-month trailing cash flow series and computes real MoM deltas without inventing missing data', () => {
    const empty = buildSixMonthCashflowSeries('2026-12-26', [], 'INR');
    expect(empty.hasActivity).toBe(false);
    expect(empty.points.map((p) => p.label)).toEqual(['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);

    const trendRows = [
      {
        monthStart: '2026-11-01',
        currency: 'INR',
        income: '80000.0000',
        expense: '50000.0000',
        netCashflow: '30000.0000',
      },
      {
        monthStart: '2026-12-01',
        currency: 'INR',
        income: '85000.0000',
        expense: '48200.0000',
        netCashflow: '36800.0000',
      },
    ];

    const series = buildSixMonthCashflowSeries('2026-12-26', trendRows, 'INR');
    expect(series.hasActivity).toBe(true);
    expect(series.yAxisMax).toBeGreaterThanOrEqual(85_000);
    expect(series.points[5]?.incomeHeightPct).toBeGreaterThan(series.points[5]?.expenseHeightPct ?? 0);

    const kpis = computeDashboardFinanceKpis({
      todayYmd: '2026-12-26',
      preferredCurrency: 'INR',
      netWorthByCurrency: { INR: '124500.0000' },
      monthlySummary: [
        {
          currency: 'INR',
          income: '85000.0000',
          expense: '48200.0000',
          expenseExclDebt: '48200.0000',
          netCashflow: '36800.0000',
          savingsRatePct: 43.3,
        },
      ],
      trendRows,
    });

    expect(kpis.monthShortLabel).toBe('Dec');
    expect(kpis.netWorth).toBe('124500.0000');
    expect(kpis.incomeDeltaPct).toBe(6.2); // 6.25% -> 6.2 under ROUND_HALF_EVEN
    expect(kpis.expenseDeltaPct).toBe(-3.6);
    expect(kpis.savingsRateDeltaPp).toBe(5.8);
  });

  it('merges active savings goals and growth goals with clamped progress and alternating tones', () => {
    const merged = mergeDashboardHeroGoals({
      savingsGoals: [
        {
          id: 's1',
          name: 'Emergency Fund',
          currency: 'INR',
          targetAmount: '150000.0000',
          targetDate: '2027-06-01',
          progressPct: 72,
        },
      ],
      growthGoals: [
        {
          id: 'g1',
          title: 'AWS Certification',
          targetDate: null,
          percent: 60,
          category: 'Career',
        },
      ],
      limit: 4,
    });

    expect(merged).toHaveLength(2);
    expect(merged[0]).toMatchObject({
      kind: 'savings',
      title: 'Emergency Fund',
      percent: 72,
      tone: 'emerald',
      href: '/finance/savings/s1',
    });
    expect(merged[1]).toMatchObject({
      kind: 'growth',
      title: 'AWS Certification',
      percent: 60,
      tone: 'blue',
      href: '/growth/goals/g1',
    });
  });
});
