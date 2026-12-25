'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { PasswordInput } from '@/components/shared/password-input';
import { deleteAccountAction } from '@/features/settings/server/actions';

export function DeleteAccountForm() {
  const router = useRouter();
  const [password, setPassword] = React.useState('');
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, setIsPending] = React.useState(false);

  const handleOpenDialog = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!password) {
      setError('Enter your current password before requesting account deletion.');
      return;
    }
    setDialogOpen(true);
  };

  const handleConfirmDelete = async () => {
    setIsPending(true);
    setError(null);
    const res = await deleteAccountAction({ password, confirmation: 'DELETE' });
    setIsPending(false);

    if (!res.ok) {
      setDialogOpen(false);
      setError(res.error.message);
      return;
    }

    setDialogOpen(false);
    toast.success('Your account and personal data have been permanently deleted.');
    router.push('/login?deleted=1');
    router.refresh();
  };

  return (
    <>
      <form onSubmit={handleOpenDialog} className="max-w-md space-y-4" noValidate>
        {error ? (
          <div role="alert" className="rounded-[10px] bg-danger-soft px-3.5 py-2.5 text-[0.8125rem] text-danger">
            {error}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <Label htmlFor="del-password" requiredIndicator>
            Confirm your current password
          </Label>
          <PasswordInput
            id="del-password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        <Button type="submit" variant="destructive">
          Delete my account permanently
        </Button>
      </form>

      <ConfirmDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Permanently delete your ORBIT account?"
        description="This action permanently erases your profile, settings, and personal workspace records. Any anonymized payment records required for tax accounting remain separated from your personal identity (ADR-04). This cannot be undone."
        confirmLabel="Permanently delete account"
        cancelLabel="Keep my account"
        destructive
        confirmTextRequired="DELETE"
        isLoading={isPending}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
