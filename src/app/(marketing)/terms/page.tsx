import type { Metadata } from 'next';
import Link from 'next/link';
import { TERMS_VERSION } from '@/config/legal';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { Badge } from '@/components/ui/badge';

export const metadata: Metadata = {
  title: 'Terms of Service',
};

export default function TermsPage() {
  return (
    <div className="min-h-dvh bg-background text-text-primary">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-15 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="ORBIT Home">
            <OrbitLogo size={22} />
          </Link>
          <Badge variant="warning">Draft {TERMS_VERSION} — Pending Legal Counsel Review</Badge>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6">
        <h1 className="text-[1.75rem] font-semibold tracking-tight">ORBIT Terms of Service</h1>
        <p className="text-[0.875rem] text-text-secondary">
          Version {TERMS_VERSION}. These draft terms will be finalized by legal counsel prior to
          private beta and public commercial launch.
        </p>

        <section className="space-y-2">
          <h2 className="text-[1.125rem] font-semibold">1. Account Responsibility</h2>
          <p className="text-[0.9375rem] text-text-secondary">
            You must be 18 or older to create an account and are responsible for keeping your
            credentials secure.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[1.125rem] font-semibold">2. AI Outputs &amp; Disclaimers</h2>
          <p className="text-[0.9375rem] text-text-secondary">
            ORBIT AI outputs may contain mistakes and are never professional financial, tax, legal,
            or medical advice. Always verify important information and previews before confirming.
          </p>
        </section>
      </main>
    </div>
  );
}
