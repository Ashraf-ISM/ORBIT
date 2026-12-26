'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { AI_SCOPE_CATALOG } from '@/features/ai/domain/scopes';
import { AI_DISCLAIMER_FOOTER } from '@/features/ai/domain/safety';
import { grantAiConsentAction } from '@/features/ai/server/actions';

export interface InitialScopePrefs {
  aiAccessFinance: boolean;
  aiAccessPlanner: boolean;
  aiAccessGrowth: boolean;
  aiAccessCareer: boolean;
  aiAccessNotes: boolean;
  aiAccessDocuments: boolean;
  aiAccessJournal: boolean;
  aiHistoryEnabled: boolean;
}

const KEY_MAP = {
  ai_access_finance: 'aiAccessFinance',
  ai_access_planner: 'aiAccessPlanner',
  ai_access_growth: 'aiAccessGrowth',
  ai_access_career: 'aiAccessCareer',
  ai_access_notes: 'aiAccessNotes',
  ai_access_documents: 'aiAccessDocuments',
  ai_access_journal: 'aiAccessJournal',
} as const;

export function AiConsentGate({
  initial,
  onGranted,
}: {
  initial: InitialScopePrefs;
  onGranted?: () => void;
}) {
  const router = useRouter();
  const [prefs, setPrefs] = React.useState<InitialScopePrefs>(initial);
  const [saving, setSaving] = React.useState(false);

  const handleGrant = async () => {
    setSaving(true);
    const res = await grantAiConsentAction(prefs);
    setSaving(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('ORBIT AI consent and scopes saved (logged to audit trail).');
    onGranted?.();
    router.refresh();
  };

  return (
    <Card className="mx-auto max-w-2xl">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-accent-ai" aria-hidden="true" />
          <CardTitle>Enable ORBIT AI &amp; Choose Your Privacy Scopes</CardTitle>
        </div>
        <CardDescription>
          Nothing is ever sent to an AI model before you grant consent. Choose which ORBIT modules
          the assistant can read or draft records for — you can change or revoke any scope anytime
          in Settings → Privacy &amp; AI.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="divide-y divide-border rounded-[12px] border border-border bg-surface-sunken/30 px-4">
          {AI_SCOPE_CATALOG.map((item) => {
            const propKey = KEY_MAP[item.settingKey];
            return (
              <div key={item.scope} className="flex items-start justify-between gap-3 py-3.5">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-text-primary">{item.label}</span>
                    {item.sensitive ? <Badge variant="warning">Sensitive · Off by default</Badge> : null}
                  </div>
                  <p className="text-xs text-text-secondary">{item.description}</p>
                </div>
                <Switch
                  id={`consent-scope-${item.scope}`}
                  checked={prefs[propKey]}
                  onCheckedChange={(checked) =>
                    setPrefs((p) => ({ ...p, [propKey]: checked }))
                  }
                  label=""
                />
              </div>
            );
          })}

          <div className="flex items-start justify-between gap-3 py-3.5">
            <div className="min-w-0 flex-1 space-y-0.5">
              <span className="text-sm font-medium text-text-primary">
                Save AI conversation history
              </span>
              <p className="text-xs text-text-secondary">
                When turned off, messages stay ephemeral in your browser session and are never
                stored in PostgreSQL.
              </p>
            </div>
            <Switch
              id="consent-history"
              checked={prefs.aiHistoryEnabled}
              onCheckedChange={(checked) =>
                setPrefs((p) => ({ ...p, aiHistoryEnabled: checked }))
              }
              label=""
            />
          </div>
        </div>

        <div className="flex items-start gap-2.5 rounded-[10px] border border-border bg-surface-sunken p-3 text-xs text-text-secondary">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium text-text-primary">Human-in-the-loop safety guarantee</p>
            <p>
              ORBIT AI never executes raw SQL and never saves transactions, tasks, events, notes, or
              budget edits without displaying a preview card and waiting for your click on{' '}
              <strong>Confirm &amp; Save</strong>.
            </p>
            <p className="text-text-tertiary">{AI_DISCLAIMER_FOOTER}</p>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="button" variant="ai" disabled={saving} onClick={() => void handleGrant()}>
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Saving consent…' : 'Grant Consent & Enable ORBIT AI'}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
