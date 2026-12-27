import 'server-only';
import { todayLocal } from '@/lib/dates';
import type { WorkspaceContext } from '@/lib/auth/session';
import { addDaysYmd } from '@/features/growth/domain/habits';
import { getGrowthAnalytics } from '@/features/growth/server/queries';
import {
  getPlannerSummaryCounts,
  getTodayPlannerData,
  listEventsInRange,
} from '@/features/planner/server/queries';
import { getNotesRecentSummary } from '@/features/vault/server/queries';
import { getFinanceMonthlyTrend, getFinanceOverview } from '@/features/finance/server/queries';
import { getCareerOverview } from '@/features/career/server/queries';
import { getRecentJournalSummary } from '@/features/journal/server/queries';
import { getLatestAiInsight } from '@/features/ai/server/queries';
import {
  computeWeeklyInsights,
  normalizeDashboardLayout,
} from '@/features/dashboard/domain/widgets';

export async function getDashboardData(ctx: WorkspaceContext) {
  const tz = ctx.profile.timezone || 'Asia/Kolkata';
  const today = todayLocal(tz);
  const next7End = addDaysYmd(today, 7);

  const [
    todayPlanner,
    plannerCounts,
    upcomingEvents,
    growth,
    notes,
    finance,
    monthlyTrend,
    career,
    recentJournal,
    latestAiInsight,
  ] = await Promise.all([
    getTodayPlannerData(today, tz),
    getPlannerSummaryCounts(today),
    listEventsInRange(today, next7End, tz),
    getGrowthAnalytics(today, ctx.profile.week_start),
    getNotesRecentSummary(today),
    getFinanceOverview(today),
    getFinanceMonthlyTrend(6).catch(() => []),
    getCareerOverview(today),
    getRecentJournalSummary(),
    getLatestAiInsight(),
  ]);

  const activeGoals = growth.goals.filter((g) => g.goal.status === 'active');
  const goalsNearCompletionCount = activeGoals.filter((g) => g.progress.percent >= 75).length;

  const weeklyInsights = computeWeeklyInsights({
    tasksCompletedLast7Days: plannerCounts.completedLast7Days,
    overdueTasksCount: plannerCounts.overdueCount,
    todayTasksRemaining: todayPlanner.today.length,
    activeHabitsCount: growth.habits.length,
    habitCheckinsLast7Days: growth.checkinsLast7Days,
    averageHabitConsistencyPct: growth.averageConsistencyPct,
    activeGoalsCount: activeGoals.length,
    goalsNearCompletionCount,
    notesUpdatedLast7Days: notes.updatedLast7Days,
  });

  const layout = normalizeDashboardLayout(ctx.settings.dashboard_layout);

  return {
    today,
    timezone: tz,
    layout,
    todayTasks: todayPlanner.today,
    overdueTasks: todayPlanner.overdue,
    plannerCounts,
    upcomingEvents: upcomingEvents.slice(0, 8),
    habitsToday: growth.habits,
    averageHabitConsistencyPct: growth.averageConsistencyPct,
    longestActiveStreak: growth.longestActiveStreak,
    activeGoals: activeGoals.slice(0, 6),
    completedGoalsCount: growth.completedGoalsCount,
    recentNotes: notes.recent,
    notesUpdatedLast7Days: notes.updatedLast7Days,
    weeklyInsights,
    finance: {
      ...finance,
      monthlyTrend,
    },
    career,
    recentJournal,
    latestAiInsight,
  };
}
