import type { Metadata } from 'next';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { ResetPasswordForm } from '@/features/auth/components/reset-password-form';

export const metadata: Metadata = {
  title: 'Set new password',
};

export default function ResetPasswordPage() {
  return (
    <Card>
      <CardHeader>
        <h1 className="text-[1.5rem] font-semibold tracking-tight text-text-primary">
          Choose a new password
        </h1>
        <CardDescription>All other active sessions will be signed out.</CardDescription>
      </CardHeader>
      <CardContent>
        <ResetPasswordForm />
      </CardContent>
    </Card>
  );
}
