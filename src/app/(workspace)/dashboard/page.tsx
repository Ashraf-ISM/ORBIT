import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { formatLocalDateDisplay, greetingForLocalTime, type LocalDate } from '@/lib/dates';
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
    <DashboardWorkspaceClient
      greeting={greeting}
      displayName={ctx.profile.display_name}
      formattedDate={formattedDate}
      locale={ctx.profile.locale}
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
        monthlyTrend: data.finance.monthlyTrend,
        savingsGoals: data.finance.savingsGoals,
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
  );
}
