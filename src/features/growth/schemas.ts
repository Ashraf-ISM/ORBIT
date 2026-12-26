import { z } from 'zod';

const ymdSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.');
const uuidSchema = z.string().uuid('Invalid identifier.');

export const habitScheduleSchema = z.enum(['daily', 'weekly_target', 'specific_days']);
export const habitColorSchema = z.enum([
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'chart-6',
]);

export const createHabitSchema = z
  .object({
    name: z.string().trim().min(1, 'Habit name is required.').max(80),
    description: z.string().trim().max(1000).optional().default(''),
    color: habitColorSchema.optional().default('chart-1'),
    schedule: habitScheduleSchema.default('daily'),
    targetPerWeek: z.coerce.number().int().min(1).max(7).nullable().optional(),
    daysOfWeek: z.array(z.number().int().min(1).max(7)).max(7).nullable().optional(),
    targetCount: z.coerce.number().int().min(1).max(100).default(1),
    startDate: ymdSchema.optional(),
    reminderTime: z
      .string()
      .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:MM time format.')
      .nullable()
      .optional(),
    goalId: uuidSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.schedule === 'weekly_target' && !data.targetPerWeek) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetPerWeek'],
        message: 'Choose how many days per week (1–7).',
      });
    }
    if (data.schedule === 'specific_days' && (!data.daysOfWeek || data.daysOfWeek.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['daysOfWeek'],
        message: 'Select at least one weekday.',
      });
    }
  });

export const updateHabitSchema = z
  .object({
    id: uuidSchema,
    name: z.string().trim().min(1, 'Habit name is required.').max(80),
    description: z.string().trim().max(1000).optional().default(''),
    color: habitColorSchema.optional().default('chart-1'),
    schedule: habitScheduleSchema,
    targetPerWeek: z.coerce.number().int().min(1).max(7).nullable().optional(),
    daysOfWeek: z.array(z.number().int().min(1).max(7)).max(7).nullable().optional(),
    targetCount: z.coerce.number().int().min(1).max(100).default(1),
    reminderTime: z
      .string()
      .regex(/^\d{2}:\d{2}(:\d{2})?$/, 'Use HH:MM time format.')
      .nullable()
      .optional(),
    goalId: uuidSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.schedule === 'weekly_target' && !data.targetPerWeek) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetPerWeek'],
        message: 'Choose how many days per week (1–7).',
      });
    }
    if (data.schedule === 'specific_days' && (!data.daysOfWeek || data.daysOfWeek.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['daysOfWeek'],
        message: 'Select at least one weekday.',
      });
    }
  });

export const archiveHabitSchema = z.object({
  id: uuidSchema,
  archived: z.boolean(),
});

export const logHabitSchema = z.object({
  habitId: uuidSchema,
  logDate: ymdSchema,
  status: z.enum(['done', 'skipped']),
  count: z.coerce.number().int().min(0).max(1000).default(1),
  note: z.string().trim().max(500).optional().default(''),
});

export const clearHabitLogSchema = z.object({
  habitId: uuidSchema,
  logDate: ymdSchema,
});

export const goalCategorySchema = z.enum([
  'personal',
  'health',
  'learning',
  'career',
  'finance',
  'relationships',
  'other',
]);
export const goalHorizonSchema = z.enum(['short_term', 'long_term']);
export const goalStatusSchema = z.enum(['active', 'completed', 'paused', 'archived']);
export const progressModeSchema = z.enum(['milestones', 'numeric', 'manual', 'tasks']);

export const createGoalSchema = z
  .object({
    title: z.string().trim().min(1, 'Goal title is required.').max(200),
    description: z.string().trim().max(5000).optional().default(''),
    category: goalCategorySchema.default('personal'),
    horizon: goalHorizonSchema.default('short_term'),
    targetDate: ymdSchema.nullable().optional(),
    progressMode: progressModeSchema.default('milestones'),
    targetValue: z.coerce.number().positive('Target value must be > 0.').nullable().optional(),
    currentValue: z.coerce.number().min(0).optional().default(0),
    unit: z.string().trim().max(20).nullable().optional(),
    manualProgress: z.coerce.number().int().min(0).max(100).optional().default(0),
  })
  .superRefine((data, ctx) => {
    if (data.progressMode === 'numeric' && (!data.targetValue || data.targetValue <= 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetValue'],
        message: 'Numeric goals require a positive target value.',
      });
    }
  });

export const updateGoalSchema = z
  .object({
    id: uuidSchema,
    title: z.string().trim().min(1, 'Goal title is required.').max(200),
    description: z.string().trim().max(5000).optional().default(''),
    category: goalCategorySchema,
    horizon: goalHorizonSchema,
    targetDate: ymdSchema.nullable().optional(),
    status: goalStatusSchema,
    progressMode: progressModeSchema,
    targetValue: z.coerce.number().positive().nullable().optional(),
    currentValue: z.coerce.number().min(0).optional().default(0),
    unit: z.string().trim().max(20).nullable().optional(),
    manualProgress: z.coerce.number().int().min(0).max(100).optional().default(0),
    reflection: z.string().max(20000).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.progressMode === 'numeric' && (!data.targetValue || data.targetValue <= 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetValue'],
        message: 'Numeric goals require a positive target value.',
      });
    }
  });

export const createMilestoneSchema = z.object({
  goalId: uuidSchema,
  title: z.string().trim().min(1, 'Milestone title is required.').max(200),
  dueDate: ymdSchema.nullable().optional(),
  skillId: uuidSchema.nullable().optional(),
});

export const toggleMilestoneSchema = z.object({
  id: uuidSchema,
  goalId: uuidSchema,
  completed: z.boolean(),
});

export const reorderMilestoneSchema = z.object({
  id: uuidSchema,
  goalId: uuidSchema,
  beforeId: uuidSchema.nullable().optional(),
  afterId: uuidSchema.nullable().optional(),
});

export const deleteIdSchema = z.object({
  id: uuidSchema,
  goalId: uuidSchema.optional(),
});
