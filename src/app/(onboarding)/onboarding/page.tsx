import type { Metadata } from 'next';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { OnboardingForm } from '@/features/auth/components/onboarding-form';
import { requireWorkspaceContext } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Welcome to ORBIT',
};

export default async function OnboardingPage() {
  const ctx = await requireWorkspaceContext();

  return (
    <Card>
      <CardHeader>
        <h1 className="text-[1.5rem] font-semibold tracking-tight text-text-primary">
          Set up your workspace
        </h1>
        <CardDescription>
          Confirm your regional defaults and pick which modules you want front and center.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <OnboardingForm
          initialName={ctx.profile.display_name}
          initialTimezone={ctx.profile.timezone}
          initialCurrency={ctx.profile.default_currency}
        />
      </CardContent>
    </Card>
  );
}
