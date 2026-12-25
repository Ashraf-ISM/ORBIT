'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/shared/password-input';
import { signUpAction } from '@/features/auth/server/actions';

export function SignUpForm() {
  const router = useRouter();
  const [displayName, setDisplayName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [ageConfirmed, setAgeConfirmed] = React.useState(false);
  const [acceptTerms, setAcceptTerms] = React.useState(false);
  const [acceptPrivacy, setAcceptPrivacy] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isPending, setIsPending] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});
    setIsPending(true);

    const res = await signUpAction({
      displayName,
      email,
      password,
      ageConfirmed,
      acceptTerms,
      acceptPrivacy,
    });
    setIsPending(false);

    if (!res.ok) {
      setFormError(res.error.message);
      if (res.error.fieldErrors) setFieldErrors(res.error.fieldErrors);
      return;
    }

    router.push(`/verify-email?email=${encodeURIComponent(res.data.email)}`);
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4" noValidate>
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
        <Label htmlFor="signup-name" requiredIndicator>
          Full name
        </Label>
        <Input
          id="signup-name"
          name="displayName"
          autoComplete="name"
          enterKeyHint="next"
          required
          aria-invalid={Boolean(fieldErrors.displayName?.length)}
          aria-describedby={fieldErrors.displayName ? 'signup-name-err' : undefined}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          placeholder="Riya Sharma"
        />
        {fieldErrors.displayName?.[0] ? (
          <p id="signup-name-err" className="text-[0.8125rem] text-danger">
            {fieldErrors.displayName[0]}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signup-email" requiredIndicator>
          Email
        </Label>
        <Input
          id="signup-email"
          name="email"
          type="email"
          autoComplete="username"
          spellCheck={false}
          enterKeyHint="next"
          required
          aria-invalid={Boolean(fieldErrors.email?.length)}
          aria-describedby={fieldErrors.email ? 'signup-email-err' : undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="riya@example.com"
        />
        {fieldErrors.email?.[0] ? (
          <p id="signup-email-err" className="text-[0.8125rem] text-danger">
            {fieldErrors.email[0]}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="signup-password" requiredIndicator>
          Password
        </Label>
        <p id="signup-password-hint" className="text-[0.75rem] text-text-secondary">
          Use at least 10 characters. Password managers and pasting are supported.
        </p>
        <PasswordInput
          id="signup-password"
          name="password"
          autoComplete="new-password"
          enterKeyHint="done"
          minLength={10}
          required
          aria-invalid={Boolean(fieldErrors.password?.length)}
          aria-describedby={
            fieldErrors.password
              ? 'signup-password-hint signup-password-err'
              : 'signup-password-hint'
          }
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {fieldErrors.password?.[0] ? (
          <p id="signup-password-err" className="text-[0.8125rem] text-danger">
            {fieldErrors.password[0]}
          </p>
        ) : null}
      </div>

      {/* ADR-05: Separate explicit consent checkboxes */}
      <fieldset className="space-y-3 rounded-[12px] border border-border bg-surface-sunken/50 p-3.5">
        <legend className="px-1 text-[0.75rem] font-medium text-text-secondary">
          Eligibility &amp; Legal Consents
        </legend>

        <div className="space-y-1">
          <div className="flex items-start gap-2.5">
            <input
              id="signup-age"
              name="ageConfirmed"
              type="checkbox"
              checked={ageConfirmed}
              onChange={(e) => setAgeConfirmed(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded"
              required
            />
            <label htmlFor="signup-age" className="text-[0.8125rem] text-text-primary cursor-pointer">
              I confirm that I am <strong>18 years of age or older</strong>.
            </label>
          </div>
          {fieldErrors.ageConfirmed?.[0] ? (
            <p className="pl-6 text-[0.75rem] text-danger">{fieldErrors.ageConfirmed[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1">
          <div className="flex items-start gap-2.5">
            <input
              id="signup-terms"
              name="acceptTerms"
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded"
              required
            />
            <label htmlFor="signup-terms" className="text-[0.8125rem] text-text-primary cursor-pointer">
              I agree to the{' '}
              <Link href="/terms" className="font-medium text-primary underline">
                Terms of Service
              </Link>
              .
            </label>
          </div>
          {fieldErrors.acceptTerms?.[0] ? (
            <p className="pl-6 text-[0.75rem] text-danger">{fieldErrors.acceptTerms[0]}</p>
          ) : null}
        </div>

        <div className="space-y-1">
          <div className="flex items-start gap-2.5">
            <input
              id="signup-privacy"
              name="acceptPrivacy"
              type="checkbox"
              checked={acceptPrivacy}
              onChange={(e) => setAcceptPrivacy(e.target.checked)}
              className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded"
              required
            />
            <label htmlFor="signup-privacy" className="text-[0.8125rem] text-text-primary cursor-pointer">
              I have read and consent to personal data processing described in the{' '}
              <Link href="/privacy" className="font-medium text-primary underline">
                Privacy Policy
              </Link>
              .
            </label>
          </div>
          {fieldErrors.acceptPrivacy?.[0] ? (
            <p className="pl-6 text-[0.75rem] text-danger">{fieldErrors.acceptPrivacy[0]}</p>
          ) : null}
        </div>
      </fieldset>

      <Button
        type="submit"
        className="w-full"
        size="lg"
        isLoading={isPending}
        loadingLabel="Creating account…"
      >
        Create account
      </Button>
    </form>
  );
}
