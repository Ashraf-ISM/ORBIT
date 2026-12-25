'use client';

import * as React from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/shared/password-input';
import { updatePasswordAction } from '@/features/auth/server/actions';

export function SecurityForm() {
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

    setPassword('');
    toast.success('Password updated and other sessions revoked');
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="max-w-md space-y-4" noValidate>
      {error ? (
        <div role="alert" className="rounded-[10px] bg-danger-soft px-3.5 py-2.5 text-[0.8125rem] text-danger">
          {error}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="sec-new-pw" requiredIndicator>
          New password
        </Label>
        <p id="sec-new-pw-hint" className="text-[0.75rem] text-text-secondary">
          Minimum 10 characters. Updating your password signs out all other devices immediately.
        </p>
        <PasswordInput
          id="sec-new-pw"
          name="password"
          autoComplete="new-password"
          minLength={10}
          required
          aria-describedby="sec-new-pw-hint"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      <Button type="submit" isLoading={isPending} loadingLabel="Updating…">
        Change password
      </Button>
    </form>
  );
}
