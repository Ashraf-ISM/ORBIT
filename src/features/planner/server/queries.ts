import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { Database, TaskPriority } from '@/types/database';
import { addDaysYmd } from '@/features/growth/domain/habits';
import {
  expandCalendarEvents,
  type CalendarEventLike,
  type ExpandedCalendarOccurrence,
  type RecurrenceRule,
} from '@/features/planner/domain/recurrence';

export type TaskRow = Database['public']['Tables']['tasks']['Row'];
export type SubtaskRow = Database['public']['Tables']['subtasks']['Row'];
export type CalendarEventRow = Database['public']['Tables']['calendar_events']['Row'];
export type ReminderRow = Database['public']['Tables']['reminders']['Row'];
export type FocusSessionRow = Database['public']['Tables']['focus_sessions']['Row'];
export type PlanningReviewRow = Database['public']['Tables']['planning_reviews']['Row'];

export interface TaskWithMeta extends TaskRow {
  subtasksTotal: number;
  subtasksDone: number;
}

const PRIORITY_RANK: Record<TaskPriority, number> = {
  urgent: 4,
  high: 3,
  medium: 2,
  low: 1,
  none: 0,
};

async function attachSubtaskCounts(tasks: TaskRow[]): Promise<TaskWithMeta[]> {
  if (tasks.length === 0) return [];
  const supabase = await createSupabaseServerClient();
  const ids = tasks.map((t) => t.id);
  const { data: subtasks } = await supabase
    .from('subtasks')
    .select('task_id, is_done')
    .in('task_id', ids);

  const counts = new Map<string, { total: number; done: number }>();
  for (const st of subtasks ?? []) {
    const cur = counts.get(st.task_id) ?? { total: 0, done: 0 };
    cur.total += 1;
    if (st.is_done) cur.done += 1;
    counts.set(st.task_id, cur);
  }

  return tasks.map((t) => {
    const c = counts.get(t.id) ?? { total: 0, done: 0 };
    return { ...t, subtasksTotal: c.total, subtasksDone: c.done };
  });
}

function sortByDueThenPriority(tasks: TaskWithMeta[]): TaskWithMeta[] {
  return [...tasks].sort((a, b) => {
    const aDue = a.due_date ?? '9999-12-31';
    const bDue = b.due_date ?? '9999-12-31';
    if (aDue !== bDue) return aDue.localeCompare(bDue);
    const pDiff = (PRIORITY_RANK[b.priority] ?? 0) - (PRIORITY_RANK[a.priority] ?? 0);
    if (pDiff !== 0) return pDiff;
    return a.sort_key.localeCompare(b.sort_key);
  });
}

export async function getTodayPlannerData(todayLocal: string, timezone: string) {
  const supabase = await createSupabaseServerClient();
  const { data: openTasks } = await supabase
    .from('tasks')
    .select('*')
    .not('status', 'in', '(done,cancelled)')
    .order('sort_key', { ascending: true });

  const enriched = await attachSubtaskCounts(openTasks ?? []);

  const overdue = sortByDueThenPriority(
    enriched.filter((t) => t.due_date !== null && t.due_date < todayLocal),
  );
  const overdueIds = new Set(overdue.map((t) => t.id));
  const today = sortByDueThenPriority(
    enriched.filter(
      (t) =>
        !overdueIds.has(t.id) &&
        (t.scheduled_date === todayLocal || t.due_date === todayLocal),
    ),
  );

  const events = await listEventsInRange(todayLocal, todayLocal, timezone);
  return { today, overdue, events };
}

export async function getUpcomingPlannerData(todayLocal: string, timezone: string, days = 14) {
  const start = addDaysYmd(todayLocal, 1);
  const end = addDaysYmd(todayLocal, days);
  const supabase = await createSupabaseServerClient();

  const { data: openTasks } = await supabase
    .from('tasks')
    .select('*')
    .not('status', 'in', '(done,cancelled)');

  const enriched = await attachSubtaskCounts(openTasks ?? []);
  const upcomingTasks = enriched.filter((t) => {
    const anchor = t.scheduled_date ?? t.due_date;
    return anchor !== null && anchor >= start && anchor <= end;
  });

  const events = await listEventsInRange(start, end, timezone);

  const groupedDays: Array<{
    date: string;
    tasks: TaskWithMeta[];
    events: ExpandedCalendarOccurrence[];
  }> = [];

  for (let i = 1; i <= days; i++) {
    const date = addDaysYmd(todayLocal, i);
    const dayTasks = sortByDueThenPriority(
      upcomingTasks.filter((t) => (t.scheduled_date ?? t.due_date) === date),
    );
    const dayEvents = events.filter((e) => e.startDate <= date && e.endDate >= date);
    groupedDays.push({ date, tasks: dayTasks, events: dayEvents });
  }

  return { start, end, days: groupedDays };
}

export async function listTasksForView(
  view: 'all' | 'completed' | 'overdue',
  todayLocal: string,
  filters?: { priority?: string; q?: string; tag?: string },
): Promise<TaskWithMeta[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase.from('tasks').select('*');

  if (view === 'completed') {
    query = query.eq('status', 'done').order('completed_at', { ascending: false }).limit(100);
  } else if (view === 'overdue') {
    query = query.not('status', 'in', '(done,cancelled)').lt('due_date', todayLocal);
  } else {
    query = query.not('status', 'in', '(done,cancelled)');
  }

  if (filters?.priority && ['none', 'low', 'medium', 'high', 'urgent'].includes(filters.priority)) {
    query = query.eq('priority', filters.priority as TaskPriority);
  }

  if (filters?.tag) {
    query = query.contains('tags', [filters.tag.toLowerCase()]);
  }

  const { data } = await query;
  let enriched = await attachSubtaskCounts(data ?? []);

  if (filters?.q && filters.q.trim()) {
    const needle = filters.q.trim().toLowerCase();
    enriched = enriched.filter(
      (t) =>
        t.title.toLowerCase().includes(needle) ||
        t.description.toLowerCase().includes(needle) ||
        t.tags.some((tg) => tg.includes(needle)),
    );
  }

  return view === 'completed' ? enriched : sortByDueThenPriority(enriched);
}

export async function listKanbanTasks(todayLocal: string) {
  const supabase = await createSupabaseServerClient();
  const cutoffIso = new Date(`${addDaysYmd(todayLocal, -14)}T00:00:00.000Z`).toISOString();

  const { data } = await supabase
    .from('tasks')
    .select('*')
    .neq('status', 'cancelled')
    .order('sort_key', { ascending: true })
    .order('created_at', { ascending: true });

  const filtered = (data ?? []).filter(
    (t) => t.status !== 'done' || (t.completed_at !== null && t.completed_at >= cutoffIso),
  );
  const enriched = await attachSubtaskCounts(filtered);

  return {
    todo: enriched.filter((t) => t.status === 'todo'),
    in_progress: enriched.filter((t) => t.status === 'in_progress'),
    blocked: enriched.filter((t) => t.status === 'blocked'),
    done: enriched.filter((t) => t.status === 'done'),
  };
}

export async function getTaskDetail(id: string) {
  const supabase = await createSupabaseServerClient();
  const { data: task } = await supabase.from('tasks').select('*').eq('id', id).maybeSingle();
  if (!task) return null;

  const [{ data: subtasks }, { data: reminders }, { data: goals }] = await Promise.all([
    supabase
      .from('subtasks')
      .select('*')
      .eq('task_id', task.id)
      .order('sort_key', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('reminders')
      .select('*')
      .eq('task_id', task.id)
      .order('remind_at', { ascending: true }),
    supabase
      .from('goals')
      .select('id, title')
      .eq('status', 'active')
      .order('title', { ascending: true }),
  ]);

  return {
    task,
    subtasks: subtasks ?? [],
    reminders: reminders ?? [],
    activeGoals: goals ?? [],
  };
}

export async function listEventsInRange(
  rangeStartYmd: string,
  rangeEndYmd: string,
  displayTimezone: string,
): Promise<ExpandedCalendarOccurrence[]> {
  const supabase = await createSupabaseServerClient();
  const [{ data: events }, { data: exceptions }, { data: interviews }] = await Promise.all([
    supabase.from('calendar_events').select('*'),
    supabase.from('calendar_event_exceptions').select('*'),
    supabase
      .from('interview_records')
      .select('id, company, role_title, stage, next_step_at')
      .not('next_step_at', 'is', null),
  ]);

  const typedEvents: CalendarEventLike[] = (events ?? []).map((e) => ({
    ...e,
    recurrence: (e.recurrence as RecurrenceRule | null) ?? null,
  }));

  const expanded = expandCalendarEvents(
    typedEvents,
    exceptions ?? [],
    rangeStartYmd,
    rangeEndYmd,
    displayTimezone,
  );

  // Union interview next steps onto the calendar without polymorphic FK (schema §5.3, CAR-04).
  for (const iv of interviews ?? []) {
    if (!iv.next_step_at) continue;
    const startDt = new Date(iv.next_step_at);
    if (Number.isNaN(startDt.getTime())) continue;
    const localYmd = new Intl.DateTimeFormat('en-CA', {
      timeZone: displayTimezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(startDt);
    if (localYmd < rangeStartYmd || localYmd > rangeEndYmd) continue;
    const endDt = new Date(startDt.getTime() + 60 * 60 * 1000);
    expanded.push({
      occurrenceKey: `interview:${iv.id}:${iv.next_step_at}`,
      eventId: iv.id,
      originalStart: startDt.toISOString(),
      title: `Interview: ${iv.company} — ${iv.role_title}`,
      description: `Stage: ${iv.stage}`,
      location: '',
      allDay: false,
      startDate: localYmd,
      endDate: localYmd,
      startAt: startDt.toISOString(),
      endAt: endDt.toISOString(),
      color: 'chart-3',
      isRecurring: false,
      isException: false,
    });
  }

  expanded.sort((a, b) => {
    if (a.startDate !== b.startDate) return a.startDate < b.startDate ? -1 : 1;
    return (a.startAt ?? '').localeCompare(b.startAt ?? '');
  });

  return expanded;
}

export async function listTasksInDateRange(rangeStartYmd: string, rangeEndYmd: string): Promise<TaskRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('tasks')
    .select('*')
    .neq('status', 'cancelled')
    .or(
      `and(due_date.gte.${rangeStartYmd},due_date.lte.${rangeEndYmd}),and(scheduled_date.gte.${rangeStartYmd},scheduled_date.lte.${rangeEndYmd})`,
    );

  return data ?? [];
}

export async function getFocusWorkspaceData() {
  const supabase = await createSupabaseServerClient();
  const [{ data: sessions }, { data: openTasks }] = await Promise.all([
    supabase
      .from('focus_sessions')
      .select('*')
      .order('started_at', { ascending: false })
      .limit(20),
    supabase
      .from('tasks')
      .select('id, title, status, priority, due_date')
      .not('status', 'in', '(done,cancelled)')
      .order('due_date', { ascending: true, nullsFirst: false })
      .limit(50),
  ]);

  return {
    sessions: sessions ?? [],
    openTasks: openTasks ?? [],
  };
}

export async function getPlanningReviewData(period: 'day' | 'week', periodStart: string, todayLocal: string) {
  const supabase = await createSupabaseServerClient();
  const { data: review } = await supabase
    .from('planning_reviews')
    .select('*')
    .eq('period', period)
    .eq('period_start', periodStart)
    .maybeSingle();

  const weekAgoIso = new Date(`${addDaysYmd(todayLocal, -7)}T00:00:00.000Z`).toISOString();

  const [selectedRes, openTasksRes, completedWeekRes] = await Promise.all([
    review
      ? supabase.from('planning_review_tasks').select('task_id').eq('review_id', review.id)
      : Promise.resolve({ data: [] }),
    supabase
      .from('tasks')
      .select('id, title, status, priority, due_date, scheduled_date')
      .not('status', 'in', '(done,cancelled)')
      .order('due_date', { ascending: true, nullsFirst: false })
      .limit(40),
    supabase
      .from('tasks')
      .select('id, title, completed_at')
      .eq('status', 'done')
      .gte('completed_at', weekAgoIso)
      .order('completed_at', { ascending: false })
      .limit(25),
  ]);

  const openTasks = openTasksRes.data ?? [];
  return {
    review,
    selectedTaskIds: (selectedRes.data ?? []).map((r) => r.task_id),
    openTasks,
    overdueTasks: openTasks.filter((t) => t.due_date !== null && t.due_date < todayLocal),
    completedRecently: completedWeekRes.data ?? [],
  };
}

export async function getPlannerSummaryCounts(todayLocal: string) {
  const supabase = await createSupabaseServerClient();
  const sevenDaysAgoIso = new Date(`${addDaysYmd(todayLocal, -7)}T00:00:00.000Z`).toISOString();

  const [{ data: openTasks }, { count: completedLast7Days }] = await Promise.all([
    supabase
      .from('tasks')
      .select('id, due_date, scheduled_date')
      .not('status', 'in', '(done,cancelled)'),
    supabase
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'done')
      .gte('completed_at', sevenDaysAgoIso),
  ]);

  const rows = openTasks ?? [];
  const overdueCount = rows.filter((t) => t.due_date !== null && t.due_date < todayLocal).length;
  const todayCount = rows.filter(
    (t) =>
      (t.due_date === todayLocal || t.scheduled_date === todayLocal) &&
      !(t.due_date !== null && t.due_date < todayLocal),
  ).length;

  return {
    openTotal: rows.length,
    overdueCount,
    todayCount,
    completedLast7Days: completedLast7Days ?? 0,
  };
}
