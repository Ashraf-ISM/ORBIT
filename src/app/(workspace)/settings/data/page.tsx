import type { Metadata } from 'next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DeleteAccountForm } from '@/features/settings/components/delete-account-form';
import { requireWorkspaceContext } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Data & Account Settings',
};

export default async function SettingsDataPage() {
  await requireWorkspaceContext();

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Full Data Export</CardTitle>
            <Badge variant="default">Phase 4</Badge>
          </div>
          <CardDescription>
            Export all personal records as JSON plus original Vault documents via a 15-minute
            private signed download link.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-[0.875rem] text-text-secondary">
            Data export activates in Phase 4 once Vault documents, notes, finance, and journal
            modules are live.
          </p>
        </CardContent>
      </Card>

      <Card className="border-danger/40">
        <CardHeader>
          <CardTitle className="text-danger">Danger Zone — Delete Account</CardTitle>
          <CardDescription>
            Permanently erases your profile, settings, and personal workspace records. Requires
            password re-entry and explicit <code>DELETE</code> confirmation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DeleteAccountForm />
        </CardContent>
      </Card>
    </div>
  );
}
