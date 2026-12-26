import type { Metadata } from 'next';
import Link from 'next/link';
import { TERMS_VERSION } from '@/config/legal';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { Badge } from '@/components/ui/badge';

export const metadata: Metadata = {
  title: 'Refund & Cancellation Policy',
};

export default function RefundPolicyPage() {
  return (
    <div className="min-h-dvh bg-background text-text-primary">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-15 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="ORBIT Home">
            <OrbitLogo size={22} />
          </Link>
          <Badge variant="warning">Draft {TERMS_VERSION} — Pending Legal &amp; KYC Finalization</Badge>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6">
        <h1 className="text-[1.75rem] font-semibold tracking-tight">
          Refund &amp; Cancellation Policy
        </h1>
        <p className="text-[0.875rem] text-text-secondary">
          ORBIT is currently in Private Beta (free access, no paid plans enabled yet). This draft
          policy documents our intended cancellation and refund terms ahead of Phase 6 subscription
          billing and payment-gateway KYC verification.
        </p>

        <section className="space-y-2">
          <h2 className="text-[1.125rem] font-semibold">1. Subscription Cancellations</h2>
          <p className="text-[0.9375rem] text-text-secondary">
            Once paid plans launch, users will be able to cancel any active monthly or annual
            subscription directly from Settings → Billing. Access will remain active through the end
            of the already-paid billing cycle, and no further renewals will be charged.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[1.125rem] font-semibold">2. Refunds &amp; Billing Errors</h2>
          <p className="text-[0.9375rem] text-text-secondary">
            Duplicate charges or accidental billing errors reported within 7 days of the transaction
            date will be reviewed and refunded to the original payment method within 5–7 business
            days after verification.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[1.125rem] font-semibold">3. Contact for Billing Support</h2>
          <p className="text-[0.9375rem] text-text-secondary">
            For billing questions or refund requests, please visit our{' '}
            <Link href="/contact" className="font-medium text-primary hover:underline">
              Contact &amp; Support page
            </Link>
            .
          </p>
        </section>
      </main>
    </div>
  );
}
