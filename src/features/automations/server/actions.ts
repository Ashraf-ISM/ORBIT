'use server';

import Decimal from 'decimal.js';
import { z } from 'zod';
import { defineAction } from '@/lib/actions/define-action';
import { todayLocal } from '@/lib/dates';
import { OrbitError } from '@/lib/errors';
import { addDaysYmd } from '@/features/growth/domain/habits';
import {
  evaluateAutomationRule,
  type AutomationRuleDef,
  type AutomationSnapshot,
} from '@/features/automations/domain/engine';
import type { Json } from '@/types/database';

const AUTOMATION_PATHS = ['/settings/automations', '/notifications', '/planner', '/dashboard'];

const createRuleSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  triggerType: z.enum([
    'large_expense',
    'budget_threshold',
    'missed_habit_nudge',
    'certification_expiring',
    'upcoming_bill_task',
  ]),
  actionType: z.enum(['create_notification', 'create_task']),
  threshold: z.string().trim().optional(),
  currency: z.string().trim().max(3).optional(),
  thresholdPct: z.number().int().min(10).max(200).optional(),
  missedDays: z.number().int().min(1).max(30).optional(),
  daysAhead: z.number().int().min(1).max(90).optional(),
});

const toggleRuleSchema = z.object({
  id: z.string().uuid(),
  isEnabled: z.boolean(),
});

const deleteRuleSchema = z.object({
  id: z.string().uuid(),
});

const runNowSchema = z.object({}).optional().default({});

function diffDaysYmd(targetYmd: string, baseYmd: string): number {
  const t = Date.parse(`${targetYmd}T00:00:00Z`);
  const b = Date.parse(`${baseYmd}T00:00:00Z`);
  if (Number.isNaN(t) || Number.isNaN(b)) return -1;
  return Math.round((t - b) / 86_400_000);
}

export const createAutomationRuleAction = defineAction({
  name: 'automations.createRule',
  schema: createRuleSchema,
  entitlement: 'automations',
  rateLimit: { bucket: 'automations.write', max: 30, windowSec: 300 },
  revalidatePaths: AUTOMATION_PATHS,
  handler: async ({ input, ctx }) => {
    const config: Record<string, Json> = {};
    if (input.triggerType === 'large_expense') {
      const amountNum = Number(input.threshold ?? '5000');
      config.threshold =
        Number.isFinite(amountNum) && amountNum > 0 ? String(amountNum) : '5000';
      if (input.currency && /^[A-Za-z]{3}$/.test(input.currency)) {
        config.currency = input.currency.toUpperCase();
      }
    } else if (input.triggerType === 'budget_threshold') {
      config.thresholdPct = input.thresholdPct ?? 80;
    } else if (input.triggerType === 'missed_habit_nudge') {
      config.missedDays = input.missedDays ?? 3;
    } else if (
      input.triggerType === 'certification_expiring' ||
      input.triggerType === 'upcoming_bill_task'
    ) {
      config.daysAhead =
        input.daysAhead ?? (input.triggerType === 'certification_expiring' ? 30 : 3);
    }

    const { data, error } = await ctx.supabase
      .from('automation_rules')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        trigger_type: input.triggerType,
        config,
        action_type: input.actionType,
        action_config: {},
        is_enabled: true,
      })
      .select('id')
      .single();

    if (error || !data) throw error ?? new OrbitError('INTERNAL', 'Could not create automation rule.');
    return { id: data.id };
  },
});

export const toggleAutomationRuleAction = defineAction({
  name: 'automations.toggleRule',
  schema: toggleRuleSchema,
  entitlement: 'automations',
  rateLimit: { bucket: 'automations.write', max: 60, windowSec: 300 },
  revalidatePaths: AUTOMATION_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('automation_rules')
      .update({ is_enabled: input.isEnabled })
      .eq('id', input.id);
    if (error) throw error;
    return { ok: true };
  },
});

export const deleteAutomationRuleAction = defineAction({
  name: 'automations.deleteRule',
  schema: deleteRuleSchema,
  rateLimit: { bucket: 'automations.write', max: 30, windowSec: 300 },
  revalidatePaths: AUTOMATION_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('automation_rules')
      .delete()
      .eq('id', input.id);
    if (error) throw error;
    return { ok: true };
  },
});

export const runAutomationsNowAction = defineAction({
  name: 'automations.runNow',
  schema: runNowSchema,
  entitlement: 'automations',
  rateLimit: { bucket: 'automations.run', max: 20, windowSec: 300 },
  revalidatePaths: AUTOMATION_PATHS,
  handler: async ({ ctx }) => {
    const tz = ctx.profile.timezone || 'Asia/Kolkata';
    const todayYmd = todayLocal(tz, ctx.now);
    const sevenDaysAgo = addDaysYmd(todayYmd, -7);
    const fourteenDaysAgo = addDaysYmd(todayYmd, -14);
    const monthStart = `${todayYmd.slice(0, 7)}-01`;

    const [rulesRes, txRes, budgetsRes, budgetLinesRes, habitsRes, habitLogsRes, certsRes, recRes] =
      await Promise.all([
        ctx.supabase.from('automation_rules').select('*').eq('is_enabled', true),
        ctx.supabase
          .from('transactions')
          .select('id, amount, currency, description, transaction_date, category_id')
          .eq('type', 'expense')
          .gte('transaction_date', monthStart)
          .order('transaction_date', { ascending: false })
          .limit(400),
        ctx.supabase
          .from('budgets')
          .select('id, name, currency, start_date, end_date')
          .lte('start_date', todayYmd)
          .gte('end_date', todayYmd),
        ctx.supabase.from('budget_lines').select('budget_id, category_id, limit_amount'),
        ctx.supabase.from('habits').select('id, name, schedule').is('archived_at', null),
        ctx.supabase
          .from('habit_logs')
          .select('habit_id, log_date, status')
          .gte('log_date', fourteenDaysAgo),
        ctx.supabase
          .from('certifications')
          .select('id, name, issuer, expires_on')
          .not('expires_on', 'is', null),
        ctx.supabase
          .from('recurring_transaction_rules')
          .select('id, description, amount, currency, next_occurrence_date')
          .eq('is_active', true)
          .eq('type', 'expense'),
      ]);

    const rules = rulesRes.data ?? [];
    if (rules.length === 0) {
      return { rulesEvaluated: 0, triggeredCount: 0, skippedCount: 0 };
    }

    const txs = txRes.data ?? [];
    const recentExpenses = txs
      .filter((t) => t.transaction_date >= sevenDaysAgo)
      .map((t) => ({
        id: t.id,
        amount: String(t.amount),
        currency: t.currency,
        description: t.description,
        txDate: t.transaction_date,
        categoryName: null,
      }));

    // Build active budget utilization snapshot using exact Decimal math
    const linesByBudget = new Map<string, Array<{ categoryId: string; limit: Decimal }>>();
    for (const line of budgetLinesRes.data ?? []) {
      const list = linesByBudget.get(line.budget_id) ?? [];
      list.push({ categoryId: line.category_id, limit: new Decimal(line.limit_amount) });
      linesByBudget.set(line.budget_id, list);
    }

    const budgetsSnapshot = (budgetsRes.data ?? []).map((b) => {
      const lines = linesByBudget.get(b.id) ?? [];
      const limitSum = lines.reduce((acc, l) => acc.plus(l.limit), new Decimal(0));
      const catSet = new Set(lines.map((l) => l.categoryId));
      const spentSum = txs
        .filter(
          (t) =>
            t.currency === b.currency &&
            t.transaction_date >= b.start_date &&
            t.transaction_date <= b.end_date &&
            (catSet.size === 0 || (t.category_id !== null && catSet.has(t.category_id))),
        )
        .reduce((acc, t) => acc.plus(new Decimal(t.amount)), new Decimal(0));

      return {
        id: b.id,
        name: b.name,
        currency: b.currency,
        limitAmount: limitSum.toFixed(4),
        spentAmount: spentSum.toFixed(4),
        periodKey: `${b.start_date}_${b.end_date}`,
      };
    });

    // Build missed habit days snapshot
    const logsByHabit = new Map<string, Set<string>>();
    for (const log of habitLogsRes.data ?? []) {
      const set = logsByHabit.get(log.habit_id) ?? new Set<string>();
      set.add(log.log_date);
      logsByHabit.set(log.habit_id, set);
    }
    const habitsSnapshot = (habitsRes.data ?? []).map((h) => {
      const loggedDates = logsByHabit.get(h.id) ?? new Set<string>();
      let missed = 0;
      for (let d = 1; d <= 14; d += 1) {
        const ymd = addDaysYmd(todayYmd, -d);
        if (loggedDates.has(ymd)) break;
        missed += 1;
      }
      return { id: h.id, name: h.name, consecutiveMissedDays: missed };
    });

    const certsSnapshot = (certsRes.data ?? [])
      .filter((c): c is typeof c & { expires_on: string } => Boolean(c.expires_on))
      .map((c) => ({
        id: c.id,
        name: c.name,
        issuer: c.issuer,
        expiresOn: c.expires_on,
        daysUntilExpiry: diffDaysYmd(c.expires_on, todayYmd),
      }));

    const billsSnapshot = (recRes.data ?? []).map((r) => ({
      id: r.id,
      description: r.description || 'Recurring bill',
      amount: String(r.amount),
      currency: r.currency,
      nextRunDate: r.next_occurrence_date,
      daysUntilDue: diffDaysYmd(r.next_occurrence_date, todayYmd),
    }));

    const snapshot: AutomationSnapshot = {
      recentExpenses,
      budgets: budgetsSnapshot,
      habits: habitsSnapshot,
      certifications: certsSnapshot,
      recurringBills: billsSnapshot,
    };

    const ruleIds = rules.map((r) => r.id);
    const { data: existingRuns } = await ctx.supabase
      .from('automation_runs')
      .select('rule_id, dedupe_key')
      .in('rule_id', ruleIds);

    const existingKeys = new Set(
      (existingRuns ?? []).map((run) => `${run.rule_id}::${run.dedupe_key}`),
    );

    let triggeredCount = 0;
    let skippedCount = 0;
    const nowIso = ctx.now.toISOString();

    for (const row of rules) {
      const ruleDef: AutomationRuleDef = {
        id: row.id,
        name: row.name,
        triggerType: row.trigger_type,
        config:
          row.config && typeof row.config === 'object' && !Array.isArray(row.config)
            ? (row.config as Record<string, unknown>)
            : {},
        actionType: row.action_type,
        actionConfig:
          row.action_config &&
          typeof row.action_config === 'object' &&
          !Array.isArray(row.action_config)
            ? (row.action_config as Record<string, unknown>)
            : {},
        isEnabled: row.is_enabled,
      };

      const candidates = evaluateAutomationRule(ruleDef, snapshot, todayYmd);

      for (const candidate of candidates) {
        const key = `${row.id}::${candidate.dedupeKey}`;
        if (existingKeys.has(key)) {
          skippedCount += 1;
          continue;
        }

        let entityType: 'notification' | 'task' | null = null;
        let entityId: string | null = null;

        if (candidate.actionType === 'create_notification') {
          const { data: notifId, error: notifErr } = await ctx.supabase.rpc(
            'emit_automation_notification',
            {
              p_rule_id: row.id,
              p_title: candidate.title,
              p_body: candidate.body,
              p_link_path: candidate.href,
            },
          );
          if (!notifErr && typeof notifId === 'string') {
            entityType = 'notification';
            entityId = notifId;
          }
        } else {
          const { data: taskRow, error: taskErr } = await ctx.supabase
            .from('tasks')
            .insert({
              user_id: ctx.user.id,
              title: candidate.title.slice(0, 160),
              description: candidate.body.slice(0, 2000),
              priority: 'medium',
              status: 'todo',
              due_date: candidate.dueDate,
              scheduled_date: todayYmd,
              tags: ['automation'],
            })
            .select('id')
            .single();
          if (!taskErr && taskRow) {
            entityType = 'task';
            entityId = taskRow.id;
          }
        }

        await ctx.supabase.from('automation_runs').insert({
          user_id: ctx.user.id,
          rule_id: row.id,
          dedupe_key: candidate.dedupeKey,
          status: entityId ? 'triggered' : 'failed',
          summary: candidate.summary,
          created_entity_type: entityType,
          created_entity_id: entityId,
        });

        existingKeys.add(key);
        if (entityId) triggeredCount += 1;
      }

      await ctx.supabase
        .from('automation_rules')
        .update({ last_run_at: nowIso })
        .eq('id', row.id);
    }

    return {
      rulesEvaluated: rules.length,
      triggeredCount,
      skippedCount,
    };
  },
});
