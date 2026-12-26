/**
 * Pure non-punitive personal retention & momentum digest (Phase 8 Retention).
 * Highlights healthy engagement rhythms and gentle, actionable catch-up cues
 * without streak-shaming or manipulative gamification.
 */

export interface RetentionActivityInput {
  todayYmd: string;
  /** Distinct YYYY-MM-DD local dates with at least one action in the last 30 days */
  activeDatesLast30d: readonly string[];
  daysSinceLastFinanceEntry: number | null;
  daysSinceLastHabitCheckin: number | null;
  daysSinceLastPlanningReview: number | null;
  openTasksDueToday: number;
  activeModuleCount: number;
}

export interface GentleNudge {
  id: string;
  title: string;
  description: string;
  href: string;
  ctaLabel: string;
}

export interface PersonalRetentionDigest {
  activeDaysLast7d: number;
  activeDaysLast30d: number;
  weeklyConsistencyPct: number;
  activeModuleCount: number;
  momentumBand: 'building' | 'steady' | 'strong';
  nudges: GentleNudge[];
}

function diffDaysYmd(aYmd: string, bYmd: string): number {
  const a = Date.parse(`${aYmd}T00:00:00Z`);
  const b = Date.parse(`${bYmd}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.round((a - b) / 86_400_000);
}

export function computePersonalRetentionMetrics(
  input: RetentionActivityInput,
): PersonalRetentionDigest {
  const uniqueDates = [...new Set(input.activeDatesLast30d)];
  let activeDaysLast7d = 0;
  let activeDaysLast30d = 0;

  for (const ymd of uniqueDates) {
    const delta = diffDaysYmd(input.todayYmd, ymd);
    if (delta >= 0 && delta < 30) {
      activeDaysLast30d += 1;
      if (delta < 7) {
        activeDaysLast7d += 1;
      }
    }
  }

  const weeklyConsistencyPct = Math.min(100, Math.round((activeDaysLast7d / 7) * 100));
  const momentumBand: PersonalRetentionDigest['momentumBand'] =
    activeDaysLast7d >= 5 ? 'strong' : activeDaysLast7d >= 3 ? 'steady' : 'building';

  const nudges: GentleNudge[] = [];

  if (input.openTasksDueToday > 0) {
    nudges.push({
      id: 'today-focus',
      title: `${input.openTasksDueToday} ${input.openTasksDueToday === 1 ? 'task' : 'tasks'} scheduled for today`,
      description: 'Pick one high-impact task and run a short focus block to build momentum.',
      href: '/planner',
      ctaLabel: 'Open Today',
    });
  }

  if (input.daysSinceLastFinanceEntry === null || input.daysSinceLastFinanceEntry >= 4) {
    nudges.push({
      id: 'finance-catchup',
      title: 'Quick 1-minute finance check-in',
      description:
        input.daysSinceLastFinanceEntry === null
          ? 'Add your first account or recent expense to unlock cash-flow insights.'
          : `It has been ${input.daysSinceLastFinanceEntry} days since your last transaction entry. Log recent spends or draft via ORBIT AI.`,
      href: '/finance/transactions',
      ctaLabel: 'Log transaction',
    });
  }

  if (input.daysSinceLastHabitCheckin !== null && input.daysSinceLastHabitCheckin >= 3) {
    nudges.push({
      id: 'habit-restart',
      title: 'Ease back into your habits',
      description: `No pressure on missed days (${input.daysSinceLastHabitCheckin}d gap) — one small check-in today counts.`,
      href: '/growth/habits',
      ctaLabel: 'View habits',
    });
  }

  if (input.daysSinceLastPlanningReview === null || input.daysSinceLastPlanningReview >= 7) {
    nudges.push({
      id: 'weekly-review',
      title: 'Take 5 minutes for a weekly review',
      description: 'Reflect on what worked this week and set calm priorities for the next seven days.',
      href: '/planner/review',
      ctaLabel: 'Start review',
    });
  }

  return {
    activeDaysLast7d,
    activeDaysLast30d,
    weeklyConsistencyPct,
    activeModuleCount: input.activeModuleCount,
    momentumBand,
    nudges: nudges.slice(0, 3),
  };
}
