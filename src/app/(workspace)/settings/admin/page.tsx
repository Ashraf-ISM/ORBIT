import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { isCurrentUserAdmin } from '@/features/billing/server/admin-access';
import { listManualPlanGrants } from '@/features/billing/server/admin-grants';
import { AdminGrantsClient } from '@/features/billing/components/admin-grants-client';

export const metadata: Metadata = {
  title: 'Owner Plan Grants — Settings',
};

export default async function SettingsAdminPage() {
  const ctx = await requireWorkspaceContext();

  // Fail-closed: non-admins receive 404 without discovering the owner surface.
  if (!isCurrentUserAdmin(ctx.user.email)) {
    notFound();
  }

  const { adminClientReady, grants } = await listManualPlanGrants(ctx.user.email);

  return (
    <AdminGrantsClient
      ownerEmail={ctx.user.email}
      adminClientReady={adminClientReady}
      grants={grants}
    />
  );
}

