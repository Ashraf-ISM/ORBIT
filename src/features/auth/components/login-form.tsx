'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/shared/password-input';
import { signInAction, signInWithGoogleAction } from '@/features/auth/server/actions';

export function LoginForm({ nextPath, notice }: { nextPath?: string; notice?: string }) {
  const router = useRouter();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isPending, setIsPending] = React.useState(false);
  const [googlePending, setGooglePending] = React.useState(false);
  const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_OAUTH_ENABLED === 'true';

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setGooglePending(true);
    const res = await signInWithGoogleAction(nextPath);
    setGooglePending(false);
    if (!res.ok) {
      setFormError(res.error.message);
      return;
    }
    window.location.href = res.data.url;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setIsPending(true);

    const res = await signInAction({ email, password, next: nextPath });
    setIsPending(false);

    if (!res.ok) {
      setFormError(res.error.message);
      return;
    }

    toast.success('Signed in to ORBIT');
    router.push(res.data.redirectTo);
    router.refresh();
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
      {notice ? (
        <div
          role="status"
          className="rounded-[10px] border border-info/30 bg-info-soft px-3.5 py-2.5 text-[0.8125rem] text-text-primary"
        >
          {notice}
        </div>
      ) : null}

      {formError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[0.8125rem] text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="login-email" requiredIndicator>
          Email
        </Label>
        <Input
          id="login-email"
          name="email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          enterKeyHint="next"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (formError) setFormError(null);
          }}
          placeholder="you@example.com"
        />
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="login-password" requiredIndicator>
            Password
          </Label>
          <Link
            href="/forgot-password"
            className="text-[0.8125rem] font-medium text-primary hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <PasswordInput
          id="login-password"
          name="password"
          autoComplete="current-password"
          enterKeyHint="done"
          required
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (formError) setFormError(null);
          }}
        />
      </div>

      <Button type="submit" className="w-full" size="lg" isLoading={isPending} loadingLabel="Signing in…">
        Sign in
      </Button>

      {googleEnabled ? (
        <div className="space-y-3 pt-1">
          <div className="relative flex items-center justify-center text-xs text-text-tertiary">
            <span className="h-px flex-1 bg-border" />
            <span className="px-3">or</span>
            <span className="h-px flex-1 bg-border" />
          </div>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="w-full"
            isLoading={googlePending}
            loadingLabel="Connecting to Google…"
            onClick={() => void handleGoogleSignIn()}
          >
            Continue with Google
          </Button>
        </div>
      ) : null}
    </form>
  );
}
