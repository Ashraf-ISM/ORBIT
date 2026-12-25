import type { Metadata } from 'next';
import Link from 'next/link';
import { MailCheck } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Verify your email',
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;

  return (
    <Card>
      <CardContent className="flex flex-col items-center py-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary-soft text-primary">
          <MailCheck className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-[1.375rem] font-semibold text-text-primary">
          Verify your email address
        </h1>
        <p className="mt-2 text-[0.875rem] text-text-secondary">
          We sent a verification link{email ? ` to ${email}` : ''}. Open the link in your inbox to
          activate your account and enter ORBIT.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex min-h-10 items-center justify-center rounded-[10px] border border-border bg-surface px-4 text-[0.875rem] font-medium text-text-primary hover:bg-surface-sunken"
        >
          Back to sign in
        </Link>
      </CardContent>
    </Card>
  );
}
