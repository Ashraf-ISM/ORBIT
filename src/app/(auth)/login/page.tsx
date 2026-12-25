import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { LoginForm } from '@/features/auth/components/login-form';
import { sanitizeNextPath } from '@/lib/auth/redirects';

export const metadata: Metadata = {
  title: 'Sign in',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string; deleted?: string }>;
}) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next, '/dashboard');

  let notice: string | undefined;
  if (params.deleted === '1') {
    notice = 'Your account and personal workspace data have been permanently deleted.';
  } else if (params.error === 'invalid_or_expired_link') {
    notice = 'That verification or reset link is invalid or expired. Please request a new one.';
  } else if (params.error === 'oauth_failed') {
    notice = 'Could not complete sign-in. Please try again.';
  }

  return (
    <Card>
      <CardHeader>
        <h1 className="text-[1.5rem] font-semibold tracking-tight text-text-primary">
          Sign in to ORBIT
        </h1>
        <CardDescription>Access your personal operating system.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <LoginForm nextPath={nextPath} notice={notice} />
        <p className="text-center text-[0.8125rem] text-text-secondary">
          New to ORBIT?{' '}
          <Link href="/signup" className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
