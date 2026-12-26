import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getAutomationsWorkspaceData } from '@/features/automations/server/queries';
import { AutomationsClient } from '@/features/automations/components/automations-client';
import { PlanGate } from '@/components/shared/permission-state';

export const metadata: Metadata = {
  title: 'Automations — Settings',
};

export default async function SettingsAutomationsPage() {
  const ctx = await requireWorkspaceContext();
  const data = await getAutomationsWorkspaceData();

  return (
    <PlanGate
      allowed={data.hasAccess}
      featureName="Smart Automations (Pro)"
      description="Create personal IF-THEN rules connecting Finance, Planner, Growth, and Career — including expense alerts, budget warnings, gentle habit nudges, and bill checklists."
    >
      <AutomationsClient
        rules={data.rules}
        runs={data.runs}
        defaultCurrency={ctx.profile.default_currency}
      />
    </PlanGate>
  );
}
