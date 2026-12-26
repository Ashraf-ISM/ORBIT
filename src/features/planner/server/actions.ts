'use server';

import crypto from 'node:crypto';
import { defineAction } from '@/lib/actions/define-action';
import { todayLocal } from '@/lib/dates';
import { OrbitError } from '@/lib/errors';
import type { Json } from '@/types/database';
import {
  computeNextRecurrenceDate,
  computeSortKeyBetween,
  type RecurrenceRule,
} from '@/features/planner/domain/recurrence';
import {
  createEventSchema,
  createReminderSchema,
  createSubtaskSchema,
  createTaskSchema,
  deleteEventSchema,
  deleteTaskEntitySchema,
  endFocusSessionSchema,
  moveTaskSchema,
  savePlanningReviewSchema,
  scheduleTaskSchema,
  setTaskStatusSchema,
  startFocusSessionSchema,
  toggleSubtaskSchema,
  updateEventSchema,
  updateTaskSchema,
} from '@/features/planner/schemas';

const PLANNER_PATHS = [
  '/planner',
  '/planner/upcoming',
  '/planner/tasks',
  '/planner/board',
  '/planner/calendar',
  '/planner/focus',
  '/planner/review',
  '/dashboard',
  '/analytics',
];

export const createTaskAction = defineAction({
  name: 'planner.createTask',
  schema: createTaskSchema,
  rateLimit: { bucket: 'planner.write', max: 90, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    if (input.clientId) {
      const { data: existing } = await ctx.supabase
        .from('tasks')
        .select('id')
        .eq('client_id', input.clientId)
        .maybeSingle();
      if (existing) return { id: existing.id };
    }

    const { data: last } = await ctx.supabase
      .from('tasks')
      .select('sort_key')
      .eq('status', input.status)
      .order('sort_key', { ascending: false })
      .limit(1)
      .maybeSingle();

    const sortKey = computeSortKeyBetween(last?.sort_key ?? null, null);
    const derivedDueDate =
      input.dueDate ?? (input.dueAt ? todayLocal(ctx.profile.timezone, new Date(input.dueAt)) : null);

    const { data, error } = await ctx.supabase
      .from('tasks')
      .insert({
        user_id: ctx.user.id,
        title: input.title,
        description: input.description,
        status: input.status,
        priority: input.priority,
        due_date: derivedDueDate,
        due_at: input.dueAt ?? null,
        start_date: input.startDate ?? null,
        scheduled_date: input.scheduledDate ?? null,
        tags: [...new Set(input.tags)],
        goal_id: input.goalId ?? null,
        recurrence: (input.recurrence as Json) ?? null,
        recurrence_series_id: input.recurrence ? crypto.randomUUID() : null,
        completed_at: input.status === 'done' ? ctx.now.toISOString() : null,
        sort_key: sortKey,
        client_id: input.clientId ?? null,
      })
      .select('id')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not create task.');
    return { id: data.id };
  },
});

export const updateTaskAction = defineAction({
  name: 'planner.updateTask',
  schema: updateTaskSchema,
  rateLimit: { bucket: 'planner.write', max: 90, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    const derivedDueDate =
      input.dueDate ?? (input.dueAt ? todayLocal(ctx.profile.timezone, new Date(input.dueAt)) : null);

    const { data, error } = await ctx.supabase
      .from('tasks')
      .update({
        title: input.title,
        description: input.description,
        status: input.status,
        priority: input.priority,
        due_date: derivedDueDate,
        due_at: input.dueAt ?? null,
        start_date: input.startDate ?? null,
        scheduled_date: input.scheduledDate ?? null,
        tags: [...new Set(input.tags)],
        goal_id: input.goalId ?? null,
        recurrence: (input.recurrence as Json) ?? null,
        completed_at: input.status === 'done' ? ctx.now.toISOString() : null,
      })
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Task not found.');
    return { id: data.id };
  },
});

export const setTaskStatusAction = defineAction({
  name: 'planner.setTaskStatus',
  schema: setTaskStatusSchema,
  rateLimit: { bucket: 'planner.write', max: 120, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: current, error: loadErr } = await ctx.supabase
      .from('tasks')
      .select('*')
      .eq('id', input.id)
      .maybeSingle();

    if (loadErr) throw loadErr;
    if (!current) throw new OrbitError('NOT_FOUND', 'Task not found.');

    const isCompletingNow = current.status !== 'done' && input.status === 'done';

    const { error: updErr } = await ctx.supabase
      .from('tasks')
      .update({
        status: input.status,
        completed_at: input.status === 'done' ? ctx.now.toISOString() : null,
      })
      .eq('id', input.id);

    if (updErr) throw updErr;

    // PLAN-03: Completing a recurring task spawns the next occurrence while preserving completed history.
    let nextTaskId: string | null = null;
    if (isCompletingNow && current.recurrence) {
      const rule = current.recurrence as unknown as RecurrenceRule;
      const anchor =
        current.due_date ?? current.scheduled_date ?? todayLocal(ctx.profile.timezone, ctx.now);
      const nextDate = computeNextRecurrenceDate(rule, anchor);

      if (nextDate) {
        const seriesId = current.recurrence_series_id ?? crypto.randomUUID();
        const { data: spawned } = await ctx.supabase
          .from('tasks')
          .insert({
            user_id: ctx.user.id,
            title: current.title,
            description: current.description,
            status: 'todo',
            priority: current.priority,
            due_date: current.due_date ? nextDate : null,
            scheduled_date: current.scheduled_date ? nextDate : current.due_date ? null : nextDate,
            tags: current.tags,
            goal_id: current.goal_id,
            recurrence: current.recurrence,
            recurrence_series_id: seriesId,
            sort_key: current.sort_key,
          })
          .select('id')
          .maybeSingle();

        nextTaskId = spawned?.id ?? null;
      }
    }

    return { id: input.id, status: input.status, nextTaskId };
  },
});

export const moveTaskAction = defineAction({
  name: 'planner.moveTask',
  schema: moveTaskSchema,
  rateLimit: { bucket: 'planner.write', max: 120, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    const [beforeRes, afterRes] = await Promise.all([
      input.beforeId
        ? ctx.supabase.from('tasks').select('sort_key').eq('id', input.beforeId).maybeSingle()
        : Promise.resolve({ data: null }),
      input.afterId
        ? ctx.supabase.from('tasks').select('sort_key').eq('id', input.afterId).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const nextKey = computeSortKeyBetween(beforeRes.data?.sort_key ?? null, afterRes.data?.sort_key ?? null);

    const { data, error } = await ctx.supabase
      .from('tasks')
      .update({
        status: input.status,
        completed_at: input.status === 'done' ? ctx.now.toISOString() : null,
        sort_key: nextKey,
      })
      .eq('id', input.id)
      .select('id, sort_key')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Task not found.');
    return data;
  },
});

export const scheduleTaskAction = defineAction({
  name: 'planner.scheduleTask',
  schema: scheduleTaskSchema,
  rateLimit: { bucket: 'planner.write', max: 120, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    const patch: { scheduled_date: string | null; due_date?: string | null } = {
      scheduled_date: input.scheduledDate,
    };
    if (input.dueDate !== undefined) {
      patch.due_date = input.dueDate;
    }

    const { data, error } = await ctx.supabase
      .from('tasks')
      .update(patch)
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Task not found.');
    return { id: data.id };
  },
});

export const deleteTaskAction = defineAction({
  name: 'planner.deleteTask',
  schema: deleteTaskEntitySchema,
  rateLimit: { bucket: 'planner.write', max: 60, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('tasks')
      .delete()
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Task not found.');
    return { deleted: true };
  },
});

export const createSubtaskAction = defineAction({
  name: 'planner.createSubtask',
  schema: createSubtaskSchema,
  rateLimit: { bucket: 'planner.write', max: 120, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: last } = await ctx.supabase
      .from('subtasks')
      .select('sort_key')
      .eq('task_id', input.taskId)
      .order('sort_key', { ascending: false })
      .limit(1)
      .maybeSingle();

    const sortKey = computeSortKeyBetween(last?.sort_key ?? null, null);

    const { data, error } = await ctx.supabase
      .from('subtasks')
      .insert({
        user_id: ctx.user.id,
        task_id: input.taskId,
        title: input.title,
        sort_key: sortKey,
      })
      .select('id')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not add subtask.');
    return { id: data.id };
  },
});

export const toggleSubtaskAction = defineAction({
  name: 'planner.toggleSubtask',
  schema: toggleSubtaskSchema,
  rateLimit: { bucket: 'planner.write', max: 120, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('subtasks')
      .update({
        is_done: input.isDone,
        completed_at: input.isDone ? ctx.now.toISOString() : null,
      })
      .eq('id', input.id)
      .eq('task_id', input.taskId)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Subtask not found.');
    return { id: data.id };
  },
});

export const deleteSubtaskAction = defineAction({
  name: 'planner.deleteSubtask',
  schema: deleteTaskEntitySchema,
  rateLimit: { bucket: 'planner.write', max: 90, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('subtasks')
      .delete()
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Subtask not found.');
    return { deleted: true };
  },
});

export const createEventAction = defineAction({
  name: 'planner.createEvent',
  schema: createEventSchema,
  rateLimit: { bucket: 'planner.write', max: 60, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('calendar_events')
      .insert({
        user_id: ctx.user.id,
        title: input.title,
        description: input.description,
        location: input.location,
        all_day: input.allDay,
        start_date: input.allDay ? (input.startDate ?? null) : null,
        end_date: input.allDay ? (input.endDate ?? input.startDate ?? null) : null,
        start_at: input.allDay ? null : (input.startAt ?? null),
        end_at: input.allDay ? null : (input.endAt ?? null),
        timezone: input.timezone ?? ctx.profile.timezone,
        recurrence: (input.recurrence as Json) ?? null,
        color: input.color,
      })
      .select('id')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not create calendar event.');
    return { id: data.id };
  },
});

export const updateEventAction = defineAction({
  name: 'planner.updateEvent',
  schema: updateEventSchema,
  rateLimit: { bucket: 'planner.write', max: 60, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    if (input.scope === 'this' && input.originalStart) {
      const { error } = await ctx.supabase.from('calendar_event_exceptions').upsert(
        {
          user_id: ctx.user.id,
          event_id: input.id,
          original_start: input.originalStart,
          is_cancelled: false,
          title: input.title,
          location: input.location,
          start_date: input.allDay ? (input.startDate ?? null) : null,
          end_date: input.allDay ? (input.endDate ?? input.startDate ?? null) : null,
          start_at: input.allDay ? null : (input.startAt ?? null),
          end_at: input.allDay ? null : (input.endAt ?? null),
        },
        { onConflict: 'event_id,original_start' },
      );
      if (error) throw error;
      return { id: input.id };
    }

    const { data, error } = await ctx.supabase
      .from('calendar_events')
      .update({
        title: input.title,
        description: input.description,
        location: input.location,
        all_day: input.allDay,
        start_date: input.allDay ? (input.startDate ?? null) : null,
        end_date: input.allDay ? (input.endDate ?? input.startDate ?? null) : null,
        start_at: input.allDay ? null : (input.startAt ?? null),
        end_at: input.allDay ? null : (input.endAt ?? null),
        color: input.color,
      })
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Calendar event not found.');
    return { id: data.id };
  },
});

export const deleteEventAction = defineAction({
  name: 'planner.deleteEvent',
  schema: deleteEventSchema,
  rateLimit: { bucket: 'planner.write', max: 60, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    if (input.scope === 'this' && input.originalStart) {
      const { error } = await ctx.supabase.from('calendar_event_exceptions').upsert(
        {
          user_id: ctx.user.id,
          event_id: input.id,
          original_start: input.originalStart,
          is_cancelled: true,
        },
        { onConflict: 'event_id,original_start' },
      );
      if (error) throw error;
      return { deleted: true };
    }

    const { data, error } = await ctx.supabase
      .from('calendar_events')
      .delete()
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Calendar event not found.');
    return { deleted: true };
  },
});

export const createReminderAction = defineAction({
  name: 'planner.createReminder',
  schema: createReminderSchema,
  rateLimit: { bucket: 'planner.write', max: 60, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('reminders')
      .insert({
        user_id: ctx.user.id,
        task_id: input.taskId ?? null,
        event_id: input.eventId ?? null,
        remind_at: input.remindAt,
        channel: input.channel,
      })
      .select('id')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not schedule reminder.');
    return { id: data.id };
  },
});

export const deleteReminderAction = defineAction({
  name: 'planner.deleteReminder',
  schema: deleteTaskEntitySchema,
  rateLimit: { bucket: 'planner.write', max: 60, windowSec: 60 },
  revalidatePaths: PLANNER_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('reminders')
      .delete()
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Reminder not found.');
    return { deleted: true };
  },
});

export const startFocusSessionAction = defineAction({
  name: 'planner.startFocusSession',
  schema: startFocusSessionSchema,
  rateLimit: { bucket: 'planner.focus', max: 60, windowSec: 60 },
  revalidatePaths: ['/planner/focus'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('focus_sessions')
      .insert({
        user_id: ctx.user.id,
        task_id: input.taskId ?? null,
        planned_minutes: input.plannedMinutes,
        started_at: ctx.now.toISOString(),
        status: 'in_progress',
      })
      .select('id, started_at, planned_minutes')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not start focus session.');
    return data;
  },
});

export const endFocusSessionAction = defineAction({
  name: 'planner.endFocusSession',
  schema: endFocusSessionSchema,
  rateLimit: { bucket: 'planner.focus', max: 60, windowSec: 60 },
  revalidatePaths: ['/planner/focus', '/dashboard'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('focus_sessions')
      .update({
        ended_at: ctx.now.toISOString(),
        actual_seconds: input.actualSeconds,
        status: input.status,
        note: input.note,
      })
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Focus session not found.');
    return { id: data.id };
  },
});

export const savePlanningReviewAction = defineAction({
  name: 'planner.savePlanningReview',
  schema: savePlanningReviewSchema,
  rateLimit: { bucket: 'planner.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/planner/review', '/planner', '/dashboard'],
  handler: async ({ input, ctx }) => {
    const { data: review, error } = await ctx.supabase
      .from('planning_reviews')
      .upsert(
        {
          user_id: ctx.user.id,
          period: input.period,
          period_start: input.periodStart,
          notes: input.notes,
          completed_at: input.markCompleted ? ctx.now.toISOString() : null,
        },
        { onConflict: 'user_id,period,period_start' },
      )
      .select('id')
      .single();

    if (error || !review) throw error ?? new OrbitError('INTERNAL', 'Could not save planning review.');

    // Sync selected tasks in planning_review_tasks join table (composite FK enforces ownership).
    await ctx.supabase.from('planning_review_tasks').delete().eq('review_id', review.id);

    const uniqueTaskIds = [...new Set(input.taskIds)];
    if (uniqueTaskIds.length > 0) {
      const { error: linkErr } = await ctx.supabase.from('planning_review_tasks').insert(
        uniqueTaskIds.map((taskId) => ({
          user_id: ctx.user.id,
          review_id: review.id,
          task_id: taskId,
        })),
      );
      if (linkErr) throw linkErr;
    }

    return { id: review.id };
  },
});
