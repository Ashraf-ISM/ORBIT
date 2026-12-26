import type { Metadata } from 'next';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { todayLocal } from '@/lib/dates';
import { listCertifications } from '@/features/career/server/queries';
import { CertificationsClient } from '@/features/career/components/certifications-client';

export const metadata: Metadata = {
  title: 'Certifications — Career',
};

export default async function CareerCertificationsPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const { items, availableDocuments } = await listCertifications(today);

  return (
    <CertificationsClient
      items={items}
      availableDocuments={availableDocuments}
      todayLocal={today}
    />
  );
}
