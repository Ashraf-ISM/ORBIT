'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { updatePrivacySettingsAction } from '@/features/settings/server/actions';
import type { UpdatePrivacyInput } from '@/features/settings/schemas';

export function PrivacyForm({ initial }: { initial: UpdatePrivacyInput }) {
  const [state, setState] = React.useState<UpdatePrivacyInput>(initial);
  const [isPending, setIsPending] = React.useState(false);

  const toggle = (key: keyof UpdatePrivacyInput) => {
    setState((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsPending(true);
    const res = await updatePrivacySettingsAction(state);
    setIsPending(false);

    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Privacy settings saved and logged to your audit trail');
  };

  const rows: Array<{
    key: keyof UpdatePrivacyInput;
    title: string;
    description: string;
    badge?: string;
  }> = [
    {
      key: 'aiAccessFinance',
      title: 'Allow ORBIT AI to read Finance summaries',
      description: 'Required for spending summaries and natural-language transaction drafts (Phase 5).',
    },
    {
      key: 'aiAccessPlanner',
      title: 'Allow ORBIT AI to read Planner tasks & events',
      description: 'Used to help plan your week and draft schedules.',
    },
    {
      key: 'aiAccessGrowth',
      title: 'Allow ORBIT AI to read Habits & Goals',
      description: 'Used for supportive habit consistency reviews.',
    },
    {
      key: 'aiAccessCareer',
      title: 'Allow ORBIT AI to read Career skills & projects',
      description: 'Used to summarize project status and draft learning plans.',
    },
    {
      key: 'aiAccessNotes',
      title: 'Allow ORBIT AI to read Vault notes',
      description: 'Off by default. Enables AI note summarization and search.',
    },
    {
      key: 'aiAccessDocuments',
      title: 'Allow ORBIT AI to read Vault documents',
      description: 'Off by default. Enables AI document summarization and Q&A.',
    },
    {
      key: 'aiAccessJournal',
      title: 'Allow ORBIT AI to read private Journal entries',
      description: 'Strictly off by default. Journal entries are never sent to AI unless you opt in.',
      badge: 'Sensitive',
    },
    {
      key: 'aiHistoryEnabled',
      title: 'Save AI conversation history',
      description: 'When disabled, AI chat threads are not stored in the database.',
    },
    {
      key: 'hideJournalPreviews',
      title: 'Hide Journal titles on Dashboard',
      description: 'Keeps journal entry titles hidden when others glance at your screen.',
    },
    {
      key: 'includeJournalInSearch',
      title: 'Include Journal entries in global search',
      description: 'Off by default so private reflections never appear in quick search unexpectedly.',
    },
    {
      key: 'analyticsConsent',
      title: 'Share anonymous product usage analytics',
      description: 'Opt-in only. Personal records, amounts, notes, and journal text are never included.',
    },
  ];

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      <div className="divide-y divide-border/70 rounded-[14px] border border-border bg-surface">
        {rows.map((row) => {
          const titleId = `priv-${row.key}-title`;
          const descId = `priv-${row.key}-desc`;
          return (
            <div key={row.key} className="flex items-center justify-between gap-4 p-4">
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-2">
                  <span id={titleId} className="text-[0.875rem] font-medium text-text-primary">
                    {row.title}
                  </span>
                  {row.badge ? <Badge variant="warning">{row.badge}</Badge> : null}
                </div>
                <p id={descId} className="text-[0.8125rem] text-text-secondary">
                  {row.description}
                </p>
              </div>
              <Switch
                checked={state[row.key]}
                onCheckedChange={() => toggle(row.key)}
                aria-labelledby={titleId}
                aria-describedby={descId}
              />
            </div>
          );
        })}
      </div>

      <div className="flex justify-end">
        <Button type="submit" isLoading={isPending} loadingLabel="Saving…">
          Save privacy preferences
        </Button>
      </div>
    </form>
  );
}
