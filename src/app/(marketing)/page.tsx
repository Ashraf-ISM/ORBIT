import Link from 'next/link';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Sprout,
  Wallet,
} from 'lucide-react';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { ThemeToggleButton } from '@/components/shared/theme-toggle-button';
import { Card, CardContent } from '@/components/ui/card';

const MODULES = [
  {
    icon: Wallet,
    tone: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-400/30',
    title: 'Finance',
    subtitle: 'Track & plan',
    description:
      'Fixed-precision decimal accounting, multi-account transfers, budgets, savings goals, and loans — zero floating-point drift.',
  },
  {
    icon: CalendarCheck,
    tone: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border-indigo-400/30',
    title: 'Planner',
    subtitle: 'Focus & execute',
    description:
      'Daily focus views, Kanban boards, time-zone-aware calendars, Pomodoro sessions, and weekly reviews.',
  },
  {
    icon: Sprout,
    tone: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-400/30',
    title: 'Growth',
    subtitle: 'Build better habits',
    description:
      'Supportive habit streaks with non-punitive rest days, milestone goals, and calm consistency analytics.',
  },
  {
    icon: BookOpen,
    tone: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-400/30',
    title: 'Knowledge',
    subtitle: 'Capture & connect',
    description:
      'Markdown notes, private document vault, career skill roadmaps, and an encrypted-in-isolation personal journal.',
  },
  {
    icon: Sparkles,
    tone: 'bg-fuchsia-500/15 text-fuchsia-600 dark:text-fuchsia-300 border-fuchsia-400/30',
    title: 'ORBIT AI',
    subtitle: 'With your permission',
    description:
      'Permission-scoped assistant with preview-and-confirm actions routed through your real application services.',
  },
] as const;

const TRUST_PILLARS = [
  {
    icon: Lock,
    title: 'Private by design',
    body: 'Server-only httpOnly sessions, PostgreSQL Row Level Security with composite ownership keys, and private storage buckets.',
  },
  {
    icon: ShieldCheck,
    title: 'AI with permission',
    body: 'Granular per-module AI toggles with Journal off by default. Every write action displays a structured preview before commit.',
  },
  {
    icon: Layers,
    title: 'All-in-one workspace',
    body: 'One calm, connected operating system replacing scattered spreadsheets, task apps, habit trackers, and note folders.',
  },
] as const;

const PREVIEW_BARS = [
  { month: 'Jul', inc: 52, exp: 28 },
  { month: 'Aug', inc: 64, exp: 34 },
  { month: 'Sep', inc: 68, exp: 36 },
  { month: 'Oct', inc: 74, exp: 42 },
  { month: 'Nov', inc: 84, exp: 48 },
  { month: 'Dec', inc: 94, exp: 52 },
] as const;

export default function LandingPage() {
  return (
    <div className="orbit-ambient-canvas relative flex min-h-dvh flex-col overflow-x-clip text-text-primary">
      {/* Ambient orbital horizon rings */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-56 -right-44 h-[42rem] w-[42rem] rounded-full border border-indigo-400/20 bg-gradient-to-br from-sky-500/18 via-indigo-500/14 to-violet-600/18 blur-2xl dark:border-sky-300/25 dark:from-sky-400/24 dark:via-indigo-500/18 dark:to-violet-600/25"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-52 -left-40 h-[34rem] w-[34rem] rounded-full bg-gradient-to-tr from-violet-500/14 via-indigo-500/10 to-transparent blur-3xl dark:from-violet-600/22 dark:via-indigo-500/14"
      />

      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      {/* Sticky Frosted Glass Header */}
      <header className="orbit-glass-topbar sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="ORBIT Home">
            <OrbitLogo size={26} />
          </Link>

          <nav aria-label="Public" className="flex items-center gap-2 sm:gap-3">
            <a
              href="#features"
              className="hidden rounded-lg px-2.5 py-1.5 text-[0.875rem] font-medium text-text-secondary transition-colors hover:text-text-primary md:inline"
            >
              Features
            </a>
            <Link
              href="/pricing"
              className="rounded-lg px-2.5 py-1.5 text-[0.875rem] font-medium text-text-secondary transition-colors hover:text-text-primary"
            >
              Pricing
            </Link>
            <Link
              href="/download"
              className="hidden rounded-lg px-2.5 py-1.5 text-[0.875rem] font-medium text-text-secondary transition-colors hover:text-text-primary sm:inline"
            >
              Android App
            </Link>
            <Link
              href="/design-system"
              className="hidden rounded-lg px-2.5 py-1.5 text-[0.875rem] font-medium text-text-secondary transition-colors hover:text-text-primary md:inline"
            >
              Design System
            </Link>
            <ThemeToggleButton className="h-9 w-9" />
            <Link
              href="/login"
              className="orbit-btn-glass inline-flex min-h-9 items-center rounded-[10px] px-3.5 text-[0.875rem] font-medium transition-all"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="orbit-btn-primary inline-flex min-h-9 items-center gap-1.5 rounded-[10px] px-4 text-[0.875rem] font-medium transition-all"
            >
              <span>Get started</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="relative z-10 flex-1 outline-none">
        {/* Cosmic Glass Hero */}
        <section className="mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 lg:pt-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <div className="orbit-glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[0.8125rem] font-medium text-primary dark:text-indigo-200">
                <Sparkles className="h-3.5 w-3.5 text-accent-ai" aria-hidden="true" />
                <span>Privacy-First Personal Operating System</span>
              </div>

              <h1 className="text-[2.375rem] font-bold leading-[1.08] tracking-tight text-text-primary sm:text-[3.25rem]">
                Your Personal{' '}
                <span className="orbit-text-gradient block sm:inline">Operating System.</span>
              </h1>

              <p className="max-w-xl text-[1.0625rem] leading-relaxed text-text-secondary">
                One intelligent workspace to organize your money, time, goals, knowledge, and
                personal growth — engineered with database-level privacy and user-controlled AI.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/signup"
                  className="orbit-btn-primary inline-flex min-h-11 items-center gap-2 rounded-[12px] px-5 text-[0.9375rem] font-semibold transition-all"
                >
                  <span>Create your workspace</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/design-system"
                  className="orbit-btn-glass inline-flex min-h-11 items-center rounded-[12px] px-5 text-[0.9375rem] font-medium transition-all"
                >
                  Explore interactive UI workbench
                </Link>
              </div>
            </div>

            {/* Frosted Glass Workspace Preview Frame (Illustrative Preview) */}
            <div className="lg:col-span-6">
              <div
                aria-label="Illustrative preview of the ORBIT workspace interface"
                className="orbit-glass-strong relative overflow-hidden rounded-[24px] p-4 sm:p-5"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-20 -right-20 h-56 w-56 rounded-full bg-gradient-to-br from-sky-500/25 via-indigo-500/20 to-violet-500/25 blur-2xl"
                />

                {/* Preview window bar */}
                <div className="relative flex items-center justify-between border-b border-[var(--glass-border)] pb-3">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" aria-hidden="true" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" aria-hidden="true" />
                    <span
                      className="h-2.5 w-2.5 rounded-full bg-emerald-400/80"
                      aria-hidden="true"
                    />
                    <span className="ml-2 text-xs font-medium text-text-secondary">
                      ORBIT Workspace
                    </span>
                  </div>
                  <span className="orbit-glass-pill rounded-full px-2.5 py-0.5 text-[0.6875rem] font-medium text-text-secondary">
                    Illustrative preview
                  </span>
                </div>

                {/* Mini Tinted Glass KPI Strip */}
                <div className="relative mt-4 grid grid-cols-3 gap-2.5">
                  <div className="orbit-glass-kpi-blue rounded-[14px] p-3">
                    <span className="text-[0.6875rem] font-medium text-text-secondary">
                      Net Worth
                    </span>
                    <p className="mt-1 text-sm font-bold tabular-nums text-text-primary sm:text-base">
                      Multi-Account
                    </p>
                    <span className="text-[0.6875rem] font-medium text-success">
                      Fixed decimal
                    </span>
                  </div>
                  <div className="orbit-glass-kpi-emerald rounded-[14px] p-3">
                    <span className="text-[0.6875rem] font-medium text-text-secondary">
                      Cash Flow
                    </span>
                    <p className="mt-1 text-sm font-bold tabular-nums text-text-primary sm:text-base">
                      6-Month View
                    </p>
                    <span className="text-[0.6875rem] font-medium text-success">
                      Live RPC sync
                    </span>
                  </div>
                  <div className="orbit-glass-kpi-violet rounded-[14px] p-3">
                    <span className="text-[0.6875rem] font-medium text-text-secondary">
                      ORBIT AI
                    </span>
                    <p className="mt-1 text-sm font-bold tabular-nums text-text-primary sm:text-base">
                      Preview Gate
                    </p>
                    <span className="text-[0.6875rem] font-medium text-accent-ai">
                      Opt-in scopes
                    </span>
                  </div>
                </div>

                {/* Mini Cash Flow Bars + Goals Ring */}
                <div className="relative mt-3 grid gap-3 sm:grid-cols-12">
                  <div className="orbit-glass-subtle rounded-[14px] p-3.5 sm:col-span-7">
                    <div className="flex items-center justify-between text-[0.75rem]">
                      <span className="font-semibold text-text-primary">Cash Flow</span>
                      <span className="flex items-center gap-2 text-[0.6875rem] text-text-secondary">
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-sky-500" aria-hidden="true" />
                          Income
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="h-2 w-2 rounded-full bg-violet-500" aria-hidden="true" />
                          Expense
                        </span>
                      </span>
                    </div>
                    <div
                      aria-hidden="true"
                      className="mt-3 flex h-24 items-end justify-between gap-2 px-1"
                    >
                      {PREVIEW_BARS.map((bar) => (
                        <div key={bar.month} className="flex flex-1 flex-col items-center gap-1">
                          <div className="flex h-20 w-full items-end justify-center gap-1">
                            <span
                              className="w-2.5 rounded-t bg-gradient-to-t from-blue-600 to-sky-400"
                              style={{ height: `${bar.inc}%` }}
                            />
                            <span
                              className="w-2.5 rounded-t bg-gradient-to-t from-violet-600 to-fuchsia-400"
                              style={{ height: `${bar.exp}%` }}
                            />
                          </div>
                          <span className="text-[0.625rem] text-text-tertiary">{bar.month}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="orbit-glass-subtle flex flex-col justify-between rounded-[14px] p-3.5 sm:col-span-5">
                    <span className="text-[0.75rem] font-semibold text-text-primary">
                      Daily Momentum
                    </span>
                    <div className="my-2 flex items-center justify-center">
                      <svg
                        viewBox="0 0 80 80"
                        className="h-20 w-20"
                        role="img"
                        aria-label="Illustrative completion ring"
                      >
                        <defs>
                          <linearGradient id="landingRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#38bdf8" />
                            <stop offset="55%" stopColor="#6366f1" />
                            <stop offset="100%" stopColor="#a855f7" />
                          </linearGradient>
                        </defs>
                        <circle
                          cx="40"
                          cy="40"
                          r="30"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="7"
                          className="text-border/50"
                        />
                        <circle
                          cx="40"
                          cy="40"
                          r="30"
                          fill="none"
                          stroke="url(#landingRingGrad)"
                          strokeWidth="7"
                          strokeLinecap="round"
                          strokeDasharray="142 189"
                          transform="rotate(-90 40 40)"
                        />
                        <text
                          x="40"
                          y="44"
                          textAnchor="middle"
                          className="fill-text-primary text-[13px] font-bold"
                        >
                          Calm
                        </text>
                      </svg>
                    </div>
                    <span className="text-center text-[0.6875rem] text-text-secondary">
                      Tasks · Habits · Goals
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 5 Frosted Module Cards */}
          <section id="features" aria-labelledby="modules-heading" className="mt-16 scroll-mt-24">
            <div className="mb-6 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2
                  id="modules-heading"
                  className="text-[1.375rem] font-semibold tracking-tight text-text-primary"
                >
                  Five connected modules. One calm glass workspace.
                </h2>
                <p className="text-[0.9375rem] text-text-secondary">
                  Built as a cohesive personal operating system — not disconnected CRUD dashboards.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {MODULES.map((item) => {
                const Icon = item.icon;
                return (
                  <Card key={item.title} className="orbit-glass-hover">
                    <CardContent className="p-5">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-[12px] border ${item.tone}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3 className="mt-3.5 text-[1rem] font-semibold text-text-primary">
                        {item.title}
                      </h3>
                      <p className="text-[0.75rem] font-medium text-primary dark:text-indigo-300">
                        {item.subtitle}
                      </p>
                      <p className="mt-2 text-[0.8125rem] leading-relaxed text-text-secondary">
                        {item.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </section>

          {/* 3 Privacy & Architecture Pillars */}
          <section aria-label="Security and privacy architecture" className="mt-12 grid gap-4 md:grid-cols-3">
            {TRUST_PILLARS.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="orbit-glass flex items-start gap-3.5 rounded-[18px] p-5"
                >
                  <div className="orbit-glass-pill flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-[0.9375rem] font-semibold text-text-primary">
                      {pillar.title}
                    </h3>
                    <p className="mt-1 text-[0.8125rem] leading-relaxed text-text-secondary">
                      {pillar.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </section>
        </section>
      </main>

      {/* Frosted Glass Footer */}
      <footer className="orbit-glass-topbar relative z-10 border-t border-b-0 py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-[0.8125rem] text-text-secondary sm:px-6">
          <span>© {new Date().getFullYear()} ORBIT. Independent commercial software product.</span>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/pricing" className="hover:text-text-primary">
              Pricing
            </Link>
            <Link href="/download" className="hover:text-text-primary">
              Android App
            </Link>
            <Link href="/privacy" className="hover:text-text-primary">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-text-primary">
              Terms of Service
            </Link>
            <Link href="/refund-policy" className="hover:text-text-primary">
              Refund Policy
            </Link>
            <Link href="/contact" className="hover:text-text-primary">
              Contact
            </Link>
            <Link href="/design-system" className="hover:text-text-primary">
              Design System
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
