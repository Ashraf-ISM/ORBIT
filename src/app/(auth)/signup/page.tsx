import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { SignUpForm } from '@/features/auth/components/signup-form';

export const metadata: Metadata = {
  title: 'Create account',
};

export default function SignUpPage() {
  return (
    <Card>
      <CardHeader>
        <h1 className="text-[1.5rem] font-semibold tracking-tight text-text-primary">
          Create your ORBIT account
        </h1>
        <CardDescription>Private by default. Email verification is required.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <SignUpForm />
        <p className="text-center text-[0.8125rem] text-text-secondary">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
