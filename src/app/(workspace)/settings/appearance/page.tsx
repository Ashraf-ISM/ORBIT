import type { Metadata } from 'next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AppearanceForm } from '@/features/settings/components/appearance-form';
import { requireWorkspaceContext } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Appearance Settings',
};

export default async function SettingsAppearancePage() {
  const ctx = await requireWorkspaceContext();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Appearance</CardTitle>
        <CardDescription>
          Choose light mode, dark mode, or follow your operating system automatically.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AppearanceForm initialTheme={ctx.settings.theme} />
      </CardContent>
    </Card>
  );
}
