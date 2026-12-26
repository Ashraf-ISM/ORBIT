import type {
  GoalStatus,
  HabitLogStatus,
  HabitSchedule,
  ProgressMode,
} from '@/types/database';

export interface HabitLike {
  schedule: HabitSchedule;
  target_per_week: number | null;
  days_of_week: number[] | null;
  target_count: number;
  start_date: string;
}

export interface HabitLogLike {
  log_date: string;
  status: HabitLogStatus;
  count: number;
}

export interface HeatmapCell {
  date: string;
  scheduled: boolean;
  state: 'done' | 'skipped' | 'missed' | 'today_pending' | 'unscheduled';
  count: number;
}

export interface WeekdayMiss {
  weekday: number; // ISO 1=Mon .. 7=Sun
  label: string;
  missed: number;
}

export interface HabitStats {
  currentStreak: number;
  bestStreak: number;
  consistencyPct: number | null;
  completedInWindow: number;
  scheduledInWindow: number;
  skippedInWindow: number;
  missedByWeekday: WeekdayMiss[];
  heatmap: HeatmapCell[];
  supportiveMessage: string;
}

const WEEKDAY_LABELS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function parseYmdUtc(ymd: string): Date {
  const parts = ymd.split('-').map(Number);
  return new Date(Date.UTC(parts[0] ?? 2026, (parts[1] ?? 1) - 1, parts[2] ?? 1));
}

function formatYmdUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysYmd(ymd: string, delta: number): string {
  const d = parseYmdUtc(ymd);
  d.setUTCDate(d.getUTCDate() + delta);
  return formatYmdUtc(d);
}

export function isoWeekdayYmd(ymd: string): number {
  const day = parseYmdUtc(ymd).getUTCDay();
  return day === 0 ? 7 : day;
}

export function startOfWeekYmd(ymd: string, weekStart = 1): string {
  const wd = isoWeekdayYmd(ymd);
  const offset = (wd - weekStart + 7) % 7;
  return addDaysYmd(ymd, -offset);
}

export function isHabitDoneLog(habit: Pick<HabitLike, 'target_count'>, log: HabitLogLike | undefined): boolean {
  if (!log) return false;
  return log.status === 'done' && log.count >= habit.target_count;
}

export function isHabitScheduledOn(habit: HabitLike, dateYmd: string): boolean {
  if (dateYmd < habit.start_date) return false;
  if (habit.schedule === 'daily') return true;
  if (habit.schedule === 'specific_days') {
    const wd = isoWeekdayYmd(dateYmd);
    return (habit.days_of_week ?? []).includes(wd);
  }
  // weekly_target can be checked in on any day >= start_date
  return true;
}

function computeWeeklyTargetStreaks(
  habit: HabitLike,
  logMap: Map<string, HabitLogLike>,
  todayLocal: string,
  weekStart: number,
): { currentStreak: number; bestStreak: number } {
  const target = habit.target_per_week ?? 1;
  if (todayLocal < habit.start_date) {
    return { currentStreak: 0, bestStreak: 0 };
  }

  const firstWeek = startOfWeekYmd(habit.start_date, weekStart);
  const currentWeek = startOfWeekYmd(todayLocal, weekStart);

  const weeks: Array<{ start: string; met: boolean; isCurrent: boolean }> = [];
  let cursor = firstWeek;
  let guard = 0;
  while (cursor <= currentWeek && guard < 600) {
    let doneCount = 0;
    for (let i = 0; i < 7; i++) {
      const day = addDaysYmd(cursor, i);
      if (day < habit.start_date || day > todayLocal) continue;
      if (isHabitDoneLog(habit, logMap.get(day))) {
        doneCount += 1;
      }
    }
    weeks.push({ start: cursor, met: doneCount >= target, isCurrent: cursor === currentWeek });
    cursor = addDaysYmd(cursor, 7);
    guard += 1;
  }

  let bestStreak = 0;
  let run = 0;
  for (const w of weeks) {
    if (w.met) {
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else if (!w.isCurrent) {
      run = 0;
    }
  }

  // Current streak: consecutive completed weeks ending with last full week; current week counts if already met.
  let currentStreak = 0;
  for (let i = weeks.length - 1; i >= 0; i--) {
    const w = weeks[i];
    if (!w) continue;
    if (w.isCurrent) {
      if (w.met) currentStreak += 1;
      continue;
    }
    if (w.met) {
      currentStreak += 1;
    } else {
      break;
    }
  }

  return { currentStreak, bestStreak };
}

function pickSupportiveMessage(
  currentStreak: number,
  bestStreak: number,
  consistencyPct: number | null,
  doneToday: boolean,
): string {
  if (doneToday && currentStreak >= 7) {
    return `Strong rhythm — ${currentStreak} in a row. Keep it steady at your own pace.`;
  }
  if (doneToday && currentStreak >= 1) {
    return 'Nice check-in today. Small consistent steps compound over time.';
  }
  if (currentStreak === 0 && bestStreak > 0) {
    return 'Welcome back — pick up where you left off. One check-in restarts your momentum.';
  }
  if (consistencyPct !== null && consistencyPct >= 75) {
    return `${consistencyPct}% consistency recently — you are building a dependable routine.`;
  }
  return 'Ready whenever you are — log a check-in or skip intentionally to rest.';
}

/**
 * Pure growth semantics engine implementing docs/database/07-database-schema.md §6.
 */
export function computeHabitStats(
  habit: HabitLike,
  logs: readonly HabitLogLike[],
  todayLocal: string,
  weekStart = 1,
  windowDays = 30,
): HabitStats {
  const logMap = new Map<string, HabitLogLike>();
  for (const log of logs) {
    logMap.set(log.log_date, log);
  }

  let currentStreak = 0;
  let bestStreak = 0;

  if (habit.schedule === 'weekly_target') {
    const weekly = computeWeeklyTargetStreaks(habit, logMap, todayLocal, weekStart);
    currentStreak = weekly.currentStreak;
    bestStreak = weekly.bestStreak;
  } else if (todayLocal >= habit.start_date) {
    // Walk from habit.start_date (bounded at 730 days for pathological legacy dates) through todayLocal.
    const earliest = addDaysYmd(todayLocal, -730);
    const startCursor = habit.start_date > earliest ? habit.start_date : earliest;

    const scheduledStates: Array<{ date: string; state: 'done' | 'skipped' | 'missed' | 'today_pending' }> = [];
    let d = startCursor;
    while (d <= todayLocal) {
      if (isHabitScheduledOn(habit, d)) {
        const log = logMap.get(d);
        if (isHabitDoneLog(habit, log)) {
          scheduledStates.push({ date: d, state: 'done' });
        } else if (log?.status === 'skipped') {
          scheduledStates.push({ date: d, state: 'skipped' });
        } else if (d === todayLocal) {
          scheduledStates.push({ date: d, state: 'today_pending' });
        } else {
          scheduledStates.push({ date: d, state: 'missed' });
        }
      }
      d = addDaysYmd(d, 1);
    }

    // Best streak (skips transparent, neither break nor extend)
    let run = 0;
    for (const s of scheduledStates) {
      if (s.state === 'done') {
        run += 1;
        if (run > bestStreak) bestStreak = run;
      } else if (s.state === 'missed') {
        run = 0;
      }
    }

    // Current streak (today_pending and skipped are transparent)
    for (let i = scheduledStates.length - 1; i >= 0; i--) {
      const s = scheduledStates[i];
      if (!s) continue;
      if (s.state === 'done') {
        currentStreak += 1;
      } else if (s.state === 'skipped' || s.state === 'today_pending') {
        continue;
      } else {
        break;
      }
    }
  }

  // Consistency in rolling window [todayLocal - windowDays + 1 .. todayLocal]
  const windowStart = addDaysYmd(todayLocal, -(windowDays - 1));
  let completedInWindow = 0;
  let scheduledInWindow = 0;
  let skippedInWindow = 0;
  const missedCounts = [0, 0, 0, 0, 0, 0, 0, 0];

  if (habit.schedule === 'weekly_target') {
    const targetPerWeek = habit.target_per_week ?? 1;
    const effectiveStart = habit.start_date > windowStart ? habit.start_date : windowStart;
    if (effectiveStart <= todayLocal) {
      let daysElapsed = 0;
      let d = effectiveStart;
      while (d <= todayLocal) {
        daysElapsed += 1;
        const log = logMap.get(d);
        if (isHabitDoneLog(habit, log)) {
          completedInWindow += 1;
        } else if (log?.status === 'skipped') {
          skippedInWindow += 1;
        }
        d = addDaysYmd(d, 1);
      }
      scheduledInWindow = Math.max(1, Math.round((daysElapsed / 7) * targetPerWeek));
    }
  } else {
    let d = windowStart;
    while (d <= todayLocal) {
      if (isHabitScheduledOn(habit, d)) {
        const log = logMap.get(d);
        if (isHabitDoneLog(habit, log)) {
          scheduledInWindow += 1;
          completedInWindow += 1;
        } else if (log?.status === 'skipped') {
          scheduledInWindow += 1;
          skippedInWindow += 1;
        } else if (d < todayLocal) {
          scheduledInWindow += 1;
          const wd = isoWeekdayYmd(d);
          missedCounts[wd] = (missedCounts[wd] ?? 0) + 1;
        }
      }
      d = addDaysYmd(d, 1);
    }
  }

  const denominator = scheduledInWindow - skippedInWindow;
  const consistencyPct =
    denominator > 0 ? Math.min(100, Math.round((completedInWindow / denominator) * 100)) : null;

  // 12-week (84-day) heatmap
  const heatmapStart = addDaysYmd(todayLocal, -83);
  const heatmap: HeatmapCell[] = [];
  let hd = heatmapStart;
  while (hd <= todayLocal) {
    const scheduled = isHabitScheduledOn(habit, hd);
    const log = logMap.get(hd);
    let state: HeatmapCell['state'] = 'unscheduled';
    if (scheduled) {
      if (isHabitDoneLog(habit, log)) state = 'done';
      else if (log?.status === 'skipped') state = 'skipped';
      else if (hd === todayLocal) state = 'today_pending';
      else state = 'missed';
    }
    heatmap.push({ date: hd, scheduled, state, count: log?.count ?? 0 });
    hd = addDaysYmd(hd, 1);
  }

  const missedByWeekday: WeekdayMiss[] = [1, 2, 3, 4, 5, 6, 7].map((wd) => ({
    weekday: wd,
    label: WEEKDAY_LABELS[wd] ?? '',
    missed: missedCounts[wd] ?? 0,
  }));

  const doneToday = isHabitDoneLog(habit, logMap.get(todayLocal));

  return {
    currentStreak,
    bestStreak,
    consistencyPct,
    completedInWindow,
    scheduledInWindow,
    skippedInWindow,
    missedByWeekday,
    heatmap,
    supportiveMessage: pickSupportiveMessage(currentStreak, bestStreak, consistencyPct, doneToday),
  };
}

export interface GoalProgressInput {
  status: GoalStatus;
  progress_mode: ProgressMode;
  target_value: string | null;
  current_value: string;
  manual_progress: number;
}

export interface GoalProgressResult {
  percent: number;
  label: string;
  completedCount: number;
  totalCount: number;
}

export function computeGoalProgress(
  goal: GoalProgressInput,
  milestones: ReadonlyArray<{ completed_at: string | null }>,
  linkedTasks: ReadonlyArray<{ status: string }> = [],
): GoalProgressResult {
  if (goal.progress_mode === 'manual') {
    const pct = Math.max(0, Math.min(100, Math.round(goal.manual_progress)));
    return { percent: pct, label: `${pct}% manual`, completedCount: pct, totalCount: 100 };
  }

  if (goal.progress_mode === 'numeric') {
    const target = Number(goal.target_value ?? 0);
    const current = Number(goal.current_value ?? 0);
    if (!Number.isFinite(target) || target <= 0 || !Number.isFinite(current)) {
      return { percent: 0, label: '0%', completedCount: 0, totalCount: 0 };
    }
    const pct = Math.max(0, Math.min(100, Math.round((current / target) * 100)));
    return {
      percent: pct,
      label: `${current} / ${target}`,
      completedCount: Math.max(0, current),
      totalCount: target,
    };
  }

  if (goal.progress_mode === 'tasks') {
    const nonCancelled = linkedTasks.filter((t) => t.status !== 'cancelled');
    const done = nonCancelled.filter((t) => t.status === 'done').length;
    const total = nonCancelled.length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { percent: pct, label: `${done}/${total} tasks`, completedCount: done, totalCount: total };
  }

  // milestones (default)
  const total = milestones.length;
  const done = milestones.filter((m) => m.completed_at !== null).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : goal.status === 'completed' ? 100 : 0;
  return {
    percent: pct,
    label: total > 0 ? `${done}/${total} milestones` : 'No milestones yet',
    completedCount: done,
    totalCount: total,
  };
}
