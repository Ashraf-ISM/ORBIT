'use server';

import { defineAction } from '@/lib/actions/define-action';
import { todayLocal } from '@/lib/dates';
import { OrbitError } from '@/lib/errors';
import { computeSortKeyBetween } from '@/features/planner/domain/recurrence';
import {
  archiveHabitSchema,
  clearHabitLogSchema,
  createGoalSchema,
  createHabitSchema,
  createMilestoneSchema,
  deleteIdSchema,
  logHabitSchema,
  reorderMilestoneSchema,
  toggleMilestoneSchema,
  updateGoalSchema,
  updateHabitSchema,
} from '@/features/growth/schemas';

const GROWTH_PATHS = ['/growth', '/growth/habits', '/growth/goals', '/growth/analytics', '/dashboard', '/analytics'];

export const createHabitAction = defineAction({
  name: 'growth.createHabit',
  schema: createHabitSchema,
  rateLimit: { bucket: 'growth.write', max: 60, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const startDate = input.startDate ?? todayLocal(ctx.profile.timezone, ctx.now);
    const { data, error } = await ctx.supabase
      .from('habits')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        description: input.description,
        color: input.color,
        schedule: input.schedule,
        target_per_week: input.schedule === 'weekly_target' ? (input.targetPerWeek ?? 3) : null,
        days_of_week:
          input.schedule === 'specific_days'
            ? [...new Set(input.daysOfWeek ?? [1, 3, 5])].sort((a, b) => a - b)
            : null,
        target_count: input.targetCount,
        start_date: startDate,
        reminder_time: input.reminderTime ?? null,
        goal_id: input.goalId ?? null,
      })
      .select('id')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not create habit.');
    return { id: data.id };
  },
});

export const updateHabitAction = defineAction({
  name: 'growth.updateHabit',
  schema: updateHabitSchema,
  rateLimit: { bucket: 'growth.write', max: 60, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('habits')
      .update({
        name: input.name,
        description: input.description,
        color: input.color,
        schedule: input.schedule,
        target_per_week: input.schedule === 'weekly_target' ? (input.targetPerWeek ?? 3) : null,
        days_of_week:
          input.schedule === 'specific_days'
            ? [...new Set(input.daysOfWeek ?? [1, 3, 5])].sort((a, b) => a - b)
            : null,
        target_count: input.targetCount,
        reminder_time: input.reminderTime ?? null,
        goal_id: input.goalId ?? null,
      })
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Habit not found.');
    return { id: data.id };
  },
});

export const archiveHabitAction = defineAction({
  name: 'growth.archiveHabit',
  schema: archiveHabitSchema,
  rateLimit: { bucket: 'growth.write', max: 60, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('habits')
      .update({ archived_at: input.archived ? ctx.now.toISOString() : null })
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Habit not found.');
    return { id: data.id };
  },
});

export const deleteHabitAction = defineAction({
  name: 'growth.deleteHabit',
  schema: deleteIdSchema,
  rateLimit: { bucket: 'growth.write', max: 30, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('habits')
      .delete()
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Habit not found.');
    return { deleted: true };
  },
});

export const logHabitAction = defineAction({
  name: 'growth.logHabit',
  schema: logHabitSchema,
  rateLimit: { bucket: 'growth.log', max: 120, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('habit_logs')
      .upsert(
        {
          user_id: ctx.user.id,
          habit_id: input.habitId,
          log_date: input.logDate,
          status: input.status,
          count: input.status === 'skipped' ? 0 : Math.max(1, input.count),
          note: input.note,
        },
        { onConflict: 'habit_id,log_date' },
      )
      .select('id, status, count')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not log habit.');
    return data;
  },
});

export const clearHabitLogAction = defineAction({
  name: 'growth.clearHabitLog',
  schema: clearHabitLogSchema,
  rateLimit: { bucket: 'growth.log', max: 120, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('habit_logs')
      .delete()
      .eq('habit_id', input.habitId)
      .eq('log_date', input.logDate);

    if (error) throw error;
    return { cleared: true };
  },
});

export const createGoalAction = defineAction({
  name: 'growth.createGoal',
  schema: createGoalSchema,
  rateLimit: { bucket: 'growth.write', max: 60, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('goals')
      .insert({
        user_id: ctx.user.id,
        title: input.title,
        description: input.description,
        category: input.category,
        horizon: input.horizon,
        target_date: input.targetDate ?? null,
        progress_mode: input.progressMode,
        target_value: input.progressMode === 'numeric' && input.targetValue ? String(input.targetValue) : null,
        current_value: String(input.currentValue ?? 0),
        unit: input.unit ?? null,
        manual_progress: input.manualProgress ?? 0,
      })
      .select('id')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not create goal.');
    return { id: data.id };
  },
});

export const updateGoalAction = defineAction({
  name: 'growth.updateGoal',
  schema: updateGoalSchema,
  rateLimit: { bucket: 'growth.write', max: 60, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('goals')
      .update({
        title: input.title,
        description: input.description,
        category: input.category,
        horizon: input.horizon,
        target_date: input.targetDate ?? null,
        status: input.status,
        completed_at: input.status === 'completed' ? ctx.now.toISOString() : null,
        progress_mode: input.progressMode,
        target_value: input.progressMode === 'numeric' && input.targetValue ? String(input.targetValue) : null,
        current_value: String(input.currentValue ?? 0),
        unit: input.unit ?? null,
        manual_progress: input.manualProgress ?? 0,
        reflection: input.reflection,
      })
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Goal not found.');
    return { id: data.id };
  },
});

export const deleteGoalAction = defineAction({
  name: 'growth.deleteGoal',
  schema: deleteIdSchema,
  rateLimit: { bucket: 'growth.write', max: 30, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('goals')
      .delete()
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Goal not found.');
    return { deleted: true };
  },
});

export const createMilestoneAction = defineAction({
  name: 'growth.createMilestone',
  schema: createMilestoneSchema,
  rateLimit: { bucket: 'growth.write', max: 60, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: last } = await ctx.supabase
      .from('goal_milestones')
      .select('sort_key')
      .eq('goal_id', input.goalId)
      .order('sort_key', { ascending: false })
      .limit(1)
      .maybeSingle();

    const sortKey = computeSortKeyBetween(last?.sort_key ?? null, null);
    const { data, error } = await ctx.supabase
      .from('goal_milestones')
      .insert({
        user_id: ctx.user.id,
        goal_id: input.goalId,
        title: input.title,
        due_date: input.dueDate ?? null,
        skill_id: input.skillId ?? null,
        sort_key: sortKey,
      })
      .select('id')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not create milestone.');
    return { id: data.id };
  },
});

export const toggleMilestoneAction = defineAction({
  name: 'growth.toggleMilestone',
  schema: toggleMilestoneSchema,
  rateLimit: { bucket: 'growth.write', max: 120, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('goal_milestones')
      .update({ completed_at: input.completed ? ctx.now.toISOString() : null })
      .eq('id', input.id)
      .eq('goal_id', input.goalId)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Milestone not found.');
    return { id: data.id };
  },
});

export const reorderMilestoneAction = defineAction({
  name: 'growth.reorderMilestone',
  schema: reorderMilestoneSchema,
  rateLimit: { bucket: 'growth.write', max: 120, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const [beforeRes, afterRes] = await Promise.all([
      input.beforeId
        ? ctx.supabase.from('goal_milestones').select('sort_key').eq('id', input.beforeId).maybeSingle()
        : Promise.resolve({ data: null }),
      input.afterId
        ? ctx.supabase.from('goal_milestones').select('sort_key').eq('id', input.afterId).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const nextKey = computeSortKeyBetween(beforeRes.data?.sort_key ?? null, afterRes.data?.sort_key ?? null);
    const { data, error } = await ctx.supabase
      .from('goal_milestones')
      .update({ sort_key: nextKey })
      .eq('id', input.id)
      .eq('goal_id', input.goalId)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Milestone not found.');
    return { id: data.id, sortKey: nextKey };
  },
});

export const deleteMilestoneAction = defineAction({
  name: 'growth.deleteMilestone',
  schema: deleteIdSchema,
  rateLimit: { bucket: 'growth.write', max: 60, windowSec: 60 },
  revalidatePaths: GROWTH_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('goal_milestones')
      .delete()
      .eq('id', input.id)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Milestone not found.');
    return { deleted: true };
  },
});
