'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { updateProfileAction } from '@/features/settings/server/actions';

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Los_Angeles',
];

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'JPY'];

export function ProfileForm({
  initial,
}: {
  initial: {
    displayName: string;
    email: string;
    timezone: string;
    defaultCurrency: string;
    locale: string;
    weekStart: number;
  };
}) {
  const router = useRouter();
  const [displayName, setDisplayName] = React.useState(initial.displayName);
  const [timezone, setTimezone] = React.useState(initial.timezone);
  const [defaultCurrency, setDefaultCurrency] = React.useState(initial.defaultCurrency);
  const [locale, setLocale] = React.useState(initial.locale);
  const [weekStart, setWeekStart] = React.useState(String(initial.weekStart));
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, setIsPending] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setIsPending(true);
    const res = await updateProfileAction({
      displayName,
      timezone,
      defaultCurrency,
      locale,
      weekStart: Number(weekStart),
    });
    setIsPending(false);

    if (!res.ok) {
      setError(res.error.message);
      return;
    }

    toast.success('Profile updated');
    router.refresh();
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5" noValidate>
      {error ? (
        <div role="alert" className="rounded-[10px] bg-danger-soft px-3.5 py-2.5 text-[0.8125rem] text-danger">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="prof-email">Email address</Label>
          <Input id="prof-email" value={initial.email} disabled />
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="prof-name" requiredIndicator>
            Display name
          </Label>
          <Input
            id="prof-name"
            name="displayName"
            autoComplete="name"
            required
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-tz" requiredIndicator>
            Time zone
          </Label>
          <Select id="prof-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-currency" requiredIndicator>
            Default currency
          </Label>
          <Select
            id="prof-currency"
            value={defaultCurrency}
            onChange={(e) => setDefaultCurrency(e.target.value)}
          >
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-locale">Number &amp; date locale</Label>
          <Select id="prof-locale" value={locale} onChange={(e) => setLocale(e.target.value)}>
            <option value="en-IN">English (India — en-IN)</option>
            <option value="hi-IN">हिन्दी (भारत — hi-IN)</option>
            <option value="en-US">English (United States — en-US)</option>
            <option value="en-GB">English (United Kingdom — en-GB)</option>
          </Select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="prof-week">Week starts on</Label>
          <Select id="prof-week" value={weekStart} onChange={(e) => setWeekStart(e.target.value)}>
            <option value="1">Monday</option>
            <option value="7">Sunday</option>
            <option value="6">Saturday</option>
          </Select>
        </div>
      </div>

      <div className="flex justify-end">
        <Button type="submit" isLoading={isPending} loadingLabel="Saving…">
          Save profile
        </Button>
      </div>
    </form>
  );
}
