import type { Metadata } from 'next';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ProfileForm } from '@/features/settings/components/profile-form';
import { requireWorkspaceContext } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Profile Settings',
};

export default async function SettingsProfilePage() {
  const ctx = await requireWorkspaceContext();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile &amp; Regional Preferences</CardTitle>
        <CardDescription>
          Your time zone controls &ldquo;today&rdquo; across planner, habits, and finance dates.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ProfileForm
          initial={{
            displayName: ctx.profile.display_name,
            email: ctx.user.email,
            timezone: ctx.profile.timezone,
            defaultCurrency: ctx.profile.default_currency,
            locale: ctx.profile.locale,
            weekStart: ctx.profile.week_start,
          }}
        />
      </CardContent>
    </Card>
  );
}
