'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Play, Plus, Power, Trash2, Zap } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/shared/empty-state';
import {
  AUTOMATION_TEMPLATES,
} from '@/features/automations/domain/engine';
import {
  createAutomationRuleAction,
  deleteAutomationRuleAction,
  runAutomationsNowAction,
  toggleAutomationRuleAction,
} from '@/features/automations/server/actions';
import type {
  AutomationRuleRow,
  AutomationRunRow,
} from '@/features/automations/server/queries';
import type { AutomationActionType, AutomationTriggerType } from '@/types/database';

export function AutomationsClient({
  rules,
  runs,
  defaultCurrency,
}: {
  rules: AutomationRuleRow[];
  runs: AutomationRunRow[];
  defaultCurrency: string;
}) {
  const router = useRouter();
  const [triggerType, setTriggerType] = React.useState<AutomationTriggerType>('large_expense');
  const [name, setName] = React.useState('Flag expenses over ₹5,000');
  const [actionType, setActionType] = React.useState<AutomationActionType>('create_notification');
  const [threshold, setThreshold] = React.useState('5000');
  const [currency, setCurrency] = React.useState(defaultCurrency || 'INR');
  const [thresholdPct, setThresholdPct] = React.useState('80');
  const [missedDays, setMissedDays] = React.useState('3');
  const [daysAhead, setDaysAhead] = React.useState('30');
  const [creating, setCreating] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const applyTemplate = (t: AutomationTriggerType) => {
    setTriggerType(t);
    const tpl = AUTOMATION_TEMPLATES.find((item) => item.triggerType === t);
    if (!tpl) return;
    setName(tpl.defaultName);
    setActionType(tpl.defaultActionType);
    if (t === 'certification_expiring') setDaysAhead('30');
    if (t === 'upcoming_bill_task') setDaysAhead('3');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    const res = await createAutomationRuleAction({
      name,
      triggerType,
      actionType,
      threshold,
      currency,
      thresholdPct: Number(thresholdPct) || 80,
      missedDays: Number(missedDays) || 3,
      daysAhead: Number(daysAhead) || 3,
    });
    setCreating(false);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Automation rule created.');
    router.refresh();
  };

  const handleRunNow = async () => {
    setRunning(true);
    const res = await runAutomationsNowAction({});
    setRunning(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(
      `Evaluated ${res.data.rulesEvaluated} rules: ${res.data.triggeredCount} triggered, ${res.data.skippedCount} already processed.`,
    );
    router.refresh();
  };

  const handleToggle = async (rule: AutomationRuleRow) => {
    setBusyId(rule.id);
    const res = await toggleAutomationRuleAction({ id: rule.id, isEnabled: !rule.is_enabled });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(rule.is_enabled ? 'Rule paused.' : 'Rule enabled.');
    router.refresh();
  };

  const handleDelete = async (ruleId: string) => {
    setBusyId(ruleId);
    const res = await deleteAutomationRuleAction({ id: ruleId });
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Rule deleted.');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-primary" aria-hidden="true" />
              Create Smart Automation Rule
            </CardTitle>
            <CardDescription>
              Connect your Finance, Planner, Growth, and Career data with idempotent rules that
              never create duplicate alerts or tasks.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handleRunNow()}
            isLoading={running}
            loadingLabel="Running…"
            disabled={rules.length === 0}
          >
            <Play className="h-4 w-4" aria-hidden="true" />
            Run Rules Now
          </Button>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="auto-trigger">Trigger template</Label>
                <Select
                  id="auto-trigger"
                  value={triggerType}
                  onChange={(e) => applyTemplate(e.target.value as AutomationTriggerType)}
                >
                  {AUTOMATION_TEMPLATES.map((tpl) => (
                    <option key={tpl.triggerType} value={tpl.triggerType}>
                      {tpl.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="auto-action">Action</Label>
                <Select
                  id="auto-action"
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value as AutomationActionType)}
                >
                  <option value="create_notification">Create in-app notification</option>
                  <option value="create_task">Create Planner task</option>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="auto-name" requiredIndicator>
                  Rule name
                </Label>
                <Input
                  id="auto-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              {triggerType === 'large_expense' ? (
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="auto-threshold">Threshold</Label>
                    <Input
                      id="auto-threshold"
                      type="number"
                      min="1"
                      step="any"
                      value={threshold}
                      onChange={(e) => setThreshold(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="auto-currency">Currency</Label>
                    <Input
                      id="auto-currency"
                      maxLength={3}
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    />
                  </div>
                </div>
              ) : triggerType === 'budget_threshold' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="auto-pct">Alert at (%)</Label>
                  <Input
                    id="auto-pct"
                    type="number"
                    min="10"
                    max="200"
                    value={thresholdPct}
                    onChange={(e) => setThresholdPct(e.target.value)}
                  />
                </div>
              ) : triggerType === 'missed_habit_nudge' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="auto-missed">Missed days</Label>
                  <Input
                    id="auto-missed"
                    type="number"
                    min="1"
                    max="30"
                    value={missedDays}
                    onChange={(e) => setMissedDays(e.target.value)}
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label htmlFor="auto-days">Days ahead</Label>
                  <Input
                    id="auto-days"
                    type="number"
                    min="1"
                    max="90"
                    value={daysAhead}
                    onChange={(e) => setDaysAhead(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end">
              <Button type="submit" isLoading={creating} loadingLabel="Creating…">
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Rule
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Active Rules ({rules.length})</CardTitle>
          <CardDescription>Toggle rules on or off anytime without losing run history.</CardDescription>
        </CardHeader>
        <CardContent>
          {rules.length === 0 ? (
            <EmptyState
              title="No automation rules yet"
              description="Add a rule above to automate expense alerts, budget warnings, gentle habit nudges, or bill checklists."
              icon={<Zap className="h-5 w-5" />}
            />
          ) : (
            <ul className="divide-y divide-border">
              {rules.map((rule) => (
                <li
                  key={rule.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-text-primary">{rule.name}</span>
                      <Badge variant={rule.is_enabled ? 'success' : 'default'}>
                        {rule.is_enabled ? 'Active' : 'Paused'}
                      </Badge>
                      <Badge variant="primary">
                        {rule.action_type === 'create_task' ? 'Task' : 'Notification'}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-text-secondary">
                      Trigger: {rule.trigger_type.replace(/_/g, ' ')}
                      {rule.last_run_at
                        ? ` · Last evaluated ${new Date(rule.last_run_at).toLocaleString()}`
                        : ' · Not yet run'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={busyId === rule.id}
                      onClick={() => void handleToggle(rule)}
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      {rule.is_enabled ? 'Pause' : 'Enable'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${rule.name}`}
                      disabled={busyId === rule.id}
                      onClick={() => void handleDelete(rule.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {runs.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Recent Execution History</CardTitle>
            <CardDescription>Auditable, idempotent log of triggered automation events.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border text-sm">
              {runs.slice(0, 15).map((run) => (
                <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-medium text-text-primary">{run.summary || run.dedupe_key}</p>
                    <p className="text-xs text-text-tertiary">
                      {new Date(run.created_at).toLocaleString()} · {run.created_entity_type ?? 'none'}
                    </p>
                  </div>
                  <Badge variant={run.status === 'triggered' ? 'success' : 'warning'}>
                    {run.status}
                  </Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
