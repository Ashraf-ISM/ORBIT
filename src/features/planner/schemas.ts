import { z } from 'zod';

const uuidSchema = z.string().uuid('Invalid identifier.');
const ymdSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.');
const isoDatetimeSchema = z.string().datetime({ offset: true, message: 'Use valid ISO-8601 timestamp.' });

export const taskStatusSchema = z.enum(['todo', 'in_progress', 'blocked', 'done', 'cancelled']);
export const taskPrioritySchema = z.enum(['none', 'low', 'medium', 'high', 'urgent']);

export const tagsSchema = z
  .array(
    z
      .string()
      .trim()
      .toLowerCase()
      .min(1)
      .max(40),
  )
  .max(20)
  .default([]);

export const recurrenceSchema = z
  .object({
    freq: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
    interval: z.coerce.number().int().min(1).max(365).default(1),
    by_weekday: z.array(z.number().int().min(1).max(7)).max(7).optional(),
    by_month_day: z.coerce.number().int().min(1).max(31).optional(),
    until: ymdSchema.optional(),
  })
  .nullable()
  .optional();

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required.').max(300),
  description: z.string().max(10000).optional().default(''),
  status: taskStatusSchema.optional().default('todo'),
  priority: taskPrioritySchema.optional().default('none'),
  dueDate: ymdSchema.nullable().optional(),
  dueAt: isoDatetimeSchema.nullable().optional(),
  startDate: ymdSchema.nullable().optional(),
  scheduledDate: ymdSchema.nullable().optional(),
  tags: tagsSchema.optional().default([]),
  goalId: uuidSchema.nullable().optional(),
  recurrence: recurrenceSchema,
  clientId: uuidSchema.nullable().optional(),
});

export const updateTaskSchema = z.object({
  id: uuidSchema,
  title: z.string().trim().min(1, 'Task title is required.').max(300),
  description: z.string().max(10000).optional().default(''),
  status: taskStatusSchema,
  priority: taskPrioritySchema,
  dueDate: ymdSchema.nullable().optional(),
  dueAt: isoDatetimeSchema.nullable().optional(),
  startDate: ymdSchema.nullable().optional(),
  scheduledDate: ymdSchema.nullable().optional(),
  tags: tagsSchema.optional().default([]),
  goalId: uuidSchema.nullable().optional(),
  recurrence: recurrenceSchema,
});

export const setTaskStatusSchema = z.object({
  id: uuidSchema,
  status: taskStatusSchema,
});

export const moveTaskSchema = z.object({
  id: uuidSchema,
  status: taskStatusSchema,
  beforeId: uuidSchema.nullable().optional(),
  afterId: uuidSchema.nullable().optional(),
});

export const scheduleTaskSchema = z.object({
  id: uuidSchema,
  scheduledDate: ymdSchema.nullable(),
  dueDate: ymdSchema.nullable().optional(),
});

export const createSubtaskSchema = z.object({
  taskId: uuidSchema,
  title: z.string().trim().min(1, 'Subtask title is required.').max(300),
});

export const toggleSubtaskSchema = z.object({
  id: uuidSchema,
  taskId: uuidSchema,
  isDone: z.boolean(),
});

export const deleteTaskEntitySchema = z.object({
  id: uuidSchema,
});

export const createEventSchema = z
  .object({
    title: z.string().trim().min(1, 'Event title is required.').max(200),
    description: z.string().max(5000).optional().default(''),
    location: z.string().trim().max(200).optional().default(''),
    allDay: z.boolean().default(false),
    startDate: ymdSchema.nullable().optional(),
    endDate: ymdSchema.nullable().optional(),
    startAt: isoDatetimeSchema.nullable().optional(),
    endAt: isoDatetimeSchema.nullable().optional(),
    timezone: z.string().min(2).max(64).optional(),
    recurrence: recurrenceSchema,
    color: z.enum(['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6']).optional().default('chart-1'),
  })
  .superRefine((data, ctx) => {
    if (data.allDay) {
      if (!data.startDate) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['startDate'], message: 'Start date required.' });
      }
      if (data.startDate && data.endDate && data.endDate < data.startDate) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'End date must be on or after start date.' });
      }
    } else {
      if (!data.startAt || !data.endAt) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['startAt'], message: 'Start and end time required.' });
      } else if (new Date(data.endAt).getTime() <= new Date(data.startAt).getTime()) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endAt'], message: 'End time must be after start time.' });
      }
    }
  });

export const updateEventSchema = z.object({
  id: uuidSchema,
  scope: z.enum(['this', 'all']).default('all'),
  originalStart: z.string().min(10).max(40).optional(),
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).optional().default(''),
  location: z.string().trim().max(200).optional().default(''),
  allDay: z.boolean(),
  startDate: ymdSchema.nullable().optional(),
  endDate: ymdSchema.nullable().optional(),
  startAt: isoDatetimeSchema.nullable().optional(),
  endAt: isoDatetimeSchema.nullable().optional(),
  color: z.enum(['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6']).optional().default('chart-1'),
});

export const deleteEventSchema = z.object({
  id: uuidSchema,
  scope: z.enum(['this', 'all']).default('all'),
  originalStart: z.string().min(10).max(40).optional(),
});

export const createReminderSchema = z
  .object({
    taskId: uuidSchema.nullable().optional(),
    eventId: uuidSchema.nullable().optional(),
    remindAt: isoDatetimeSchema,
    channel: z.enum(['in_app', 'push', 'email']).optional().default('in_app'),
  })
  .superRefine((data, ctx) => {
    const count = (data.taskId ? 1 : 0) + (data.eventId ? 1 : 0);
    if (count !== 1) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Reminder must target either a task or an event.' });
    }
  });

export const startFocusSessionSchema = z.object({
  taskId: uuidSchema.nullable().optional(),
  plannedMinutes: z.coerce.number().int().min(1).max(240).default(25),
});

export const endFocusSessionSchema = z.object({
  id: uuidSchema,
  status: z.enum(['completed', 'abandoned']),
  actualSeconds: z.coerce.number().int().min(0).max(86400),
  note: z.string().trim().max(1000).optional().default(''),
});

export const savePlanningReviewSchema = z.object({
  period: z.enum(['day', 'week']),
  periodStart: ymdSchema,
  notes: z.string().max(20000).default(''),
  taskIds: z.array(uuidSchema).max(50).default([]),
  markCompleted: z.boolean().optional().default(false),
});
