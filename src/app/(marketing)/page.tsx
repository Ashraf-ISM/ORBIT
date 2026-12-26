import Link from 'next/link';
import {
  ArrowRight,
  CalendarCheck,
  Lock,
  Sparkles,
  Sprout,
  Wallet,
} from 'lucide-react';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

const HIGHLIGHTS = [
  {
    icon: Wallet,
    title: 'Transparent Personal Finance',
    description:
      'Fixed-precision decimal accounting, multi-account transfers, budgets, savings goals, and loans — zero floating-point guesswork.',
  },
  {
    icon: CalendarCheck,
    title: 'Calm Planning & Execution',
    description:
      'Daily focus views, Kanban boards, time-zone-aware calendars, and recurring responsibilities in one reliable schedule.',
  },
  {
    icon: Sprout,
    title: 'Non-Punitive Growth & Knowledge',
    description:
      'Supportive habit tracking with rest days, milestone goals, markdown notes, private documents, career records, and a private journal.',
  },
  {
    icon: Sparkles,
    title: 'Controlled ORBIT AI',
    description:
      'Permission-scoped assistant with preview-and-confirm actions that always go through your application rules — never behind your back.',
  },
];

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-text-primary">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="border-b border-border/80 bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="ORBIT Home">
            <OrbitLogo size={24} />
          </Link>
          <nav aria-label="Public" className="flex items-center gap-2 sm:gap-4">
            <Link
              href="/pricing"
              className="text-[0.875rem] font-medium text-text-secondary hover:text-text-primary"
            >
              Pricing
            </Link>
            <Link
              href="/design-system"
              className="hidden text-[0.875rem] font-medium text-text-secondary hover:text-text-primary sm:inline"
            >
              Design System
            </Link>
            <Link
              href="/login"
              className="inline-flex min-h-10 items-center rounded-[10px] px-3.5 text-[0.875rem] font-medium text-text-primary hover:bg-surface-sunken"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] bg-primary px-4 text-[0.875rem] font-medium text-primary-foreground shadow-[var(--shadow-1)] hover:opacity-92"
            >
              Get started
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-14 sm:px-6 lg:pt-24">
          <div className="max-w-3xl space-y-6">
            <Badge variant="primary">Privacy-First Personal Operating System</Badge>
            <h1 className="text-[2.25rem] font-semibold leading-[1.12] tracking-tight text-text-primary sm:text-[3rem]">
              Your Personal Operating System.
            </h1>
            <p className="max-w-2xl text-[1.0625rem] leading-relaxed text-text-secondary">
              One intelligent workspace to organize your money, time, goals, knowledge, and
              personal growth — engineered with database-level privacy and user-controlled AI.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href="/signup"
                className="inline-flex min-h-11 items-center gap-2 rounded-[10px] bg-primary px-5 text-[0.9375rem] font-medium text-primary-foreground shadow-[var(--shadow-2)] hover:opacity-92"
              >
                Create your workspace
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/design-system"
                className="inline-flex min-h-11 items-center rounded-[10px] border border-border bg-surface px-5 text-[0.9375rem] font-medium text-text-primary hover:bg-surface-sunken"
              >
                Explore interactive UI workbench
              </Link>
            </div>
          </div>

          <div className="mt-16 grid gap-4 sm:grid-cols-2">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title}>
                  <CardContent className="p-6">
                    <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-primary-soft text-primary">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <h2 className="mt-4 text-[1.0625rem] font-semibold text-text-primary">
                      {item.title}
                    </h2>
                    <p className="mt-1.5 text-[0.875rem] text-text-secondary">{item.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <div className="mt-12 flex flex-wrap items-center gap-3 rounded-[14px] border border-border bg-surface p-5">
            <Lock className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <p className="text-[0.875rem] text-text-secondary">
              <strong className="text-text-primary">Privacy by architecture:</strong> server-only{' '}
              <code>httpOnly</code> sessions, PostgreSQL Row Level Security with composite ownership
              keys, private encrypted storage, and opt-in AI scopes with Journal excluded by
              default.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-[0.8125rem] text-text-secondary sm:px-6">
          <span>© {new Date().getFullYear()} ORBIT. Independent commercial software product.</span>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/pricing" className="hover:text-text-primary">
              Pricing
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
