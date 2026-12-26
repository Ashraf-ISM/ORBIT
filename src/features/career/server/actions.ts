'use server';

import { revalidatePath } from 'next/cache';
import { defineAction } from '@/lib/actions/define-action';
import { computeCertificationReminderIso } from '@/features/career/domain/progress';
import {
  createCertificationSchema,
  createInterviewSchema,
  createProjectMilestoneSchema,
  createProjectSchema,
  createSkillSchema,
  deleteCertificationSchema,
  deleteInterviewSchema,
  deleteProjectMilestoneSchema,
  deleteProjectSchema,
  deleteSkillLogSchema,
  deleteSkillSchema,
  linkTaskToProjectSchema,
  logSkillPracticeSchema,
  toggleProjectMilestoneSchema,
  toggleProjectSkillSchema,
  updateCertificationSchema,
  updateInterviewSchema,
  updateInterviewStageSchema,
  updateProjectSchema,
  updateSkillSchema,
} from '@/features/career/schemas';

const CAREER_PATHS = [
  '/career',
  '/career/skills',
  '/career/projects',
  '/career/certifications',
  '/career/interviews',
  '/dashboard',
  '/analytics',
];

// ===========================================================================
// SKILLS & PRACTICE LOGS (CAR-01)
// ===========================================================================
export const createSkillAction = defineAction({
  name: 'career.createSkill',
  schema: createSkillSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: CAREER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('skills')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        category: input.category,
        current_level: input.currentLevel,
        target_level: input.targetLevel,
        notes_md: input.notesMd,
      })
      .select('id, name')
      .single();
    if (error) throw error;
    return data;
  },
});

export const updateSkillAction = defineAction({
  name: 'career.updateSkill',
  schema: updateSkillSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: CAREER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('skills')
      .update({
        name: input.name,
        category: input.category,
        current_level: input.currentLevel,
        target_level: input.targetLevel,
        notes_md: input.notesMd,
      })
      .eq('id', input.id)
      .select('id')
      .single();
    if (error) throw error;
    return data;
  },
});

export const deleteSkillAction = defineAction({
  name: 'career.deleteSkill',
  schema: deleteSkillSchema,
  rateLimit: { bucket: 'career.write', max: 30, windowSec: 60 },
  revalidatePaths: CAREER_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('skills').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

export const logSkillPracticeAction = defineAction({
  name: 'career.logSkillPractice',
  schema: logSkillPracticeSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: CAREER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('skill_logs')
      .insert({
        user_id: ctx.user.id,
        skill_id: input.skillId,
        practiced_on: input.practicedOn,
        minutes: input.minutes,
        note: input.note,
      })
      .select('id')
      .single();
    if (error) throw error;
    return data;
  },
});

export const deleteSkillLogAction = defineAction({
  name: 'career.deleteSkillLog',
  schema: deleteSkillLogSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: CAREER_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('skill_logs').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

// ===========================================================================
// PROJECTS, MILESTONES, SKILLS & TASKS (CAR-02, CAR-06)
// ===========================================================================
export const createProjectAction = defineAction({
  name: 'career.createProject',
  schema: createProjectSchema,
  rateLimit: { bucket: 'career.write', max: 40, windowSec: 60 },
  revalidatePaths: CAREER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('projects')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        description_md: input.descriptionMd,
        status: input.status,
        start_date: input.startDate ?? null,
        target_date: input.targetDate ?? null,
        progress_mode: input.progressMode,
        manual_progress: input.manualProgress,
        is_portfolio: input.isPortfolio,
        portfolio_url: input.portfolioUrl ?? null,
        repository_url: input.repositoryUrl ?? null,
      })
      .select('id, name')
      .single();
    if (error) throw error;
    return data;
  },
});

export const updateProjectAction = defineAction({
  name: 'career.updateProject',
  schema: updateProjectSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: CAREER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('projects')
      .update({
        name: input.name,
        description_md: input.descriptionMd,
        status: input.status,
        start_date: input.startDate ?? null,
        target_date: input.targetDate ?? null,
        completed_on: input.completedOn ?? null,
        progress_mode: input.progressMode,
        manual_progress: input.manualProgress,
        is_portfolio: input.isPortfolio,
        portfolio_url: input.portfolioUrl ?? null,
        repository_url: input.repositoryUrl ?? null,
      })
      .eq('id', input.id)
      .select('id')
      .single();
    if (error) throw error;
    revalidatePath(`/career/projects/${input.id}`);
    return data;
  },
});

export const deleteProjectAction = defineAction({
  name: 'career.deleteProject',
  schema: deleteProjectSchema,
  rateLimit: { bucket: 'career.write', max: 30, windowSec: 60 },
  revalidatePaths: CAREER_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('projects').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

export const createProjectMilestoneAction = defineAction({
  name: 'career.createProjectMilestone',
  schema: createProjectMilestoneSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/career', '/career/projects'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('project_milestones')
      .insert({
        user_id: ctx.user.id,
        project_id: input.projectId,
        title: input.title,
        due_date: input.dueDate ?? null,
      })
      .select('id')
      .single();
    if (error) throw error;
    revalidatePath(`/career/projects/${input.projectId}`);
    return data;
  },
});

export const toggleProjectMilestoneAction = defineAction({
  name: 'career.toggleProjectMilestone',
  schema: toggleProjectMilestoneSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/career', '/career/projects'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('project_milestones')
      .update({ completed_at: input.completed ? ctx.now.toISOString() : null })
      .eq('id', input.id);
    if (error) throw error;
    revalidatePath(`/career/projects/${input.projectId}`);
    return { id: input.id };
  },
});

export const deleteProjectMilestoneAction = defineAction({
  name: 'career.deleteProjectMilestone',
  schema: deleteProjectMilestoneSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/career', '/career/projects'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('project_milestones').delete().eq('id', input.id);
    if (error) throw error;
    revalidatePath(`/career/projects/${input.projectId}`);
    return { id: input.id };
  },
});

export const toggleProjectSkillAction = defineAction({
  name: 'career.toggleProjectSkill',
  schema: toggleProjectSkillSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/career', '/career/projects'],
  handler: async ({ input, ctx }) => {
    if (input.linked) {
      const { error } = await ctx.supabase.from('project_skills').insert({
        user_id: ctx.user.id,
        project_id: input.projectId,
        skill_id: input.skillId,
      });
      if (error && error.code !== '23505') throw error;
    } else {
      const { error } = await ctx.supabase
        .from('project_skills')
        .delete()
        .eq('project_id', input.projectId)
        .eq('skill_id', input.skillId);
      if (error) throw error;
    }
    revalidatePath(`/career/projects/${input.projectId}`);
    return { ok: true };
  },
});

export const linkTaskToProjectAction = defineAction({
  name: 'career.linkTaskToProject',
  schema: linkTaskToProjectSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/career/projects', '/planner'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('tasks')
      .update({ project_id: input.linked ? input.projectId : null })
      .eq('id', input.taskId);
    if (error) throw error;
    revalidatePath(`/career/projects/${input.projectId}`);
    return { ok: true };
  },
});

// ===========================================================================
// CERTIFICATIONS + AUTO 30-DAY EXPIRY REMINDER (CAR-03)
// ===========================================================================
export const createCertificationAction = defineAction({
  name: 'career.createCertification',
  schema: createCertificationSchema,
  rateLimit: { bucket: 'career.write', max: 40, windowSec: 60 },
  revalidatePaths: CAREER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: cert, error } = await ctx.supabase
      .from('certifications')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        issuer: input.issuer,
        issued_on: input.issuedOn,
        expires_on: input.expiresOn ?? null,
        credential_id: input.credentialId || null,
        credential_url: input.credentialUrl ?? null,
        document_id: input.documentId ?? null,
      })
      .select('id, expires_on')
      .single();
    if (error) throw error;

    // Schedule automatic 30-day advance in-app expiry reminder (CAR-03)
    const remindAt = computeCertificationReminderIso(cert.expires_on);
    if (remindAt && new Date(remindAt).getTime() > ctx.now.getTime()) {
      await ctx.supabase.from('reminders').insert({
        user_id: ctx.user.id,
        certification_id: cert.id,
        remind_at: remindAt,
        channel: 'in_app',
      });
    }

    return cert;
  },
});

export const updateCertificationAction = defineAction({
  name: 'career.updateCertification',
  schema: updateCertificationSchema,
  rateLimit: { bucket: 'career.write', max: 40, windowSec: 60 },
  revalidatePaths: CAREER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: cert, error } = await ctx.supabase
      .from('certifications')
      .update({
        name: input.name,
        issuer: input.issuer,
        issued_on: input.issuedOn,
        expires_on: input.expiresOn ?? null,
        credential_id: input.credentialId || null,
        credential_url: input.credentialUrl ?? null,
        document_id: input.documentId ?? null,
      })
      .eq('id', input.id)
      .select('id, expires_on')
      .single();
    if (error) throw error;

    // Replace pending expiry reminder to match updated expires_on
    await ctx.supabase
      .from('reminders')
      .delete()
      .eq('certification_id', cert.id)
      .eq('status', 'pending');

    const remindAt = computeCertificationReminderIso(cert.expires_on);
    if (remindAt && new Date(remindAt).getTime() > ctx.now.getTime()) {
      await ctx.supabase.from('reminders').insert({
        user_id: ctx.user.id,
        certification_id: cert.id,
        remind_at: remindAt,
        channel: 'in_app',
      });
    }

    return cert;
  },
});

export const deleteCertificationAction = defineAction({
  name: 'career.deleteCertification',
  schema: deleteCertificationSchema,
  rateLimit: { bucket: 'career.write', max: 30, windowSec: 60 },
  revalidatePaths: CAREER_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('certifications').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

// ===========================================================================
// INTERVIEWS PIPELINE (CAR-04)
// ===========================================================================
export const createInterviewAction = defineAction({
  name: 'career.createInterview',
  schema: createInterviewSchema,
  rateLimit: { bucket: 'career.write', max: 40, windowSec: 60 },
  revalidatePaths: [...CAREER_PATHS, '/planner', '/planner/calendar', '/planner/upcoming'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('interview_records')
      .insert({
        user_id: ctx.user.id,
        company: input.company,
        role_title: input.roleTitle,
        stage: input.stage,
        applied_on: input.appliedOn,
        next_step_at: input.nextStepAt ?? null,
        job_url: input.jobUrl ?? null,
        notes_md: input.notesMd,
      })
      .select('id')
      .single();
    if (error) throw error;
    return data;
  },
});

export const updateInterviewAction = defineAction({
  name: 'career.updateInterview',
  schema: updateInterviewSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: [...CAREER_PATHS, '/planner', '/planner/calendar', '/planner/upcoming'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('interview_records')
      .update({
        company: input.company,
        role_title: input.roleTitle,
        stage: input.stage,
        applied_on: input.appliedOn,
        next_step_at: input.nextStepAt ?? null,
        job_url: input.jobUrl ?? null,
        notes_md: input.notesMd,
      })
      .eq('id', input.id)
      .select('id')
      .single();
    if (error) throw error;
    return data;
  },
});

export const updateInterviewStageAction = defineAction({
  name: 'career.updateInterviewStage',
  schema: updateInterviewStageSchema,
  rateLimit: { bucket: 'career.write', max: 60, windowSec: 60 },
  revalidatePaths: [...CAREER_PATHS, '/planner/calendar'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('interview_records')
      .update({ stage: input.stage })
      .eq('id', input.id)
      .select('id, stage')
      .single();
    if (error) throw error;
    return data;
  },
});

export const deleteInterviewAction = defineAction({
  name: 'career.deleteInterview',
  schema: deleteInterviewSchema,
  rateLimit: { bucket: 'career.write', max: 30, windowSec: 60 },
  revalidatePaths: [...CAREER_PATHS, '/planner/calendar'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('interview_records').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});
