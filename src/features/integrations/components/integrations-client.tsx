'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  Calendar,
  Copy,
  Download,
  Globe,
  KeyRound,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import {
  deleteFxRateAction,
  generateCalendarFeedTokenAction,
  importIcsEventsAction,
  revokeCalendarFeedTokenAction,
  updateCalendarFeedOptionsAction,
  upsertFxRateAction,
} from '@/features/integrations/server/actions';
import type { FxRateRow } from '@/features/integrations/server/queries';

const CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'AED', 'SGD', 'JPY', 'CAD', 'AUD'];

export function IntegrationsClient({
  calendarFeed,
  fxRates,
  defaultCurrency,
  todayYmd,
  googleOAuthEnabled,
  stripeConfigured,
}: {
  calendarFeed: {
    id: string;
    include_tasks: boolean;
    include_interviews: boolean;
    is_enabled: boolean;
    last_accessed_at: string | null;
  } | null;
  fxRates: FxRateRow[];
  defaultCurrency: string;
  todayYmd: string;
  googleOAuthEnabled: boolean;
  stripeConfigured: boolean;
}) {
  const router = useRouter();
  const [freshFeedUrl, setFreshFeedUrl] = React.useState<string | null>(null);
  const [includeTasks, setIncludeTasks] = React.useState(calendarFeed?.include_tasks ?? true);
  const [includeInterviews, setIncludeInterviews] = React.useState(
    calendarFeed?.include_interviews ?? true,
  );
  const [feedEnabled, setFeedEnabled] = React.useState(calendarFeed?.is_enabled ?? true);
  const [feedBusy, setFeedBusy] = React.useState(false);
  const [importingIcs, setImportingIcs] = React.useState(false);

  // FX rate form
  const [baseCurrency, setBaseCurrency] = React.useState(
    defaultCurrency === 'INR' ? 'USD' : 'INR',
  );
  const [quoteCurrency, setQuoteCurrency] = React.useState(defaultCurrency || 'INR');
  const [rate, setRate] = React.useState('84.50');
  const [effectiveDate, setEffectiveDate] = React.useState(todayYmd);
  const [sourceNote, setSourceNote] = React.useState('Manual reference rate');
  const [fxBusy, setFxBusy] = React.useState(false);

  const handleGenerateFeed = async () => {
    setFeedBusy(true);
    const res = await generateCalendarFeedTokenAction({ includeTasks, includeInterviews });
    setFeedBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setFreshFeedUrl(res.data.feedUrl);
    toast.success('Private calendar feed URL generated. Copy it now — it will not be shown again.');
    router.refresh();
  };

  const handleSaveFeedOptions = async () => {
    setFeedBusy(true);
    const res = await updateCalendarFeedOptionsAction({
      includeTasks,
      includeInterviews,
      isEnabled: feedEnabled,
    });
    setFeedBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('Calendar feed preferences updated.');
    router.refresh();
  };

  const handleRevokeFeed = async () => {
    setFeedBusy(true);
    const res = await revokeCalendarFeedTokenAction({});
    setFeedBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setFreshFeedUrl(null);
    toast.success('Calendar feed URL revoked.');
    router.refresh();
  };

  const handleIcsUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportingIcs(true);
    try {
      const text = await file.text();
      const res = await importIcsEventsAction({ icsContent: text });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success(`Imported ${res.data.importedCount} calendar events into ORBIT Planner.`);
      router.refresh();
    } finally {
      setImportingIcs(false);
      e.target.value = '';
    }
  };

  const handleSaveFx = async (e: React.FormEvent) => {
    e.preventDefault();
    setFxBusy(true);
    const res = await upsertFxRateAction({
      baseCurrency,
      quoteCurrency,
      rate,
      effectiveDate,
      sourceNote,
    });
    setFxBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Saved ${baseCurrency} → ${quoteCurrency} FX rate.`);
    router.refresh();
  };

  const handleDeleteFx = async (id: string) => {
    setFxBusy(true);
    const res = await deleteFxRateAction({ id });
    setFxBusy(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success('FX rate removed.');
    router.refresh();
  };

  return (
    <div className="space-y-6">
      {/* External Calendar Sync (.ics) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
            Calendar Sync (Google Calendar, Apple Calendar &amp; Outlook)
          </CardTitle>
          <CardDescription>
            Subscribe to ORBIT in any external calendar via a private RFC 5545 (.ics) feed, export a
            one-time snapshot, or import events from another calendar.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant={calendarFeed ? 'success' : 'default'}>
              {calendarFeed ? 'Private feed active' : 'No active feed'}
            </Badge>
            {calendarFeed?.last_accessed_at ? (
              <span className="text-xs text-text-secondary">
                Last polled: {new Date(calendarFeed.last_accessed_at).toLocaleString()}
              </span>
            ) : null}
          </div>

          {freshFeedUrl ? (
            <div className="space-y-2 rounded-[10px] border border-primary/30 bg-primary-soft/50 p-3.5">
              <p className="text-xs font-medium text-text-primary">
                Copy this private subscription URL now — ORBIT stores only a cryptographic hash and
                will not display this URL again:
              </p>
              <div className="flex items-center gap-2">
                <Input readOnly value={freshFeedUrl} aria-label="Private calendar feed URL" />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    void navigator.clipboard.writeText(freshFeedUrl);
                    toast.success('Feed URL copied to clipboard.');
                  }}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap gap-4 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeTasks}
                onChange={(e) => setIncludeTasks(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Include open due tasks</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={includeInterviews}
                onChange={(e) => setIncludeInterviews(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <span>Include career interviews</span>
            </label>
            {calendarFeed ? (
              <label className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={feedEnabled}
                  onChange={(e) => setFeedEnabled(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <span>Feed enabled</span>
              </label>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              onClick={() => void handleGenerateFeed()}
              isLoading={feedBusy}
              loadingLabel="Generating…"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {calendarFeed ? 'Rotate private feed URL' : 'Generate private feed URL'}
            </Button>
            {calendarFeed ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={feedBusy}
                  onClick={() => void handleSaveFeedOptions()}
                >
                  Save feed options
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={feedBusy}
                  onClick={() => void handleRevokeFeed()}
                >
                  Revoke feed
                </Button>
              </>
            ) : null}
            <a
              href="/api/calendar/export"
              className={buttonVariants({ variant: 'secondary' })}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Download .ics
            </a>
            <label className={buttonVariants({ variant: 'secondary', className: 'cursor-pointer' })}>
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>{importingIcs ? 'Importing…' : 'Import .ics'}</span>
              <input
                type="file"
                accept=".ics,text/calendar"
                className="sr-only"
                disabled={importingIcs}
                onChange={(e) => void handleIcsUpload(e)}
              />
            </label>
          </div>
        </CardContent>
      </Card>

      {/* Documented Multi-Currency FX Rates */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ArrowLeftRight className="h-4 w-4 text-primary" aria-hidden="true" />
            Documented Currency FX Rates
          </CardTitle>
          <CardDescription>
            ORBIT never mixes currencies silently. Record explicit conversion rates here to view an
            optional consolidated net-worth total in {defaultCurrency} on Personal Analytics.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={(e) => void handleSaveFx(e)} className="grid gap-3 sm:grid-cols-5">
            <div className="space-y-1">
              <Label htmlFor="fx-base">From</Label>
              <Select
                id="fx-base"
                value={baseCurrency}
                onChange={(e) => setBaseCurrency(e.target.value)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="fx-quote">To</Label>
              <Select
                id="fx-quote"
                value={quoteCurrency}
                onChange={(e) => setQuoteCurrency(e.target.value)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="fx-rate">Rate (1 {baseCurrency} =)</Label>
              <Input
                id="fx-rate"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                placeholder="84.50"
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="fx-date">As of date</Label>
              <Input
                id="fx-date"
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                required
              />
            </div>
            <div className="flex items-end">
              <Button type="submit" className="w-full" isLoading={fxBusy} loadingLabel="Saving…">
                Save Rate
              </Button>
            </div>
            <div className="space-y-1 sm:col-span-5">
              <Label htmlFor="fx-note">Source note (optional)</Label>
              <Input
                id="fx-note"
                value={sourceNote}
                onChange={(e) => setSourceNote(e.target.value)}
                placeholder="e.g. RBI reference rate / Bank card rate"
              />
            </div>
          </form>

          {fxRates.length > 0 ? (
            <ul className="divide-y divide-border text-sm">
              {fxRates.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div>
                    <p className="font-mono font-medium text-text-primary">
                      1 {item.base_currency} = {Number(item.rate).toFixed(4)} {item.quote_currency}
                    </p>
                    <p className="text-xs text-text-secondary">
                      Effective {item.effective_date} · {item.source_note}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Delete ${item.base_currency} to ${item.quote_currency} rate`}
                    disabled={fxBusy}
                    onClick={() => void handleDeleteFx(item.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-danger" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-text-secondary">
              No custom FX rates saved yet. Native per-currency totals remain active across Finance.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Connected Ecosystem Readiness */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-primary" aria-hidden="true" />
            Identity &amp; International Billing Providers
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-[10px] border border-border p-3.5">
            <div className="flex items-center gap-2.5">
              <KeyRound className="h-4 w-4 text-text-secondary" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-text-primary">Google OAuth Sign-In</p>
                <p className="text-xs text-text-secondary">PKCE BFF flow via /auth/callback</p>
              </div>
            </div>
            <Badge variant={googleOAuthEnabled ? 'success' : 'default'}>
              {googleOAuthEnabled ? 'Enabled' : 'Not enabled'}
            </Badge>
          </div>

          <div className="flex items-center justify-between rounded-[10px] border border-border p-3.5">
            <div className="flex items-center gap-2.5">
              <Globe className="h-4 w-4 text-text-secondary" aria-hidden="true" />
              <div>
                <p className="text-sm font-medium text-text-primary">Stripe International (USD)</p>
                <p className="text-xs text-text-secondary">Signed webhooks via /api/webhooks/stripe</p>
              </div>
            </div>
            <Badge variant={stripeConfigured ? 'success' : 'default'}>
              {stripeConfigured ? 'Configured' : 'Standby'}
            </Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
