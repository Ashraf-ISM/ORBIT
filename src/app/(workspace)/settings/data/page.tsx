import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UsageMeter } from '@/components/shared/usage-meter';
import { DeleteAccountForm } from '@/features/settings/components/delete-account-form';
import { DataExportClient } from '@/features/settings/components/data-export-client';
import { DeleteAiDataButton } from '@/features/settings/components/delete-ai-data-button';
import {
  getVaultStorageUsage,
  listExportJobs,
} from '@/features/vault/server/documents-queries';
import { formatBytes } from '@/features/vault/domain/files';
import { requireWorkspaceContext } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Data & Account Settings',
};

export default async function SettingsDataPage() {
  await requireWorkspaceContext();
  const [jobs, storageUsage] = await Promise.all([listExportJobs(), getVaultStorageUsage()]);

  const usedMb = Math.round((storageUsage.usedBytes / (1024 * 1024)) * 10) / 10;
  const quotaMb =
    storageUsage.quotaBytes !== null
      ? Math.round((storageUsage.quotaBytes / (1024 * 1024)) * 10) / 10
      : null;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Vault Storage Usage</CardTitle>
            <Link
              href="/vault/documents"
              className="text-[0.8125rem] font-medium text-primary hover:underline"
            >
              Manage documents →
            </Link>
          </div>
          <CardDescription>
            {storageUsage.readyCount} private file{storageUsage.readyCount === 1 ? '' : 's'} (
            {formatBytes(storageUsage.usedBytes)}
            {storageUsage.quotaBytes !== null ? ` of ${formatBytes(storageUsage.quotaBytes)}` : ''})
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UsageMeter label="Private Vault Storage" used={usedMb} limit={quotaMb} unit="MB" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Full Data Export</CardTitle>
          <CardDescription>
            Download a portable archive of all your ORBIT records via a 15-minute private signed
            link. Exports expire automatically after 24 hours.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DataExportClient jobs={jobs} serverNowIso={new Date().toISOString()} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Delete ORBIT AI Data</CardTitle>
          <CardDescription>
            Erase all AI conversations, messages, action proposals, AI insights, memories, and
            cached document summaries while keeping your underlying Vault documents and workspace
            records intact.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DeleteAiDataButton />
        </CardContent>
      </Card>

      <Card className="border-danger/40">
        <CardHeader>
          <CardTitle className="text-danger">Danger Zone — Delete Account</CardTitle>
          <CardDescription>
            Permanently erases your profile, settings, personal workspace records, and private
            storage objects. Requires password re-entry and explicit <code>DELETE</code>{' '}
            confirmation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DeleteAccountForm />
        </CardContent>
      </Card>
    </div>
  );
}
