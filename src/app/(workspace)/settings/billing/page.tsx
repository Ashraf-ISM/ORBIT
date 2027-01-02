import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { getBillingWorkspaceData } from '@/features/billing/server/queries';
import { isCurrentUserAdmin } from '@/features/billing/server/admin-access';
import { BillingSettingsClient } from '@/features/billing/components/billing-settings-client';

export const metadata: Metadata = {
  title: 'Billing & Subscription — Settings',
};

export default async function SettingsBillingPage() {
  const ctx = await requireWorkspaceContext();
  const data = await getBillingWorkspaceData();
  const isOwnerAdmin = isCurrentUserAdmin(ctx.user.email);

  return (
    <BillingSettingsClient
      userEmail={ctx.user.email}
      userName={ctx.profile.display_name}
      isOwnerAdmin={isOwnerAdmin}
      razorpayConfigured={data.razorpayConfigured}
      effectivePlanId={data.entitlements.planId}
      effectiveStatus={data.entitlements.status}
      plans={data.plans}
      currentSubscription={data.currentSubscription}
      payments={data.payments}
      usage={data.usage}
      overQuota={data.overQuota}
    />
  );
}
