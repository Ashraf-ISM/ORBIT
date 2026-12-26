import type { InterviewStage, ProjectProgressMode, ProjectStatus, SkillCategory } from '@/types/database';

/**
 * Pure Career & Skills domain helpers (zero Next.js / Supabase imports).
 */

export const SKILL_LEVEL_LABELS: Record<number, { label: string; descriptor: string }> = {
  1: { label: '1 · Novice', descriptor: 'Learning fundamentals and terminology' },
  2: { label: '2 · Beginner', descriptor: 'Can build small tasks with guidance' },
  3: { label: '3 · Proficient', descriptor: 'Works independently on production tasks' },
  4: { label: '4 · Advanced', descriptor: 'Solves complex problems and mentors peers' },
  5: { label: '5 · Expert', descriptor: 'Sets architecture and technical direction' },
};

export const SKILL_CATEGORY_LABELS: Record<SkillCategory, string> = {
  technical: 'Technical',
  soft: 'Soft Skills',
  language: 'Language',
  domain: 'Domain Knowledge',
  tool: 'Tools & Platforms',
  other: 'Other',
};

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planned: 'Planned',
  active: 'Active',
  on_hold: 'On Hold',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const INTERVIEW_STAGE_ORDER: readonly InterviewStage[] = [
  'applied',
  'screening',
  'interviewing',
  'offer',
  'accepted',
  'rejected',
  'withdrawn',
] as const;

export const INTERVIEW_STAGE_LABELS: Record<InterviewStage, string> = {
  applied: 'Applied',
  screening: 'Screening',
  interviewing: 'Interviewing',
  offer: 'Offer',
  accepted: 'Accepted',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

export function isSafeHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function computeSkillGap(currentLevel: number, targetLevel: number): {
  gap: number;
  achievedPct: number;
} {
  const cur = Math.min(5, Math.max(1, Math.trunc(currentLevel)));
  const tgt = Math.min(5, Math.max(1, Math.trunc(targetLevel)));
  return {
    gap: Math.max(0, tgt - cur),
    achievedPct: Math.min(100, Math.round((cur / tgt) * 100)),
  };
}

export function computeProjectProgress(
  project: {
    progress_mode: ProjectProgressMode;
    manual_progress: number;
  },
  milestones: ReadonlyArray<{ completed_at: string | null }>,
  linkedTasks: ReadonlyArray<{ status: string }>,
): { percent: number; label: string } {
  if (project.progress_mode === 'manual') {
    const pct = Math.min(100, Math.max(0, Math.trunc(project.manual_progress)));
    return { percent: pct, label: `${pct}% manual` };
  }

  if (project.progress_mode === 'tasks') {
    const activeTasks = linkedTasks.filter((t) => t.status !== 'cancelled');
    if (activeTasks.length === 0) return { percent: 0, label: '0 / 0 tasks' };
    const done = activeTasks.filter((t) => t.status === 'done').length;
    const pct = Math.round((done / activeTasks.length) * 100);
    return { percent: pct, label: `${done} / ${activeTasks.length} tasks` };
  }

  if (milestones.length === 0) return { percent: 0, label: '0 / 0 milestones' };
  const done = milestones.filter((m) => m.completed_at !== null).length;
  const pct = Math.round((done / milestones.length) * 100);
  return { percent: pct, label: `${done} / ${milestones.length} milestones` };
}

function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  const a = Date.UTC(fy ?? 2026, (fm ?? 1) - 1, fd ?? 1);
  const b = Date.UTC(ty ?? 2026, (tm ?? 1) - 1, td ?? 1);
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function computeCertificationExpiryState(
  expiresOn: string | null,
  todayLocal: string,
): {
  state: 'no_expiry' | 'active' | 'expiring_soon' | 'expired';
  daysRemaining: number | null;
} {
  if (!expiresOn) return { state: 'no_expiry', daysRemaining: null };
  const days = diffDaysYmd(todayLocal, expiresOn);
  if (days < 0) return { state: 'expired', daysRemaining: days };
  if (days <= 30) return { state: 'expiring_soon', daysRemaining: days };
  return { state: 'active', daysRemaining: days };
}

/**
 * Returns ISO timestamp for a 30-day advance expiry reminder (09:00 UTC on expiresOn - 30d),
 * or null if expiresOn is null.
 */
export function computeCertificationReminderIso(expiresOn: string | null): string | null {
  if (!expiresOn) return null;
  const [y, m, d] = expiresOn.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) - 30, 9, 0, 0));
  return dt.toISOString();
}
