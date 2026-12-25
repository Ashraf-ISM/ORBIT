'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { acceptConsentsAction } from '@/features/auth/server/actions';

/**
 * Mandatory server-backed consent gate (ADR-05) for OAuth signups or updated policy versions.
 */
export function ConsentForm() {
  const router = useRouter();
  const [ageConfirmed, setAgeConfirmed] = React.useState(false);
  const [acceptTerms, setAcceptTerms] = React.useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, setIsPending] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setIsPending(true);
    const res = await acceptConsentsAction({ ageConfirmed, acceptTerms, acceptPrivacy });
    setIsPending(false);

    if (!res.ok) {
      setError(res.error.message);
      return;
    }

    toast.success('Consents saved');
    router.push('/onboarding');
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

      <fieldset className="space-y-3 rounded-[12px] border border-border bg-surface-sunken/50 p-4">
        <legend className="px-1 text-[0.75rem] font-medium text-text-secondary">
          Required before entering your workspace
        </legend>

        <div className="flex items-start gap-2.5">
          <input
            id="consent-age"
            type="checkbox"
            checked={ageConfirmed}
            onChange={(e) => setAgeConfirmed(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded"
            required
          />
          <label htmlFor="consent-age" className="text-[0.875rem] text-text-primary cursor-pointer">
            I confirm that I am <strong>18 years of age or older</strong>.
          </label>
        </div>

        <div className="flex items-start gap-2.5">
          <input
            id="consent-terms"
            type="checkbox"
            checked={acceptTerms}
            onChange={(e) => setAcceptTerms(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded"
            required
          />
          <label htmlFor="consent-terms" className="text-[0.875rem] text-text-primary cursor-pointer">
            I accept the{' '}
            <Link href="/terms" className="font-medium text-primary underline">
              Terms of Service
            </Link>
            .
          </label>
        </div>

        <div className="flex items-start gap-2.5">
          <input
            id="consent-privacy"
            type="checkbox"
            checked={acceptPrivacy}
            onChange={(e) => setAcceptPrivacy(e.target.checked)}
            className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded"
            required
          />
          <label htmlFor="consent-privacy" className="text-[0.875rem] text-text-primary cursor-pointer">
            I consent to personal data processing described in the{' '}
            <Link href="/privacy" className="font-medium text-primary underline">
              Privacy Policy
            </Link>
            .
          </label>
        </div>
      </fieldset>

      <Button type="submit" className="w-full" size="lg" isLoading={isPending} loadingLabel="Saving…">
        Continue to ORBIT
      </Button>
    </form>
  );
}
