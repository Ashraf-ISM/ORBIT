import type { Metadata } from 'next';
import Link from 'next/link';
import { Flame, Sprout, Target, TrendingUp } from 'lucide-react';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { getGrowthAnalytics } from '@/features/growth/server/queries';
import { StatCard } from '@/components/shared/stat-card';
import { EmptyState } from '@/components/shared/empty-state';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';

export const metadata: Metadata = {
  title: 'Growth Analytics',
};

export default async function GrowthAnalyticsPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const analytics = await getGrowthAnalytics(today, ctx.profile.week_start);

  if (analytics.habits.length === 0 && analytics.goals.length === 0) {
    return (
      <EmptyState
        icon={<TrendingUp className="h-5 w-5" />}
        title="No growth data yet"
        description="Start logging habits or tracking goal milestones to see real consistency and completion trends."
        action={
          <div className="flex gap-2">
            <Link href="/growth/habits" className={buttonVariants({ variant: 'primary', size: 'sm' })}>
              Create a habit
            </Link>
            <Link href="/growth/goals" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              Create a goal
            </Link>
          </div>
        }
      />
    );
  }

  const maxDaily = Math.max(1, ...analytics.last7Days.map((d) => d.doneCount));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="30-Day Consistency"
          value={analytics.averageConsistencyPct !== null ? `${analytics.averageConsistencyPct}%` : '—'}
          helper="Average across active habits"
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <StatCard
          label="Check-ins (Last 7d)"
          value={String(analytics.checkinsLast7Days)}
          helper={`${analytics.habits.length} active habit${analytics.habits.length === 1 ? '' : 's'}`}
          icon={<Sprout className="h-4 w-4" />}
        />
        <StatCard
          label="Longest Active Streak"
          value={String(analytics.longestActiveStreak)}
          helper="Current streak leader"
          icon={<Flame className="h-4 w-4" />}
        />
        <StatCard
          label="Goals Completed"
          value={`${analytics.completedGoalsCount} / ${analytics.goals.length}`}
          helper={`${analytics.activeGoalsCount} currently active`}
          icon={<Target className="h-4 w-4" />}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Last 7 Days Check-In Activity</CardTitle>
            <CardDescription>Daily completed habit check-ins across your workspace.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {analytics.last7Days.map((day) => (
              <div key={day.date} className="flex items-center gap-3">
                <span className="w-24 text-[0.8125rem] tabular-nums text-text-secondary">
                  {day.date}
                </span>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-surface-sunken">
                  <div
                    className="h-full rounded-full bg-success"
                    style={{ width: `${Math.round((day.doneCount / maxDaily) * 100)}%` }}
                  />
                </div>
                <span className="w-16 text-right text-[0.8125rem] tabular-nums text-text-primary">
                  {day.doneCount} done
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Habit Consistency Breakdown</CardTitle>
            <CardDescription>30-day completion rate excluding neutral rest days.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {analytics.habits.length === 0 ? (
              <p className="text-[0.875rem] text-text-secondary">No active habits yet.</p>
            ) : (
              analytics.habits.map(({ habit, stats }) => (
                <div key={habit.id} className="space-y-1">
                  <div className="flex items-center justify-between text-[0.8125rem]">
                    <Link
                      href={`/growth/habits/${habit.id}`}
                      className="font-medium text-text-primary hover:text-primary"
                    >
                      {habit.name}
                    </Link>
                    <div className="flex items-center gap-2">
                      {stats.currentStreak > 0 ? (
                        <Badge variant="success">{stats.currentStreak} streak</Badge>
                      ) : null}
                      <span className="font-semibold tabular-nums text-text-primary">
                        {stats.consistencyPct !== null ? `${stats.consistencyPct}%` : '—'}
                      </span>
                    </div>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-sunken">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${stats.consistencyPct ?? 0}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
