'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { WORKSPACE_NAV_ITEMS } from '@/config/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { completeOnboardingAction } from '@/features/auth/server/actions';

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
];

const COMMON_CURRENCIES = [
  { code: 'INR', label: 'INR — Indian Rupee (₹)' },
  { code: 'USD', label: 'USD — US Dollar ($)' },
  { code: 'EUR', label: 'EUR — Euro (€)' },
  { code: 'GBP', label: 'GBP — British Pound (£)' },
  { code: 'AED', label: 'AED — UAE Dirham' },
  { code: 'SGD', label: 'SGD — Singapore Dollar' },
];

export function OnboardingForm({
  initialName,
  initialTimezone,
  initialCurrency,
}: {
  initialName: string;
  initialTimezone: string;
  initialCurrency: string;
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = React.useState(initialName);
  const [timezone, setTimezone] = React.useState(initialTimezone);
  const [defaultCurrency, setDefaultCurrency] = React.useState(initialCurrency);
  const [enabledModules, setEnabledModules] = React.useState<string[]>([
    'finance',
    'planner',
    'growth',
    'vault',
  ]);
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, setIsPending] = React.useState(false);

  const toggleModule = (id: string) => {
    setEnabledModules((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setIsPending(true);
    const res = await completeOnboardingAction({
      displayName,
      timezone,
      defaultCurrency,
      enabledModules,
    });
    setIsPending(false);

    if (!res.ok) {
      setError(res.error.message);
      return;
    }

    toast.success('Workspace preferences saved');
    router.push('/dashboard');
    router.refresh();
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6" noValidate>
      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[10px] border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[0.8125rem] text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="onb-name" requiredIndicator>
            What should ORBIT call you?
          </Label>
          <Input
            id="onb-name"
            name="displayName"
            autoComplete="name"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="onb-tz" requiredIndicator>
            Time zone
          </Label>
          <Select id="onb-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
            {COMMON_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="onb-currency" requiredIndicator>
            Default currency
          </Label>
          <Select
            id="onb-currency"
            value={defaultCurrency}
            onChange={(e) => setDefaultCurrency(e.target.value)}
          >
            {COMMON_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-[0.875rem] font-semibold text-text-primary">
          Choose modules to highlight on your dashboard
        </legend>
        <p className="text-[0.8125rem] text-text-secondary">
          You can rearrange or change these anytime. Optional first finance account setup arrives in
          Phase 3.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {WORKSPACE_NAV_ITEMS.filter((item) => item.id !== 'dashboard' && item.id !== 'analytics').map(
            (item) => {
              const checked = enabledModules.includes(item.id);
              return (
                <label
                  key={item.id}
                  className="flex cursor-pointer items-start gap-3 rounded-[12px] border border-border bg-surface p-3 hover:border-border-strong"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleModule(item.id)}
                    className="mt-0.5 h-4 w-4 shrink-0"
                  />
                  <span>
                    <span className="block text-[0.875rem] font-medium text-text-primary">
                      {item.label}
                    </span>
                    <span className="block text-[0.75rem] text-text-secondary">
                      {item.description}
                    </span>
                  </span>
                </label>
              );
            },
          )}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <Button variant="ghost" onClick={() => router.push('/dashboard')}>
          Skip for now
        </Button>
        <Button type="submit" size="lg" isLoading={isPending} loadingLabel="Saving…">
          Finish setup
        </Button>
      </div>
    </form>
  );
}
