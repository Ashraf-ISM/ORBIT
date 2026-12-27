import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Database } from '@/types/database';
import {
  addDaysYmd,
  computeGoalProgress,
  computeHabitStats,
  isHabitScheduledOn,
  type GoalProgressResult,
  type HabitStats,
} from '@/features/growth/domain/habits';

export type HabitRow = Database['public']['Tables']['habits']['Row'];
export type HabitLogRow = Database['public']['Tables']['habit_logs']['Row'];
export type GoalRow = Database['public']['Tables']['goals']['Row'];
export type GoalMilestoneRow = Database['public']['Tables']['goal_milestones']['Row'];

export interface HabitWeekCell {
  ymd: string;
  shortDay: string;
  status: 'done' | 'skipped' | 'none';
  isToday: boolean;
  isFuture: boolean;
}

export interface HabitWithStats {
  habit: HabitRow;
  todayLog: HabitLogRow | null;
  scheduledToday: boolean;
  stats: HabitStats;
  weekMatrix: HabitWeekCell[];
}

export interface GoalWithProgress {
  goal: GoalRow;
  milestones: GoalMilestoneRow[];
  progress: GoalProgressResult;
}

export async function listHabitsWithStats(
  todayLocal: string,
  weekStart = 1,
  includeArchived = false,
): Promise<HabitWithStats[]> {
  const supabase = await createSupabaseServerClient();

  let habitsQuery = supabase
    .from('habits')
    .select('*')
    .order('sort_key', { ascending: true })
    .order('created_at', { ascending: true });

  if (!includeArchived) {
    habitsQuery = habitsQuery.is('archived_at', null);
  }

  const sinceDate = addDaysYmd(todayLocal, -120);
  const [{ data: habits }, { data: logs }] = await Promise.all([
    habitsQuery,
    supabase.from('habit_logs').select('*').gte('log_date', sinceDate).order('log_date', { ascending: true }),
  ]);

  const logsByHabit = new Map<string, HabitLogRow[]>();
  for (const log of logs ?? []) {
    const arr = logsByHabit.get(log.habit_id) ?? [];
    arr.push(log);
    logsByHabit.set(log.habit_id, arr);
  }

  const [ty, tm, td] = todayLocal.split('-').map(Number);
  const anchorUtc = new Date(Date.UTC(ty ?? 2026, (tm ?? 1) - 1, td ?? 1));
  const isoDay = anchorUtc.getUTCDay() === 0 ? 7 : anchorUtc.getUTCDay();
  const mondayOffset = 1 - isoDay;
  const weekLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const weekDates = weekLabels.map((shortDay, idx) => {
    const dt = new Date(anchorUtc.getTime() + (mondayOffset + idx) * 86_400_000);
    return { ymd: dt.toISOString().slice(0, 10), shortDay };
  });

  return (habits ?? []).map((habit) => {
    const habitLogs = logsByHabit.get(habit.id) ?? [];
    const logByDate = new Map(habitLogs.map((l) => [l.log_date, l]));
    const todayLog = logByDate.get(todayLocal) ?? null;
    const stats = computeHabitStats(habit, habitLogs, todayLocal, weekStart, 30);
    const weekMatrix: HabitWeekCell[] = weekDates.map(({ ymd, shortDay }) => {
      const log = logByDate.get(ymd);
      let status: 'done' | 'skipped' | 'none' = 'none';
      if (log?.status === 'done' && log.count >= habit.target_count) {
        status = 'done';
      } else if (log?.status === 'skipped') {
        status = 'skipped';
      }
      return {
        ymd,
        shortDay,
        status,
        isToday: ymd === todayLocal,
        isFuture: ymd > todayLocal,
      };
    });
    return {
      habit,
      todayLog,
      scheduledToday: isHabitScheduledOn(habit, todayLocal),
      stats,
      weekMatrix,
    };
  });
}

export async function getHabitDetail(
  id: string,
  todayLocal: string,
  weekStart = 1,
): Promise<{ habit: HabitRow; logs: HabitLogRow[]; stats: HabitStats; linkedGoalTitle: string | null } | null> {
  const supabase = await createSupabaseServerClient();
  const { data: habit } = await supabase.from('habits').select('*').eq('id', id).maybeSingle();
  if (!habit) return null;

  const sinceDate = addDaysYmd(todayLocal, -365);
  const [{ data: logs }, goalRes] = await Promise.all([
    supabase
      .from('habit_logs')
      .select('*')
      .eq('habit_id', habit.id)
      .gte('log_date', sinceDate)
      .order('log_date', { ascending: false }),
    habit.goal_id
      ? supabase.from('goals').select('title').eq('id', habit.goal_id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const allLogs = logs ?? [];
  const stats = computeHabitStats(habit, allLogs, todayLocal, weekStart, 30);
  return {
    habit,
    logs: allLogs,
    stats,
    linkedGoalTitle: goalRes.data?.title ?? null,
  };
}

export async function listGoalsWithProgress(statusFilter?: string): Promise<GoalWithProgress[]> {
  const supabase = await createSupabaseServerClient();

  let goalQuery = supabase
    .from('goals')
    .select('*')
    .order('status', { ascending: true })
    .order('target_date', { ascending: true, nullsFirst: false })
    .order('created_at', { ascending: false });

  if (statusFilter && ['active', 'completed', 'paused', 'archived'].includes(statusFilter)) {
    goalQuery = goalQuery.eq('status', statusFilter as GoalRow['status']);
  }

  const [{ data: goals }, { data: milestones }, { data: tasks }] = await Promise.all([
    goalQuery,
    supabase.from('goal_milestones').select('*').order('sort_key', { ascending: true }),
    supabase.from('tasks').select('id, goal_id, status').not('goal_id', 'is', null),
  ]);

  const milestonesByGoal = new Map<string, GoalMilestoneRow[]>();
  for (const m of milestones ?? []) {
    const arr = milestonesByGoal.get(m.goal_id) ?? [];
    arr.push(m);
    milestonesByGoal.set(m.goal_id, arr);
  }

  const tasksByGoal = new Map<string, Array<{ status: string }>>();
  for (const t of tasks ?? []) {
    if (!t.goal_id) continue;
    const arr = tasksByGoal.get(t.goal_id) ?? [];
    arr.push({ status: t.status });
    tasksByGoal.set(t.goal_id, arr);
  }

  return (goals ?? []).map((goal) => {
    const goalMilestones = milestonesByGoal.get(goal.id) ?? [];
    const goalTasks = tasksByGoal.get(goal.id) ?? [];
    return {
      goal,
      milestones: goalMilestones,
      progress: computeGoalProgress(goal, goalMilestones, goalTasks),
    };
  });
}

export async function getGoalDetail(id: string): Promise<{
  goal: GoalRow;
  milestones: GoalMilestoneRow[];
  linkedTasks: Array<{ id: string; title: string; status: string; due_date: string | null }>;
  linkedHabits: Array<{ id: string; name: string; schedule: string }>;
  availableSkills: Array<{ id: string; name: string }>;
  progress: GoalProgressResult;
} | null> {
  const supabase = await createSupabaseServerClient();
  const { data: goal } = await supabase.from('goals').select('*').eq('id', id).maybeSingle();
  if (!goal) return null;

  const [{ data: milestones }, { data: tasks }, { data: habits }, { data: skills }] =
    await Promise.all([
      supabase
        .from('goal_milestones')
        .select('*')
        .eq('goal_id', goal.id)
        .order('sort_key', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('tasks')
        .select('id, title, status, due_date')
        .eq('goal_id', goal.id)
        .order('created_at', { ascending: false }),
      supabase
        .from('habits')
        .select('id, name, schedule')
        .eq('goal_id', goal.id)
        .is('archived_at', null),
      supabase.from('skills').select('id, name').order('name', { ascending: true }),
    ]);

  const ms = milestones ?? [];
  const lt = tasks ?? [];
  return {
    goal,
    milestones: ms,
    linkedTasks: lt,
    linkedHabits: habits ?? [],
    availableSkills: skills ?? [],
    progress: computeGoalProgress(goal, ms, lt),
  };
}

export async function getGrowthAnalytics(todayLocal: string, weekStart = 1) {
  const [habits, goals] = await Promise.all([
    listHabitsWithStats(todayLocal, weekStart, false),
    listGoalsWithProgress(),
  ]);

  const consistencies = habits
    .map((h) => h.stats.consistencyPct)
    .filter((v): v is number => v !== null);
  const avgConsistency =
    consistencies.length > 0
      ? Math.round(consistencies.reduce((acc, n) => acc + n, 0) / consistencies.length)
      : null;

  // Last 7 days daily check-in volume across all active habits
  const last7Days: Array<{ date: string; doneCount: number; skippedCount: number }> = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = addDaysYmd(todayLocal, -offset);
    let doneCount = 0;
    let skippedCount = 0;
    for (const h of habits) {
      const cell = h.stats.heatmap.find((c) => c.date === d);
      if (cell?.state === 'done') doneCount += 1;
      else if (cell?.state === 'skipped') skippedCount += 1;
    }
    last7Days.push({ date: d, doneCount, skippedCount });
  }

  return {
    habits,
    goals,
    averageConsistencyPct: avgConsistency,
    completedGoalsCount: goals.filter((g) => g.goal.status === 'completed').length,
    activeGoalsCount: goals.filter((g) => g.goal.status === 'active').length,
    longestActiveStreak: habits.reduce((max, h) => Math.max(max, h.stats.currentStreak), 0),
    last7Days,
    checkinsLast7Days: last7Days.reduce((sum, d) => sum + d.doneCount, 0),
  };
}
