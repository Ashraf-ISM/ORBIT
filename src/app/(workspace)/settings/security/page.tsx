import type { Metadata } from 'next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { SecurityForm } from '@/features/settings/components/security-form';
import { requireWorkspaceContext } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Security Settings',
};

export default async function SettingsSecurityPage() {
  await requireWorkspaceContext();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Password &amp; Sessions</CardTitle>
        <CardDescription>
          ORBIT uses server-only <code>httpOnly</code> session cookies. Changing your password
          revokes all other active sessions.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SecurityForm />
      </CardContent>
    </Card>
  );
}
