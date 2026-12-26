import Decimal from 'decimal.js';
import type { AutomationActionType, AutomationTriggerType } from '@/types/database';

/**
 * Pure Phase 8 Smart Automations evaluator (zero DB/framework imports).
 * Evaluates user-owned automation rules deterministically against a workspace snapshot,
 * emitting idempotent `dedupeKey` candidates so repeated runs never create duplicates.
 */

export interface AutomationRuleDef {
  id: string;
  name: string;
  triggerType: AutomationTriggerType;
  config: Record<string, unknown>;
  actionType: AutomationActionType;
  actionConfig: Record<string, unknown>;
  isEnabled: boolean;
}

export interface AutomationSnapshot {
  recentExpenses: Array<{
    id: string;
    amount: string;
    currency: string;
    description: string;
    txDate: string;
    categoryName: string | null;
  }>;
  budgets: Array<{
    id: string;
    name: string;
    currency: string;
    limitAmount: string;
    spentAmount: string;
    periodKey: string;
  }>;
  habits: Array<{
    id: string;
    name: string;
    consecutiveMissedDays: number;
  }>;
  certifications: Array<{
    id: string;
    name: string;
    issuer: string;
    expiresOn: string;
    daysUntilExpiry: number;
  }>;
  recurringBills: Array<{
    id: string;
    description: string;
    amount: string;
    currency: string;
    nextRunDate: string;
    daysUntilDue: number;
  }>;
}

export interface AutomationCandidate {
  ruleId: string;
  dedupeKey: string;
  actionType: AutomationActionType;
  title: string;
  body: string;
  href: string;
  dueDate: string | null;
  summary: string;
}

export interface AutomationTemplate {
  triggerType: AutomationTriggerType;
  label: string;
  description: string;
  defaultName: string;
  defaultActionType: AutomationActionType;
  defaultConfig: Record<string, unknown>;
}

export const AUTOMATION_TEMPLATES: readonly AutomationTemplate[] = [
  {
    triggerType: 'large_expense',
    label: 'Large expense alert',
    description: 'Notify or create a review task whenever a recent expense exceeds your threshold.',
    defaultName: 'Flag expenses over ₹5,000',
    defaultActionType: 'create_notification',
    defaultConfig: { threshold: '5000', currency: 'INR' },
  },
  {
    triggerType: 'budget_threshold',
    label: 'Budget utilization warning',
    description: 'Alert when any active category budget reaches your configured percentage.',
    defaultName: 'Warn at 80% budget utilization',
    defaultActionType: 'create_notification',
    defaultConfig: { thresholdPct: 80 },
  },
  {
    triggerType: 'missed_habit_nudge',
    label: 'Gentle habit restart nudge',
    description: 'Send a supportive, non-punitive reminder if a habit goes unchecked for several days.',
    defaultName: 'Supportive nudge after 3 missed habit days',
    defaultActionType: 'create_notification',
    defaultConfig: { missedDays: 3 },
  },
  {
    triggerType: 'certification_expiring',
    label: 'Certification renewal task',
    description: 'Automatically create a renewal task when a career certification expires soon.',
    defaultName: 'Create renewal task 30 days before expiry',
    defaultActionType: 'create_task',
    defaultConfig: { daysAhead: 30 },
  },
  {
    triggerType: 'upcoming_bill_task',
    label: 'Upcoming recurring bill checklist',
    description: 'Turn upcoming recurring bills into actionable Planner tasks before the due date.',
    defaultName: 'Create bill payment task 3 days ahead',
    defaultActionType: 'create_task',
    defaultConfig: { daysAhead: 3 },
  },
] as const;

function readNumberConfig(config: Record<string, unknown>, key: string, fallback: number): number {
  const raw = config[key];
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return fallback;
}

function readDecimalConfig(config: Record<string, unknown>, key: string, fallback: string): Decimal {
  const raw = config[key];
  try {
    if (typeof raw === 'string' || typeof raw === 'number') {
      const d = new Decimal(raw);
      if (d.isFinite() && d.gt(0)) return d;
    }
  } catch {
    // Fall back to default threshold safely.
  }
  return new Decimal(fallback);
}

export function evaluateAutomationRule(
  rule: AutomationRuleDef,
  snapshot: AutomationSnapshot,
  todayYmd: string,
): AutomationCandidate[] {
  if (!rule.isEnabled) return [];

  const candidates: AutomationCandidate[] = [];

  if (rule.triggerType === 'large_expense') {
    const threshold = readDecimalConfig(rule.config, 'threshold', '5000');
    const currencyFilter =
      typeof rule.config.currency === 'string' && rule.config.currency.trim().length === 3
        ? rule.config.currency.trim().toUpperCase()
        : null;

    for (const tx of snapshot.recentExpenses) {
      if (currencyFilter && tx.currency.toUpperCase() !== currencyFilter) continue;
      let amount: Decimal;
      try {
        amount = new Decimal(tx.amount);
      } catch {
        continue;
      }
      if (amount.gte(threshold)) {
        const label = tx.description || tx.categoryName || 'Expense';
        const formatted = `${tx.currency} ${amount.toFixed(2)}`;
        candidates.push({
          ruleId: rule.id,
          dedupeKey: `tx:${tx.id}`,
          actionType: rule.actionType,
          title: `Review large expense: ${formatted}`,
          body: `${label} (${tx.txDate}) exceeded your ${tx.currency} ${threshold.toFixed(2)} rule threshold.`,
          href: `/finance/transactions/${tx.id}`,
          dueDate: todayYmd,
          summary: `Triggered on ${label} (${formatted})`,
        });
      }
    }
    return candidates;
  }

  if (rule.triggerType === 'budget_threshold') {
    const thresholdPct = readNumberConfig(rule.config, 'thresholdPct', 80);
    for (const budget of snapshot.budgets) {
      let limit: Decimal;
      let spent: Decimal;
      try {
        limit = new Decimal(budget.limitAmount);
        spent = new Decimal(budget.spentAmount);
      } catch {
        continue;
      }
      if (limit.lte(0)) continue;
      const pct = spent.div(limit).mul(100);
      if (pct.gte(thresholdPct)) {
        const roundedPct = pct.toDecimalPlaces(0, Decimal.ROUND_HALF_EVEN).toString();
        candidates.push({
          ruleId: rule.id,
          dedupeKey: `budget:${budget.id}:${budget.periodKey}:${thresholdPct}`,
          actionType: rule.actionType,
          title: `Budget alert: ${budget.name} at ${roundedPct}%`,
          body: `You have spent ${budget.currency} ${spent.toFixed(2)} of ${budget.currency} ${limit.toFixed(2)} in ${budget.name}.`,
          href: `/finance/budgets/${budget.id}`,
          dueDate: todayYmd,
          summary: `${budget.name} reached ${roundedPct}% (${budget.periodKey})`,
        });
      }
    }
    return candidates;
  }

  if (rule.triggerType === 'missed_habit_nudge') {
    const missedDays = Math.max(1, Math.floor(readNumberConfig(rule.config, 'missedDays', 3)));
    const weekBucket = todayYmd.slice(0, 7); // gentle max once per month-week bucket
    const dayBucket = `${weekBucket}-w${Math.ceil(Number(todayYmd.slice(8, 10)) / 7)}`;

    for (const habit of snapshot.habits) {
      if (habit.consecutiveMissedDays >= missedDays) {
        candidates.push({
          ruleId: rule.id,
          dedupeKey: `habit:${habit.id}:${dayBucket}`,
          actionType: rule.actionType,
          title: `Gentle restart: ${habit.name}`,
          body: `It has been ${habit.consecutiveMissedDays} days since your last check-in on "${habit.name}". A small 2-minute step today is plenty to rebuild momentum.`,
          href: `/growth/habits/${habit.id}`,
          dueDate: todayYmd,
          summary: `Gentle nudge for ${habit.name} (${habit.consecutiveMissedDays}d gap)`,
        });
      }
    }
    return candidates;
  }

  if (rule.triggerType === 'certification_expiring') {
    const daysAhead = Math.max(1, Math.floor(readNumberConfig(rule.config, 'daysAhead', 30)));
    for (const cert of snapshot.certifications) {
      if (cert.daysUntilExpiry >= 0 && cert.daysUntilExpiry <= daysAhead) {
        candidates.push({
          ruleId: rule.id,
          dedupeKey: `cert:${cert.id}:${cert.expiresOn}`,
          actionType: rule.actionType,
          title: `Renew certification: ${cert.name}`,
          body: `${cert.name} (${cert.issuer}) expires on ${cert.expiresOn} (${cert.daysUntilExpiry} days remaining).`,
          href: '/career/certifications',
          dueDate: cert.expiresOn,
          summary: `${cert.name} expires in ${cert.daysUntilExpiry}d`,
        });
      }
    }
    return candidates;
  }

  if (rule.triggerType === 'upcoming_bill_task') {
    const daysAhead = Math.max(1, Math.floor(readNumberConfig(rule.config, 'daysAhead', 3)));
    for (const bill of snapshot.recurringBills) {
      if (bill.daysUntilDue >= 0 && bill.daysUntilDue <= daysAhead) {
        let amountStr = bill.amount;
        try {
          amountStr = new Decimal(bill.amount).toFixed(2);
        } catch {
          // Keep original string if unparseable
        }
        candidates.push({
          ruleId: rule.id,
          dedupeKey: `bill:${bill.id}:${bill.nextRunDate}`,
          actionType: rule.actionType,
          title: `Pay recurring bill: ${bill.description}`,
          body: `Upcoming ${bill.currency} ${amountStr} bill scheduled for ${bill.nextRunDate}.`,
          href: '/finance/recurring',
          dueDate: bill.nextRunDate,
          summary: `${bill.description} due ${bill.nextRunDate}`,
        });
      }
    }
  }

  return candidates;
}
