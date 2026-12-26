import type { Metadata } from 'next';
import Link from 'next/link';
import { CheckSquare, FileText, Flame, Target } from 'lucide-react';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getDashboardData } from '@/features/dashboard/server/queries';
import { PageHeader } from '@/components/shared/page-header';
import { StatCard } from '@/components/shared/stat-card';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Analytics',
};

export default async function AnalyticsPage() {
  const ctx = await requireWorkspaceContext();
  const data = await getDashboardData(ctx);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personal Analytics"
        description="Unified progress metrics reconciled directly with your Planner, Growth, and Vault records."
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Tasks Completed (7d)"
          value={String(data.plannerCounts.completedLast7Days)}
          helper={`${data.plannerCounts.openTotal} currently open (${data.plannerCounts.overdueCount} overdue)`}
          icon={<CheckSquare className="h-4 w-4" />}
        />
        <StatCard
          label="Habit Consistency (30d)"
          value={
            data.averageHabitConsistencyPct !== null ? `${data.averageHabitConsistencyPct}%` : '—'
          }
          helper={`Longest active streak: ${data.longestActiveStreak}`}
          icon={<Flame className="h-4 w-4" />}
        />
        <StatCard
          label="Goals"
          value={`${data.completedGoalsCount} done`}
          helper={`${data.activeGoals.length} active`}
          icon={<Target className="h-4 w-4" />}
        />
        <StatCard
          label="Notes Activity (7d)"
          value={String(data.notesUpdatedLast7Days)}
          helper="Notes created or edited"
          icon={<FileText className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Growth &amp; Productivity Insights</CardTitle>
              <Link href="/growth/analytics" className="text-[0.8125rem] font-medium text-primary hover:underline">
                Growth analytics →
              </Link>
            </div>
            <CardDescription>Computed from real recorded tasks, habits, goals, and notes.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.weeklyInsights.length === 0 ? (
              <p className="text-[0.875rem] text-text-secondary">
                Record tasks, habits, or goals to populate cross-module trends.
              </p>
            ) : (
              data.weeklyInsights.map((insight) => (
                <div
                  key={insight.id}
                  className="rounded-[10px] border border-border bg-surface-sunken/50 p-3"
                >
                  <p className="text-[0.875rem] font-semibold text-text-primary">
                    {insight.headline}
                  </p>
                  <p className="mt-0.5 text-[0.8125rem] text-text-secondary">{insight.detail}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Financial &amp; Career Trends</CardTitle>
              <Badge variant="default">Phases 3–4</Badge>
            </div>
            <CardDescription>
              Multi-currency cash flow, category breakdowns, savings rate, and career skill logs join
              this dashboard as their modules launch.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Link href="/finance" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              Finance (Phase 3)
            </Link>
            <Link href="/career" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              Career (Phase 4)
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
