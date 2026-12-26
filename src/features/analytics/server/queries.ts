import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { WorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { addDaysYmd } from '@/features/growth/domain/habits';
import {
  computePersonalRetentionMetrics,
  type PersonalRetentionDigest,
} from '@/features/analytics/domain/retention';

function diffDays(todayYmd: string, pastYmd: string | null): number | null {
  if (!pastYmd) return null;
  const a = Date.parse(`${todayYmd}T00:00:00Z`);
  const b = Date.parse(`${pastYmd}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.max(0, Math.round((a - b) / 86_400_000));
}

export async function getPersonalRetentionDigest(
  ctx: WorkspaceContext,
): Promise<PersonalRetentionDigest> {
  const supabase = await createSupabaseServerClient();
  const tz = ctx.profile.timezone || 'Asia/Kolkata';
  const todayYmd = todayLocal(tz);
  const thirtyDaysAgo = addDaysYmd(todayYmd, -30);

  const [txRes, habitLogsRes, tasksRes, notesRes, reviewRes, todayTasksRes] = await Promise.all([
    supabase
      .from('transactions')
      .select('transaction_date')
      .gte('transaction_date', thirtyDaysAgo)
      .order('transaction_date', { ascending: false })
      .limit(120),
    supabase
      .from('habit_logs')
      .select('log_date')
      .gte('log_date', thirtyDaysAgo)
      .order('log_date', { ascending: false })
      .limit(120),
    supabase
      .from('tasks')
      .select('completed_at')
      .not('completed_at', 'is', null)
      .gte('completed_at', `${thirtyDaysAgo}T00:00:00Z`)
      .limit(120),
    supabase
      .from('notes')
      .select('updated_at')
      .gte('updated_at', `${thirtyDaysAgo}T00:00:00Z`)
      .limit(120),
    supabase
      .from('planning_reviews')
      .select('period_start')
      .order('period_start', { ascending: false })
      .limit(1),
    supabase
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .in('status', ['todo', 'in_progress'])
      .eq('due_date', todayYmd),
  ]);

  const activeDates: string[] = [];
  const activeModules = new Set<string>();

  for (const row of txRes.data ?? []) {
    activeDates.push(row.transaction_date);
    activeModules.add('finance');
  }
  for (const row of habitLogsRes.data ?? []) {
    activeDates.push(row.log_date);
    activeModules.add('growth');
  }
  for (const row of tasksRes.data ?? []) {
    if (row.completed_at) {
      activeDates.push(todayLocal(tz, new Date(row.completed_at)));
      activeModules.add('planner');
    }
  }
  for (const row of notesRes.data ?? []) {
    activeDates.push(todayLocal(tz, new Date(row.updated_at)));
    activeModules.add('vault');
  }

  const latestTxDate = txRes.data?.[0]?.transaction_date ?? null;
  const latestHabitDate = habitLogsRes.data?.[0]?.log_date ?? null;
  const latestReviewDate = reviewRes.data?.[0]?.period_start ?? null;

  return computePersonalRetentionMetrics({
    todayYmd,
    activeDatesLast30d: activeDates,
    daysSinceLastFinanceEntry: diffDays(todayYmd, latestTxDate),
    daysSinceLastHabitCheckin: diffDays(todayYmd, latestHabitDate),
    daysSinceLastPlanningReview: diffDays(todayYmd, latestReviewDate),
    openTasksDueToday: todayTasksRes.count ?? 0,
    activeModuleCount: activeModules.size,
  });
}
