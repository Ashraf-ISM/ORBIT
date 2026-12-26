import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import {
  computeCertificationExpiryState,
  computeProjectProgress,
  computeSkillGap,
} from '@/features/career/domain/progress';
import { listDocuments, listProjectAttachments } from '@/features/vault/server/documents-queries';
import type { Database } from '@/types/database';

export type SkillRow = Database['public']['Tables']['skills']['Row'];
export type SkillLogRow = Database['public']['Tables']['skill_logs']['Row'];
export type ProjectRow = Database['public']['Tables']['projects']['Row'];
export type ProjectMilestoneRow = Database['public']['Tables']['project_milestones']['Row'];
export type CertificationRow = Database['public']['Tables']['certifications']['Row'];
export type InterviewRow = Database['public']['Tables']['interview_records']['Row'];

export interface SkillWithLogs {
  skill: SkillRow;
  logs: SkillLogRow[];
  totalMinutes30d: number;
  gap: number;
  achievedPct: number;
}

export interface ProjectWithProgress {
  project: ProjectRow;
  progress: { percent: number; label: string };
  milestoneCount: number;
  skillNames: string[];
}

export async function listSkillsWithLogs(todayLocal: string): Promise<SkillWithLogs[]> {
  const supabase = await createSupabaseServerClient();
  const [skillsRes, logsRes] = await Promise.all([
    supabase
      .from('skills')
      .select('*')
      .order('last_practiced_on', { ascending: false, nullsFirst: false })
      .order('name', { ascending: true }),
    supabase
      .from('skill_logs')
      .select('*')
      .order('practiced_on', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(500),
  ]);

  if (skillsRes.error) throw skillsRes.error;
  if (logsRes.error) throw logsRes.error;

  const [y, m, d] = todayLocal.split('-').map(Number);
  const cutoffDate = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) - 30))
    .toISOString()
    .slice(0, 10);

  const logsBySkill = new Map<string, SkillLogRow[]>();
  for (const log of logsRes.data ?? []) {
    const arr = logsBySkill.get(log.skill_id) ?? [];
    arr.push(log);
    logsBySkill.set(log.skill_id, arr);
  }

  return (skillsRes.data ?? []).map((skill) => {
    const logs = logsBySkill.get(skill.id) ?? [];
    const totalMinutes30d = logs
      .filter((l) => l.practiced_on >= cutoffDate)
      .reduce((sum, l) => sum + l.minutes, 0);
    const { gap, achievedPct } = computeSkillGap(skill.current_level, skill.target_level);
    return {
      skill,
      logs: logs.slice(0, 10),
      totalMinutes30d,
      gap,
      achievedPct,
    };
  });
}

export async function listProjectsWithProgress(): Promise<ProjectWithProgress[]> {
  const supabase = await createSupabaseServerClient();
  const [projRes, msRes, tasksRes, psRes, skillsRes] = await Promise.all([
    supabase
      .from('projects')
      .select('*')
      .order('status', { ascending: true })
      .order('updated_at', { ascending: false }),
    supabase.from('project_milestones').select('project_id, completed_at'),
    supabase.from('tasks').select('project_id, status').not('project_id', 'is', null),
    supabase.from('project_skills').select('project_id, skill_id'),
    supabase.from('skills').select('id, name'),
  ]);

  if (projRes.error) throw projRes.error;

  const msMap = new Map<string, Array<{ completed_at: string | null }>>();
  for (const m of msRes.data ?? []) {
    const arr = msMap.get(m.project_id) ?? [];
    arr.push({ completed_at: m.completed_at });
    msMap.set(m.project_id, arr);
  }

  const taskMap = new Map<string, Array<{ status: string }>>();
  for (const t of tasksRes.data ?? []) {
    if (!t.project_id) continue;
    const arr = taskMap.get(t.project_id) ?? [];
    arr.push({ status: t.status });
    taskMap.set(t.project_id, arr);
  }

  const skillNameById = new Map((skillsRes.data ?? []).map((s) => [s.id, s.name]));
  const skillNamesByProj = new Map<string, string[]>();
  for (const ps of psRes.data ?? []) {
    const name = skillNameById.get(ps.skill_id);
    if (!name) continue;
    const arr = skillNamesByProj.get(ps.project_id) ?? [];
    arr.push(name);
    skillNamesByProj.set(ps.project_id, arr);
  }

  return (projRes.data ?? []).map((project) => {
    const ms = msMap.get(project.id) ?? [];
    const ts = taskMap.get(project.id) ?? [];
    return {
      project,
      progress: computeProjectProgress(project, ms, ts),
      milestoneCount: ms.length,
      skillNames: skillNamesByProj.get(project.id) ?? [],
    };
  });
}

export async function getProjectDetail(projectId: string) {
  const supabase = await createSupabaseServerClient();
  const { data: project, error } = await supabase
    .from('projects')
    .select('*')
    .eq('id', projectId)
    .maybeSingle();

  if (error) throw error;
  if (!project) return null;

  const [msRes, linkedTasksRes, openTasksRes, psRes, allSkillsRes, attachments, readyDocs] =
    await Promise.all([
      supabase
        .from('project_milestones')
        .select('*')
        .eq('project_id', projectId)
        .order('sort_key', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('tasks')
        .select('id, title, status, priority, due_date')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false }),
      supabase
        .from('tasks')
        .select('id, title, status, project_id')
        .is('project_id', null)
        .not('status', 'in', '(done,cancelled)')
        .order('created_at', { ascending: false })
        .limit(50),
      supabase.from('project_skills').select('skill_id').eq('project_id', projectId),
      supabase.from('skills').select('id, name, category').order('name', { ascending: true }),
      listProjectAttachments(projectId),
      listDocuments(),
    ]);

  const milestones = msRes.data ?? [];
  const linkedTasks = linkedTasksRes.data ?? [];

  return {
    project,
    progress: computeProjectProgress(project, milestones, linkedTasks),
    milestones,
    linkedTasks,
    availableTasks: openTasksRes.data ?? [],
    linkedSkillIds: (psRes.data ?? []).map((r) => r.skill_id),
    allSkills: allSkillsRes.data ?? [],
    attachments,
    availableDocuments: readyDocs,
  };
}

export async function listCertifications(todayLocal: string) {
  const supabase = await createSupabaseServerClient();
  const [certsRes, docs] = await Promise.all([
    supabase
      .from('certifications')
      .select('*')
      .order('expires_on', { ascending: true, nullsFirst: false })
      .order('issued_on', { ascending: false }),
    listDocuments(),
  ]);
  if (certsRes.error) throw certsRes.error;
  const docMap = new Map(docs.map((d) => [d.id, d]));

  return {
    items: (certsRes.data ?? []).map((cert) => ({
      cert,
      expiry: computeCertificationExpiryState(cert.expires_on, todayLocal),
      document: cert.document_id ? (docMap.get(cert.document_id) ?? null) : null,
    })),
    availableDocuments: docs,
  };
}

export async function listInterviews(): Promise<InterviewRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('interview_records')
    .select('*')
    .order('applied_on', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function getCareerOverview(todayLocal: string) {
  const supabase = await createSupabaseServerClient();
  const [skills, projects, certs, interviews, resumes, learningGoalsRes] = await Promise.all([
    listSkillsWithLogs(todayLocal),
    listProjectsWithProgress(),
    listCertifications(todayLocal),
    listInterviews(),
    listDocuments({ kind: 'resume' }),
    supabase
      .from('goals')
      .select('id, title, status, target_date')
      .in('category', ['learning', 'career'])
      .eq('status', 'active')
      .order('target_date', { ascending: true, nullsFirst: false })
      .limit(8),
  ]);

  const activeInterviews = interviews.filter((i) =>
    ['applied', 'screening', 'interviewing', 'offer'].includes(i.stage),
  );
  const upcomingInterviews = activeInterviews
    .filter((i) => i.next_step_at !== null)
    .sort((a, b) => (a.next_step_at! < b.next_step_at! ? -1 : 1));

  const expiringCerts = certs.items.filter(
    (c) => c.expiry.state === 'expiring_soon' || c.expiry.state === 'expired',
  );

  const practiceMinutes30d = skills.reduce((sum, s) => sum + s.totalMinutes30d, 0);

  return {
    skillsCount: skills.length,
    practiceMinutes30d,
    topSkills: skills.slice(0, 6),
    activeProjects: projects.filter((p) => p.project.status === 'active'),
    portfolioProjects: projects.filter((p) => p.project.is_portfolio),
    totalProjectsCount: projects.length,
    certificationsCount: certs.items.length,
    expiringCerts,
    activeInterviewsCount: activeInterviews.length,
    upcomingInterviews: upcomingInterviews.slice(0, 5),
    resumes,
    learningGoals: learningGoalsRes.data ?? [],
  };
}
