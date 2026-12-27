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
import { cn } from '@/lib/utils/cn';
import type { ThemePref } from '@/types/database';

type WorkbenchTab = 'overview' | 'tokens' | 'components' | 'patterns' | 'accessibility';

const WORKBENCH_TABS: Array<{ id: WorkbenchTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'tokens', label: 'Tokens' },
  { id: 'components', label: 'Components' },
  { id: 'patterns', label: 'Patterns' },
  { id: 'accessibility', label: 'Accessibility' },
];

/**
 * Interactive Design System Workbench — Modern Glassmorphism + OKLCH semantic tokens.
 * Demonstrates real ORBIT primitives, required UX states, and clearly labeled
 * interactive prototypes with WCAG 2.2 AA compliance across Light & Dark themes.
 */
export function DesignWorkbench() {
  const { theme, resolvedSystem, setTheme } = useOrbitTheme();
  const [activeTab, setActiveTab] = React.useState<WorkbenchTab>('overview');
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [planUnlocked, setPlanUnlocked] = React.useState(false);
  const [journalAi, setJournalAi] = React.useState(false);
  const [aiPreviewState, setAiPreviewState] = React.useState<'pending' | 'confirmed' | 'cancelled'>('pending');

  const themeChoices: Array<{ value: ThemePref; label: string; icon: typeof Sun }> = [
    { value: 'system', label: `System (${resolvedSystem})`, icon: Monitor },
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
  ];

  const showTokens = activeTab === 'overview' || activeTab === 'tokens';
  const showComponents = activeTab === 'overview' || activeTab === 'components';
  const showPatterns = activeTab === 'overview' || activeTab === 'patterns';
  const showAccessibility = activeTab === 'overview' || activeTab === 'accessibility';

  return (
    <div className="orbit-ambient-canvas relative min-h-dvh overflow-x-clip text-text-primary">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-48 -right-40 hidden h-[36rem] w-[36rem] rounded-full border border-indigo-400/20 bg-gradient-to-br from-sky-500/15 via-indigo-500/10 to-violet-500/18 lg:block dark:border-sky-300/20 dark:from-sky-400/22 dark:via-indigo-500/16 dark:to-violet-600/22"
      />

      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="orbit-glass-topbar sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="ORBIT Home">
              <OrbitLogo size={26} />
            </Link>
            <Badge variant="primary">Design Workbench</Badge>
          </div>

          <div className="orbit-glass-pill flex items-center gap-1 rounded-[12px] p-1">
            {themeChoices.map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTheme(opt.value)}
                  className={cn(
                    'inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-[9px] px-2.5 text-[0.75rem] font-medium transition-all',
                    active
                      ? 'orbit-nav-active text-primary dark:text-white'
                      : 'text-text-secondary hover:text-text-primary',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="relative z-10 mx-auto max-w-6xl space-y-10 px-4 py-10 outline-none sm:px-6"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <h1 className="text-[2rem] font-bold tracking-tight text-text-primary">
              ORBIT Design Language &amp; Interactive Prototypes
            </h1>
            <p className="max-w-2xl text-[0.9375rem] text-text-secondary">
              Unified glassmorphism tokens, OKLCH semantic colors, WCAG 2.2 AA components, required
              UX states, and interactive UI prototypes. All metrics shown below are clearly labeled{' '}
              <strong>sample prototype data</strong>.
            </p>
          </div>

          {/* Section Tabs (Reference Images 2–3 Panel 6/9) */}
          <div
            role="tablist"
            aria-label="Design system sections"
            className="orbit-glass-pill inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-[14px] p-1"
          >
            {WORKBENCH_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'min-h-9 shrink-0 cursor-pointer rounded-[10px] px-3.5 text-sm font-medium transition-all',
                    active
                      ? 'orbit-nav-active text-primary dark:text-white'
                      : 'text-text-secondary hover:bg-[var(--glass-bg-subtle)] hover:text-text-primary',
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 1. Color Tokens (OKLCH) + Glassmorphism Surfaces + Typography */}
        {showTokens ? (
          <section aria-labelledby="sec-tokens" className="space-y-5">
            <h2 id="sec-tokens" className="text-[1.25rem] font-semibold">
              1. Color Tokens (OKLCH), Glass Surfaces &amp; Typography
            </h2>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Semantic OKLCH Palette</CardTitle>
                <CardDescription>
                  Verified against WCAG 2.2 AA/AAA contrast ratios in both Light and Dark themes.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  {[
                    { name: 'Primary', token: '--primary', cls: 'bg-primary text-primary-foreground' },
                    { name: 'AI / Accent', token: '--accent-ai', cls: 'bg-accent-ai text-accent-ai-foreground' },
                    { name: 'Success', token: '--success', cls: 'bg-success text-success-foreground' },
                    { name: 'Warning', token: '--warning', cls: 'bg-warning text-warning-foreground' },
                    { name: 'Danger', token: '--danger', cls: 'bg-danger text-danger-foreground' },
                    { name: 'Info', token: '--info', cls: 'bg-info text-info-foreground' },
                  ].map((swatch) => (
                    <div
                      key={swatch.name}
                      className={cn(
                        'flex h-24 flex-col justify-end rounded-[14px] p-3 shadow-[var(--shadow-2)]',
                        swatch.cls,
                      )}
                    >
                      <span className="text-[0.875rem] font-semibold">{swatch.name}</span>
                      <span className="font-mono text-[0.6875rem] opacity-85">{swatch.token}</span>
                    </div>
                  ))}
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="orbit-glass-kpi-blue rounded-[14px] p-4">
                    <p className="text-xs font-semibold text-sky-600 dark:text-sky-300">KPI Blue Aura</p>
                    <p className="mt-1 font-mono text-[0.75rem] text-text-secondary">.orbit-glass-kpi-blue</p>
                  </div>
                  <div className="orbit-glass-kpi-emerald rounded-[14px] p-4">
                    <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-300">KPI Emerald Aura</p>
                    <p className="mt-1 font-mono text-[0.75rem] text-text-secondary">.orbit-glass-kpi-emerald</p>
                  </div>
                  <div className="orbit-glass-kpi-rose rounded-[14px] p-4">
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-300">KPI Rose Aura</p>
                    <p className="mt-1 font-mono text-[0.75rem] text-text-secondary">.orbit-glass-kpi-rose</p>
                  </div>
                  <div className="orbit-glass-kpi-violet rounded-[14px] p-4">
                    <p className="text-xs font-semibold text-violet-600 dark:text-violet-300">KPI Violet Aura</p>
                    <p className="mt-1 font-mono text-[0.75rem] text-text-secondary">.orbit-glass-kpi-violet</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Typography Specimen (Reference Image 2 Panel 6) */}
            <div className="grid gap-4 lg:grid-cols-12">
              <Card className="lg:col-span-5">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Typography</CardTitle>
                </CardHeader>
                <CardContent className="flex items-center gap-5">
                  <span className="orbit-text-gradient text-[3.5rem] font-bold leading-none tracking-tight">
                    Aa
                  </span>
                  <div className="space-y-1">
                    <p className="text-base font-semibold text-text-primary">Inter + JetBrains Mono</p>
                    <p className="text-xs text-text-secondary">
                      Tabular numerals for exact financial figures and timestamps.
                    </p>
                    <div className="flex flex-wrap gap-3 pt-1 text-xs text-text-secondary">
                      <span className="font-normal">Regular</span>
                      <span className="font-medium">Medium</span>
                      <span className="font-semibold">Semibold</span>
                      <span className="font-bold text-text-primary">Bold</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="lg:col-span-7">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="text-base">Financial Typography &amp; Tinted KPI Cards</CardTitle>
                    <Badge variant="warning">Sample Prototype Data</Badge>
                  </div>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2">
                  <StatCard
                    tone="blue"
                    label="Net Position (INR)"
                    value={<MoneyText amount="124500.50" currency="INR" />}
                    deltaText="+₹8,200.00 vs last month"
                    deltaDirection="up"
                    deltaTone="positive"
                    icon={<Wallet className="h-4 w-4" />}
                  />
                  <StatCard
                    tone="emerald"
                    label="Monthly Income (INR)"
                    value={<MoneyText amount="85000.00" currency="INR" showPlusSign tone="income" />}
                    deltaText="Shown separately from USD (D-007)"
                    deltaDirection="flat"
                    deltaTone="neutral"
                  />
                </CardContent>
              </Card>
            </div>
          </section>
        ) : null}

        {/* 2. Interactive Controls & Native Dialog */}
        {showComponents ? (
          <section aria-labelledby="sec-controls" className="space-y-4">
            <h2 id="sec-controls" className="text-[1.25rem] font-semibold">
              2. UI Components, Forms &amp; Native Dialog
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
                  <div className="orbit-glass-subtle flex items-center justify-between rounded-[12px] p-3">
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
        ) : null}

        {/* 3. Interactive AI Transaction Preview Pattern */}
        {showPatterns ? (
          <section aria-labelledby="sec-ai-proto" className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="sec-ai-proto" className="text-[1.25rem] font-semibold">
                3. Interactive Pattern — AI Transaction Preview Card
              </h2>
              <Badge variant="ai">Prototype Only · No DB Write</Badge>
            </div>
            <Card className="orbit-glass-kpi-violet max-w-xl border-violet-400/45">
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
                <dl className="orbit-glass-subtle grid grid-cols-2 gap-3 rounded-[13px] p-4 text-[0.875rem] sm:grid-cols-4">
                  <div>
                    <dt className="text-[0.75rem] text-text-secondary">Amount</dt>
                    <dd className="mt-0.5 font-semibold">
                      <MoneyText amount="450.00" currency="INR" />
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[0.75rem] text-text-secondary">Type</dt>
                    <dd className="mt-0.5 font-semibold">Expense</dd>
                  </div>
                  <div>
                    <dt className="text-[0.75rem] text-text-secondary">Category</dt>
                    <dd className="mt-0.5 font-semibold">Food</dd>
                  </div>
                  <div>
                    <dt className="text-[0.75rem] text-text-secondary">Account</dt>
                    <dd className="mt-0.5 font-semibold">Cash (INR)</dd>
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
        ) : null}

        {/* 4. Required UX States & Accessibility Standards */}
        {showAccessibility ? (
          <section aria-labelledby="sec-states" className="space-y-4">
            <h2 id="sec-states" className="text-[1.25rem] font-semibold">
              4. Required UX States &amp; Accessibility (WCAG 2.2 AA)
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
                action={<Button variant="secondary">Add first account</Button>}
              />
              <ErrorState
                message="Could not reach the server. Your input was preserved."
                requestId="req_proto_01"
                onRetry={() => toast.info('Retry triggered')}
              />
              <div className="space-y-3">
                <div className="orbit-glass flex items-center justify-between rounded-[14px] px-4 py-3 text-[0.8125rem]">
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
                  description="Upgrade to Plus to receive structured AI weekly summaries across your authorized modules."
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
        ) : null}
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
