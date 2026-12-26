import type { Metadata } from 'next';
import { CheckSquare, FileText, Flame, Target } from 'lucide-react';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { formatLocalDateDisplay, greetingForLocalTime, type LocalDate } from '@/lib/dates';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { getDashboardData } from '@/features/dashboard/server/queries';
import { DashboardWorkspaceClient } from '@/features/dashboard/components/dashboard-workspace-client';

export const metadata: Metadata = {
  title: 'Dashboard',
};

export default async function DashboardPage() {
  const ctx = await requireWorkspaceContext();
  const data = await getDashboardData(ctx);
  const greeting = greetingForLocalTime(data.timezone);
  const formattedDate = formatLocalDateDisplay(data.today as LocalDate, ctx.profile.locale);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting}, ${ctx.profile.display_name}`}
        description={`${formattedDate} · ${data.timezone}`}
      />

      {/* Core Live Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Tasks Today"
          value={String(data.todayTasks.length)}
          helper={
            data.overdueTasks.length > 0
              ? `${data.overdueTasks.length} overdue · ${data.plannerCounts.completedLast7Days} done (7d)`
              : `${data.plannerCounts.completedLast7Days} completed in last 7d`
          }
          icon={<CheckSquare className="h-4 w-4" />}
        />
        <StatCard
          label="Habit Consistency"
          value={
            data.averageHabitConsistencyPct !== null ? `${data.averageHabitConsistencyPct}%` : '—'
          }
          helper={
            data.longestActiveStreak > 0
              ? `Top active streak: ${data.longestActiveStreak}`
              : `${data.habitsToday.length} active habit${data.habitsToday.length === 1 ? '' : 's'}`
          }
          icon={<Flame className="h-4 w-4" />}
        />
        <StatCard
          label="Active Goals"
          value={String(data.activeGoals.length)}
          helper={`${data.completedGoalsCount} completed`}
          icon={<Target className="h-4 w-4" />}
        />
        <StatCard
          label="Vault Notes (7d)"
          value={String(data.notesUpdatedLast7Days)}
          helper="Updated in the last 7 days"
          icon={<FileText className="h-4 w-4" />}
        />
      </div>

      <DashboardWorkspaceClient
        today={data.today}
        timezone={data.timezone}
        defaultCurrency={ctx.profile.default_currency}
        initialLayout={data.layout}
        todayTasks={data.todayTasks}
        overdueTasks={data.overdueTasks}
        upcomingEvents={data.upcomingEvents}
        habitsToday={data.habitsToday}
        activeGoals={data.activeGoals}
        recentNotes={data.recentNotes}
        weeklyInsights={data.weeklyInsights}
        finance={{
          activeAccountsCount: data.finance.activeAccounts.length,
          netWorthByCurrency: data.finance.netWorthByCurrency,
          monthlySummary: data.finance.monthlySummary,
          upcomingPayments: data.finance.upcomingPayments.slice(0, 4),
          savingsGoalsCount: data.finance.savingsGoals.length,
        }}
        career={{
          skillsCount: data.career.skillsCount,
          practiceMinutes30d: data.career.practiceMinutes30d,
          activeProjects: data.career.activeProjects.slice(0, 3).map((p) => ({
            id: p.project.id,
            name: p.project.name,
            percent: p.progress.percent,
          })),
          activeInterviewsCount: data.career.activeInterviewsCount,
          expiringCertsCount: data.career.expiringCerts.length,
        }}
        recentJournal={data.recentJournal}
        hideJournalPreviews={ctx.settings.hide_journal_previews}
        latestAiInsight={
          data.latestAiInsight
            ? {
                period: data.latestAiInsight.period,
                periodStart: data.latestAiInsight.period_start,
                excerpt: data.latestAiInsight.content_md.slice(0, 240),
              }
            : null
        }
      />
    </div>
  );
}
