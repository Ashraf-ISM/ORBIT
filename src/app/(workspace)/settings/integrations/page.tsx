import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { getIntegrationsWorkspaceData } from '@/features/integrations/server/queries';
import { IntegrationsClient } from '@/features/integrations/components/integrations-client';

export const metadata: Metadata = {
  title: 'Integrations & FX — Settings',
};

export default async function SettingsIntegrationsPage() {
  const ctx = await requireWorkspaceContext();
  const data = await getIntegrationsWorkspaceData();
  const today = todayLocal(ctx.profile.timezone || 'Asia/Kolkata');

  return (
    <IntegrationsClient
      calendarFeed={data.calendarFeed}
      fxRates={data.fxRates}
      defaultCurrency={ctx.profile.default_currency}
      todayYmd={today}
      googleOAuthEnabled={data.googleOAuthEnabled}
      stripeConfigured={data.stripeConfigured}
    />
  );
}
