import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { ConsentForm } from '@/features/auth/components/consent-form';
import { requireWorkspaceContext } from '@/lib/auth/session';

export const metadata: Metadata = {
  title: 'Confirm Consents',
};

export default async function ConsentGatePage() {
  const ctx = await requireWorkspaceContext({ allowMissingConsent: true });

  if (ctx.consentsComplete) {
    redirect(ctx.profile.onboarding_completed_at ? '/dashboard' : '/onboarding');
  }

  return (
    <Card className="mx-auto w-full max-w-lg">
      <CardHeader>
        <h1 className="text-[1.5rem] font-semibold tracking-tight text-text-primary">
          Confirm eligibility &amp; consents
        </h1>
        <CardDescription>
          Before opening your workspace, please confirm you are 18 or older and review ORBIT&apos;s
          Terms of Service and Privacy Policy separately.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ConsentForm />
      </CardContent>
    </Card>
  );
}
