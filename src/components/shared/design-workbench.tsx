'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  FolderOpen,
  Monitor,
  Moon,
  Sparkles,
  Sun,
  Wallet,
} from 'lucide-react';
import { toast } from 'sonner';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { MoneyText } from '@/components/shared/money-text';
import { StatCard } from '@/components/shared/stat-card';
import { UsageMeter } from '@/components/shared/usage-meter';
import { EmptyState } from '@/components/shared/empty-state';
import { ErrorState } from '@/components/shared/error-state';
import { PlanGate } from '@/components/shared/permission-state';
import { PasswordInput } from '@/components/shared/password-input';
import { useOrbitTheme } from '@/components/shared/theme-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import type { ThemePref } from '@/types/database';

/**
 * Step 2 Interactive Design Workbench (ADR-14 / Phase 1.3).
 * Demonstrates real restyled ORBIT primitives, required UX states, and clearly labeled
 * interactive prototypes for upcoming modules.
 */
export function DesignWorkbench() {
  const { theme, resolvedSystem, setTheme } = useOrbitTheme();
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [planUnlocked, setPlanUnlocked] = React.useState(false);
  const [journalAi, setJournalAi] = React.useState(false);
  const [aiPreviewState, setAiPreviewState] = React.useState<'pending' | 'confirmed' | 'cancelled'>('pending');

  const themeChoices: Array<{ value: ThemePref; label: string; icon: typeof Sun }> = [
    { value: 'system', label: `System (${resolvedSystem})`, icon: Monitor },
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
  ];

  return (
    <div className="min-h-dvh bg-background text-text-primary">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="ORBIT Home">
              <OrbitLogo size={24} />
            </Link>
            <Badge variant="primary">Design Workbench</Badge>
          </div>

          <div className="flex items-center gap-1 rounded-[10px] border border-border bg-surface-sunken p-1">
            {themeChoices.map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTheme(opt.value)}
                  className={`inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[8px] px-2.5 text-[0.75rem] font-medium transition-colors ${
                    active
                      ? 'bg-surface text-text-primary shadow-[var(--shadow-1)]'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl space-y-10 px-4 py-10 outline-none sm:px-6">
        <div className="space-y-2">
          <h1 className="text-[1.75rem] font-semibold tracking-tight">
            ORBIT Design Language &amp; Interactive Prototypes
          </h1>
          <p className="max-w-2xl text-[0.9375rem] text-text-secondary">
            Live verification workbench for OKLCH semantic tokens, WCAG 2.2 AA components, required
            UX states, and interactive UI prototypes. All metrics shown below are clearly labeled{' '}
            <strong>sample prototype data</strong>.
          </p>
        </div>

        {/* Semantic Color Swatches */}
        <section aria-labelledby="sec-tokens" className="space-y-4">
          <h2 id="sec-tokens" className="text-[1.25rem] font-semibold">
            1. Semantic Color &amp; Chart Tokens
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {[
              { name: 'Primary', cls: 'bg-primary text-primary-foreground' },
              { name: 'Accent AI', cls: 'bg-accent-ai text-accent-ai-foreground' },
              { name: 'Success', cls: 'bg-success text-success-foreground' },
              { name: 'Warning', cls: 'bg-warning text-warning-foreground' },
              { name: 'Danger', cls: 'bg-danger text-danger-foreground' },
              { name: 'Info', cls: 'bg-info text-info-foreground' },
            ].map((swatch) => (
              <div
                key={swatch.name}
                className={`flex h-20 items-end rounded-[12px] p-3 text-[0.8125rem] font-semibold ${swatch.cls}`}
              >
                {swatch.name}
              </div>
            ))}
          </div>
        </section>

        {/* Money & Stat Cards (Sample Data) */}
        <section aria-labelledby="sec-stats" className="space-y-4">
          <div className="flex items-center gap-2">
            <h2 id="sec-stats" className="text-[1.25rem] font-semibold">
              2. Financial Typography &amp; Stat Cards
            </h2>
            <Badge variant="warning">Sample Prototype Data</Badge>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard
              label="Net Position (INR)"
              value={<MoneyText amount="124500.50" currency="INR" />}
              deltaText="+₹8,200.00 vs last month"
              deltaDirection="up"
              deltaTone="positive"
              icon={<Wallet className="h-4 w-4" />}
            />
            <StatCard
              label="Monthly Income (INR)"
              value={<MoneyText amount="85000.00" currency="INR" showPlusSign tone="income" />}
              deltaText="Salary + Freelance"
              deltaDirection="flat"
              deltaTone="neutral"
            />
            <StatCard
              label="USD Freelance Balance"
              value={<MoneyText amount="1450.25" currency="USD" />}
              deltaText="Shown separately (D-007)"
              deltaDirection="flat"
              deltaTone="neutral"
            />
          </div>
        </section>

        {/* Interactive Controls & Native Dialog */}
        <section aria-labelledby="sec-controls" className="space-y-4">
          <h2 id="sec-controls" className="text-[1.25rem] font-semibold">
            3. Interactive Controls, Forms &amp; Native Dialog
          </h2>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Buttons, Badges &amp; Destructive Confirmation</CardTitle>
                <CardDescription>
                  Native <code>&lt;dialog&gt;</code> modal with safe-button autofocus &amp; type-to-confirm.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => toast.success('Action saved cleanly')}>Primary</Button>
                  <Button variant="secondary">Secondary</Button>
                  <Button variant="ghost">Ghost</Button>
                  <Button variant="ai">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    ORBIT AI
                  </Button>
                  <Button variant="destructive" onClick={() => setConfirmOpen(true)}>
                    Delete (Confirm)
                  </Button>
                  <Button isLoading loadingLabel="Saving…">
                    Save
                  </Button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge>Default</Badge>
                  <Badge variant="primary">Primary</Badge>
                  <Badge variant="ai">AI-generated</Badge>
                  <Badge variant="success">Completed</Badge>
                  <Badge variant="warning">80% Threshold</Badge>
                  <Badge variant="danger">Over budget</Badge>
                </div>
                <UsageMeter label="AI Monthly Messages (Sample)" used={24} limit={30} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Accessible Inputs &amp; Privacy Switch</CardTitle>
                <CardDescription>
                  16 px minimum input font prevents mobile zoom; password field never blocks paste.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="demo-email" requiredIndicator>
                    Email
                  </Label>
                  <Input
                    id="demo-email"
                    type="email"
                    autoComplete="username"
                    spellCheck={false}
                    placeholder="riya@example.com"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="demo-pw">Password</Label>
                  <PasswordInput
                    id="demo-pw"
                    autoComplete="new-password"
                    placeholder="At least 10 characters"
                  />
                </div>
                <div className="flex items-center justify-between rounded-[10px] border border-border p-3">
                  <div>
                    <span id="demo-sw-label" className="block text-[0.875rem] font-medium">
                      Journal AI access
                    </span>
                    <span className="text-[0.75rem] text-text-secondary">
                      Off by default for maximum privacy
                    </span>
                  </div>
                  <Switch
                    checked={journalAi}
                    onCheckedChange={setJournalAi}
                    aria-labelledby="demo-sw-label"
                  />
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Interactive AI Transaction Preview Prototype */}
        <section aria-labelledby="sec-ai-proto" className="space-y-4">
          <div className="flex items-center gap-2">
            <h2 id="sec-ai-proto" className="text-[1.25rem] font-semibold">
              4. Interactive Prototype — AI Transaction Preview Card (Phase 5 Preview)
            </h2>
            <Badge variant="ai">Prototype Only · No DB Write</Badge>
          </div>
          <Card className="max-w-lg border-accent-ai/40">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-accent-ai" aria-hidden="true" />
                  Proposed transaction
                </CardTitle>
                <Badge
                  variant={
                    aiPreviewState === 'confirmed'
                      ? 'success'
                      : aiPreviewState === 'cancelled'
                        ? 'default'
                        : 'ai'
                  }
                >
                  {aiPreviewState}
                </Badge>
              </div>
              <CardDescription>
                Parsed from: &ldquo;Add an expense of ₹450 for groceries today.&rdquo;
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <dl className="grid grid-cols-2 gap-3 rounded-[10px] bg-surface-sunken p-3.5 text-[0.875rem]">
                <div>
                  <dt className="text-[0.75rem] text-text-secondary">Amount</dt>
                  <dd className="mt-0.5">
                    <MoneyText amount="450.00" currency="INR" />
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.75rem] text-text-secondary">Type</dt>
                  <dd className="mt-0.5 font-medium">Expense</dd>
                </div>
                <div>
                  <dt className="text-[0.75rem] text-text-secondary">Category</dt>
                  <dd className="mt-0.5 font-medium">Food</dd>
                </div>
                <div>
                  <dt className="text-[0.75rem] text-text-secondary">Account</dt>
                  <dd className="mt-0.5 font-medium">Cash (INR)</dd>
                </div>
              </dl>

              {aiPreviewState === 'pending' ? (
                <div className="flex justify-end gap-2">
                  <Button variant="secondary" onClick={() => setAiPreviewState('cancelled')}>
                    Cancel
                  </Button>
                  <Button
                    onClick={() => {
                      setAiPreviewState('confirmed');
                      toast.success('Prototype confirmed (no database write in workbench)');
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Confirm
                  </Button>
                </div>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setAiPreviewState('pending')}>
                  Reset prototype state
                </Button>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Required UX States */}
        <section aria-labelledby="sec-states" className="space-y-4">
          <h2 id="sec-states" className="text-[1.25rem] font-semibold">
            5. Required UX States (Loading, Empty, Error, Plan Gate)
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Loading Skeleton</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-5 w-1/3" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-5/6" />
              </CardContent>
            </Card>
            <EmptyState
              icon={<FolderOpen className="h-6 w-6" />}
              title="No transactions yet"
              description="Add your first account and record an income or expense to see real cash-flow analytics."
              action={<Button variant="secondary">Add first account (Phase 3)</Button>}
            />
            <ErrorState
              message="Could not reach the server. Your input was preserved."
              requestId="req_proto_01"
              onRetry={() => toast.info('Retry triggered')}
            />
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-[10px] border border-border bg-surface px-4 py-2.5 text-[0.8125rem]">
                <span>Simulate entitlement unlocked</span>
                <Switch
                  checked={planUnlocked}
                  onCheckedChange={setPlanUnlocked}
                  aria-label="Toggle simulated entitlement"
                />
              </div>
              <PlanGate
                allowed={planUnlocked}
                featureName="AI Weekly Review"
                description="Upgrade to Plus (R2) to receive structured AI weekly summaries across your authorized modules."
              >
                <Card>
                  <CardContent className="p-6 text-[0.875rem] text-success">
                    Entitlement active — gated content rendered cleanly.
                  </CardContent>
                </Card>
              </PlanGate>
            </div>
          </div>
        </section>
      </main>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete sample record?"
        description="This demonstrates ORBIT's accessible native <dialog> confirmation pattern."
        confirmLabel="Delete item"
        destructive
        confirmTextRequired="DELETE"
        onConfirm={() => {
          setConfirmOpen(false);
          toast.success('Confirmed in prototype');
        }}
      />
    </div>
  );
}
