import { z } from 'zod';
import { isValidLocalDate } from '@/lib/dates';
import { isSafeHttpsUrl } from '@/features/career/domain/progress';

const uuidSchema = z.string().uuid('Invalid identifier.');
const localDateSchema = z
  .string()
  .trim()
  .refine((v) => isValidLocalDate(v), 'Enter a valid date (YYYY-MM-DD).');

const optionalHttpsUrlSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((v) => (v && v.length > 0 ? v : null))
  .refine((v) => v === null || isSafeHttpsUrl(v), 'URL must start with https:// (max 500 chars).');

export const SKILL_CATEGORIES = [
  'technical',
  'soft',
  'language',
  'domain',
  'tool',
  'other',
] as const;

export const PROJECT_STATUSES = [
  'planned',
  'active',
  'on_hold',
  'completed',
  'cancelled',
] as const;

export const INTERVIEW_STAGES = [
  'applied',
  'screening',
  'interviewing',
  'offer',
  'accepted',
  'rejected',
  'withdrawn',
] as const;

// ---------------------------------------------------------------------------
// Skills & Practice Logs (CAR-01)
// ---------------------------------------------------------------------------
export const createSkillSchema = z.object({
  name: z.string().trim().min(1, 'Skill name is required.').max(80),
  category: z.enum(SKILL_CATEGORIES).default('technical'),
  currentLevel: z.number().int().min(1).max(5).default(1),
  targetLevel: z.number().int().min(1).max(5).default(3),
  notesMd: z.string().max(20000).default(''),
});

export const updateSkillSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, 'Skill name is required.').max(80),
  category: z.enum(SKILL_CATEGORIES),
  currentLevel: z.number().int().min(1).max(5),
  targetLevel: z.number().int().min(1).max(5),
  notesMd: z.string().max(20000).default(''),
});

export const deleteSkillSchema = z.object({ id: uuidSchema });

export const logSkillPracticeSchema = z.object({
  skillId: uuidSchema,
  practicedOn: localDateSchema,
  minutes: z.number().int().min(1, 'At least 1 minute.').max(1440, 'Max 1440 minutes (24h).'),
  note: z.string().trim().max(1000).default(''),
});

export const deleteSkillLogSchema = z.object({
  id: uuidSchema,
});

// ---------------------------------------------------------------------------
// Projects, Milestones & Linked Skills (CAR-02, CAR-06)
// ---------------------------------------------------------------------------
export const createProjectSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required.').max(120),
  descriptionMd: z.string().max(20000).default(''),
  status: z.enum(PROJECT_STATUSES).default('active'),
  startDate: localDateSchema.optional().nullable(),
  targetDate: localDateSchema.optional().nullable(),
  progressMode: z.enum(['milestones', 'tasks', 'manual']).default('milestones'),
  manualProgress: z.number().int().min(0).max(100).default(0),
  isPortfolio: z.boolean().default(false),
  portfolioUrl: optionalHttpsUrlSchema,
  repositoryUrl: optionalHttpsUrlSchema,
});

export const updateProjectSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, 'Project name is required.').max(120),
  descriptionMd: z.string().max(20000).default(''),
  status: z.enum(PROJECT_STATUSES),
  startDate: localDateSchema.optional().nullable(),
  targetDate: localDateSchema.optional().nullable(),
  completedOn: localDateSchema.optional().nullable(),
  progressMode: z.enum(['milestones', 'tasks', 'manual']),
  manualProgress: z.number().int().min(0).max(100),
  isPortfolio: z.boolean(),
  portfolioUrl: optionalHttpsUrlSchema,
  repositoryUrl: optionalHttpsUrlSchema,
});

export const deleteProjectSchema = z.object({ id: uuidSchema });

export const createProjectMilestoneSchema = z.object({
  projectId: uuidSchema,
  title: z.string().trim().min(1, 'Milestone title is required.').max(200),
  dueDate: localDateSchema.optional().nullable(),
});

export const toggleProjectMilestoneSchema = z.object({
  id: uuidSchema,
  projectId: uuidSchema,
  completed: z.boolean(),
});

export const deleteProjectMilestoneSchema = z.object({
  id: uuidSchema,
  projectId: uuidSchema,
});

export const toggleProjectSkillSchema = z.object({
  projectId: uuidSchema,
  skillId: uuidSchema,
  linked: z.boolean(),
});

export const linkTaskToProjectSchema = z.object({
  projectId: uuidSchema,
  taskId: uuidSchema,
  linked: z.boolean(),
});

// ---------------------------------------------------------------------------
// Certifications (CAR-03)
// ---------------------------------------------------------------------------
export const createCertificationSchema = z
  .object({
    name: z.string().trim().min(1, 'Certification name is required.').max(160),
    issuer: z.string().trim().min(1, 'Issuer is required.').max(120),
    issuedOn: localDateSchema,
    expiresOn: localDateSchema.optional().nullable(),
    credentialId: z.string().trim().max(120).optional().nullable(),
    credentialUrl: optionalHttpsUrlSchema,
    documentId: uuidSchema.optional().nullable(),
  })
  .refine((v) => !v.expiresOn || v.expiresOn >= v.issuedOn, {
    path: ['expiresOn'],
    message: 'Expiry date cannot be earlier than issued date.',
  });

export const updateCertificationSchema = z
  .object({
    id: uuidSchema,
    name: z.string().trim().min(1, 'Certification name is required.').max(160),
    issuer: z.string().trim().min(1, 'Issuer is required.').max(120),
    issuedOn: localDateSchema,
    expiresOn: localDateSchema.optional().nullable(),
    credentialId: z.string().trim().max(120).optional().nullable(),
    credentialUrl: optionalHttpsUrlSchema,
    documentId: uuidSchema.optional().nullable(),
  })
  .refine((v) => !v.expiresOn || v.expiresOn >= v.issuedOn, {
    path: ['expiresOn'],
    message: 'Expiry date cannot be earlier than issued date.',
  });

export const deleteCertificationSchema = z.object({ id: uuidSchema });

// ---------------------------------------------------------------------------
// Interviews & Applications (CAR-04)
// ---------------------------------------------------------------------------
export const createInterviewSchema = z.object({
  company: z.string().trim().min(1, 'Company name is required.').max(120),
  roleTitle: z.string().trim().min(1, 'Role title is required.').max(120),
  stage: z.enum(INTERVIEW_STAGES).default('applied'),
  appliedOn: localDateSchema,
  nextStepAt: z.string().datetime({ offset: true }).optional().nullable(),
  jobUrl: optionalHttpsUrlSchema,
  notesMd: z.string().max(20000).default(''),
});

export const updateInterviewSchema = z.object({
  id: uuidSchema,
  company: z.string().trim().min(1, 'Company name is required.').max(120),
  roleTitle: z.string().trim().min(1, 'Role title is required.').max(120),
  stage: z.enum(INTERVIEW_STAGES),
  appliedOn: localDateSchema,
  nextStepAt: z.string().datetime({ offset: true }).optional().nullable(),
  jobUrl: optionalHttpsUrlSchema,
  notesMd: z.string().max(20000).default(''),
});

export const updateInterviewStageSchema = z.object({
  id: uuidSchema,
  stage: z.enum(INTERVIEW_STAGES),
});

export const deleteInterviewSchema = z.object({ id: uuidSchema });
