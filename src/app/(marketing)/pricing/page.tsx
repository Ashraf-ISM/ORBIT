import type { Metadata } from 'next';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth/session';
import { listMultiCurrencyPricingCatalog } from '@/features/billing/server/queries';
import { PricingTableClient } from '@/features/billing/components/pricing-table-client';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { Badge } from '@/components/ui/badge';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'Transparent Freemium, Plus, and Pro plans for ORBIT — Your Personal Operating System.',
};

export default async function PricingPage() {
  const [catalog, user] = await Promise.all([listMultiCurrencyPricingCatalog(), getSessionUser()]);

  return (
    <div className="flex min-h-dvh flex-col bg-background text-text-primary">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="ORBIT Home">
            <OrbitLogo size={24} />
          </Link>
          <nav aria-label="Public" className="flex items-center gap-3">
            {user ? (
              <Link
                href="/settings/billing"
                className="inline-flex min-h-10 items-center rounded-[10px] bg-primary px-4 text-sm font-medium text-primary-foreground"
              >
                Manage Billing
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex min-h-10 items-center rounded-[10px] px-3 text-sm font-medium text-text-primary hover:bg-surface-sunken"
                >
                  Sign in
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex min-h-10 items-center rounded-[10px] bg-primary px-4 text-sm font-medium text-primary-foreground"
                >
                  Get started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-2xl space-y-3 text-center">
          <Badge variant="primary">Simple, Transparent Plans</Badge>
          <h1 className="text-[2rem] font-semibold tracking-tight text-text-primary sm:text-[2.5rem]">
            Start free. Upgrade only when you need more scale.
          </h1>
          <p className="text-[1rem] text-text-secondary">
            Every plan includes full personal data ownership, Row Level Security isolation, full ZIP
            data export, and zero lock-in.
          </p>
        </div>

        <PricingTableClient
          plans={catalog.inr}
          internationalPlans={catalog.usd}
          isAuthenticated={Boolean(user)}
        />
      </main>

      <footer className="border-t border-border bg-surface py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-text-secondary sm:px-6">
          <span>© {new Date().getFullYear()} ORBIT.</span>
          <div className="flex flex-wrap items-center gap-4">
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
          </div>
        </div>
      </footer>
    </div>
  );
}
