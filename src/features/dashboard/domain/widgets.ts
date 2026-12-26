export type DashboardWidgetId =
  | 'today_tasks'
  | 'habits_today'
  | 'upcoming_events'
  | 'active_goals'
  | 'recent_notes'
  | 'weekly_insights'
  | 'finance_preview'
  | 'career_progress'
  | 'recent_journal';

export interface DashboardWidgetLayoutItem {
  widget: DashboardWidgetId;
  visible: boolean;
  order: number;
}

export interface DashboardWidgetMeta {
  id: DashboardWidgetId;
  title: string;
  description: string;
  defaultVisible: boolean;
}

export const DASHBOARD_WIDGET_CATALOG: readonly DashboardWidgetMeta[] = [
  {
    id: 'today_tasks',
    title: "Today's Tasks",
    description: 'Tasks due or scheduled for today, plus overdue items.',
    defaultVisible: true,
  },
  {
    id: 'habits_today',
    title: 'Habits Today',
    description: 'One-tap daily check-ins, skips, and supportive streak summaries.',
    defaultVisible: true,
  },
  {
    id: 'upcoming_events',
    title: 'Upcoming Events',
    description: 'Scheduled calendar events over the next 7 days.',
    defaultVisible: true,
  },
  {
    id: 'active_goals',
    title: 'Active Goals',
    description: 'Milestone, numeric, and task progress across active goals.',
    defaultVisible: true,
  },
  {
    id: 'recent_notes',
    title: 'Recently Updated Notes',
    description: 'Quick jump back into your latest Vault markdown notes.',
    defaultVisible: true,
  },
  {
    id: 'weekly_insights',
    title: 'Weekly Insights',
    description: 'Rule-based summary computed strictly from your recorded data.',
    defaultVisible: true,
  },
  {
    id: 'finance_preview',
    title: 'Financial Overview',
    description: 'Live multi-currency net worth, monthly cash flow, active accounts, and upcoming bills.',
    defaultVisible: true,
  },
  {
    id: 'career_progress',
    title: 'Career Development',
    description: 'Active projects, recent skill practice, upcoming interviews, and certification alerts.',
    defaultVisible: true,
  },
  {
    id: 'recent_journal',
    title: 'Recent Journal Entries',
    description: 'Date-only links to your latest private reflections (respects preview privacy settings).',
    defaultVisible: true,
  },
] as const;

const VALID_IDS = new Set<string>(DASHBOARD_WIDGET_CATALOG.map((w) => w.id));

export function defaultDashboardLayout(): DashboardWidgetLayoutItem[] {
  return DASHBOARD_WIDGET_CATALOG.map((w, idx) => ({
    widget: w.id,
    visible: w.defaultVisible,
    order: idx,
  }));
}

export function normalizeDashboardLayout(raw: unknown): DashboardWidgetLayoutItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return defaultDashboardLayout();
  }

  const byId = new Map<DashboardWidgetId, DashboardWidgetLayoutItem>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const widget = rec.widget;
    if (typeof widget !== 'string' || !VALID_IDS.has(widget)) continue;
    const id = widget as DashboardWidgetId;
    if (byId.has(id)) continue;
    byId.set(id, {
      widget: id,
      visible: typeof rec.visible === 'boolean' ? rec.visible : true,
      order: typeof rec.order === 'number' && Number.isFinite(rec.order) ? rec.order : byId.size,
    });
  }

  const ordered = [...byId.values()].sort((a, b) => a.order - b.order);
  for (const meta of DASHBOARD_WIDGET_CATALOG) {
    if (!byId.has(meta.id)) {
      ordered.push({
        widget: meta.id,
        visible: meta.defaultVisible,
        order: ordered.length,
      });
    }
  }

  return ordered.map((item, idx) => ({ ...item, order: idx }));
}

export function moveDashboardWidget(
  layout: readonly DashboardWidgetLayoutItem[],
  widgetId: DashboardWidgetId,
  direction: 'up' | 'down',
): DashboardWidgetLayoutItem[] {
  const next = [...layout].sort((a, b) => a.order - b.order);
  const idx = next.findIndex((item) => item.widget === widgetId);
  if (idx < 0) return next;
  const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (swapIdx < 0 || swapIdx >= next.length) return next;
  const current = next[idx]!;
  const target = next[swapIdx]!;
  next[idx] = target;
  next[swapIdx] = current;
  return next.map((item, i) => ({ ...item, order: i }));
}

export function toggleDashboardWidget(
  layout: readonly DashboardWidgetLayoutItem[],
  widgetId: DashboardWidgetId,
): DashboardWidgetLayoutItem[] {
  return layout.map((item) =>
    item.widget === widgetId ? { ...item, visible: !item.visible } : item,
  );
}

export interface WeeklyInsight {
  id: string;
  tone: 'positive' | 'neutral' | 'attention';
  headline: string;
  detail: string;
  href: string;
}

export interface WeeklyInsightsInput {
  tasksCompletedLast7Days: number;
  overdueTasksCount: number;
  todayTasksRemaining: number;
  activeHabitsCount: number;
  habitCheckinsLast7Days: number;
  averageHabitConsistencyPct: number | null;
  activeGoalsCount: number;
  goalsNearCompletionCount: number;
  notesUpdatedLast7Days: number;
}

/**
 * Pure rule-based weekly insights engine (DASH-07).
 * Every insight cites exact measured numbers; returns [] when insufficient data exists.
 */
export function computeWeeklyInsights(input: WeeklyInsightsInput): WeeklyInsight[] {
  const totalSignal =
    input.tasksCompletedLast7Days +
    input.overdueTasksCount +
    input.habitCheckinsLast7Days +
    input.activeGoalsCount +
    input.notesUpdatedLast7Days;

  if (totalSignal === 0) {
    return [];
  }

  const insights: WeeklyInsight[] = [];

  if (input.tasksCompletedLast7Days > 0) {
    insights.push({
      id: 'tasks-velocity',
      tone: 'positive',
      headline: `${input.tasksCompletedLast7Days} task${input.tasksCompletedLast7Days === 1 ? '' : 's'} completed in the last 7 days`,
      detail:
        input.todayTasksRemaining > 0
          ? `You have ${input.todayTasksRemaining} task${input.todayTasksRemaining === 1 ? '' : 's'} left on today's plan.`
          : "Today's planned tasks are all clear.",
      href: '/planner',
    });
  }

  if (input.overdueTasksCount > 0) {
    insights.push({
      id: 'tasks-overdue',
      tone: 'attention',
      headline: `${input.overdueTasksCount} overdue task${input.overdueTasksCount === 1 ? '' : 's'} to reschedule or close`,
      detail: 'Reschedule slipped items onto realistic dates or drop what no longer matters.',
      href: '/planner/tasks?view=overdue',
    });
  }

  if (input.activeHabitsCount > 0 && input.averageHabitConsistencyPct !== null) {
    insights.push({
      id: 'habits-consistency',
      tone: input.averageHabitConsistencyPct >= 70 ? 'positive' : 'neutral',
      headline: `${input.averageHabitConsistencyPct}% average habit consistency (30-day window)`,
      detail: `Logged ${input.habitCheckinsLast7Days} check-in${input.habitCheckinsLast7Days === 1 ? '' : 's'} across ${input.activeHabitsCount} active habit${input.activeHabitsCount === 1 ? '' : 's'} this week.`,
      href: '/growth/analytics',
    });
  }

  if (input.goalsNearCompletionCount > 0) {
    insights.push({
      id: 'goals-near-done',
      tone: 'positive',
      headline: `${input.goalsNearCompletionCount} active goal${input.goalsNearCompletionCount === 1 ? '' : 's'} at 75%+ progress`,
      detail: `Out of ${input.activeGoalsCount} active goals, you're close to finishing key milestones.`,
      href: '/growth/goals',
    });
  }

  if (input.notesUpdatedLast7Days > 0) {
    insights.push({
      id: 'vault-notes',
      tone: 'neutral',
      headline: `${input.notesUpdatedLast7Days} note${input.notesUpdatedLast7Days === 1 ? '' : 's'} updated this week`,
      detail: 'Keep key decisions and learning summaries organized in Vault folders.',
      href: '/vault/notes',
    });
  }

  return insights.slice(0, 4);
}
