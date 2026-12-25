'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/shared/password-input';
import { updatePasswordAction } from '@/features/auth/server/actions';

export function ResetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, setIsPending] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setIsPending(true);
    const res = await updatePasswordAction({ password });
    setIsPending(false);

    if (!res.ok) {
      setError(res.error.message);
      return;
    }

    toast.success('Password updated. Other sessions have been signed out.');
    router.push('/dashboard');
    router.refresh();
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[0.8125rem] text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="reset-password" requiredIndicator>
          New password
        </Label>
        <p id="reset-password-hint" className="text-[0.75rem] text-text-secondary">
          At least 10 characters. Changing your password signs out all other devices.
        </p>
        <PasswordInput
          id="reset-password"
          name="password"
          autoComplete="new-password"
          minLength={10}
          required
          aria-describedby="reset-password-hint"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      <Button type="submit" className="w-full" size="lg" isLoading={isPending} loadingLabel="Updating…">
        Update password
      </Button>
    </form>
  );
}
