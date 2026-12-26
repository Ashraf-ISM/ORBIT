import type { Metadata } from 'next';
import Link from 'next/link';
import { PRIVACY_VERSION } from '@/config/legal';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { Badge } from '@/components/ui/badge';

export const metadata: Metadata = {
  title: 'Contact & Grievance Support',
};

export default function ContactPage() {
  return (
    <div className="min-h-dvh bg-background text-text-primary">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-15 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="ORBIT Home">
            <OrbitLogo size={22} />
          </Link>
          <Badge variant="warning">Draft {PRIVACY_VERSION} — Private Beta</Badge>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6">
        <h1 className="text-[1.75rem] font-semibold tracking-tight">Contact &amp; Support</h1>
        <p className="text-[0.875rem] text-text-secondary">
          ORBIT is currently in private development and pre-launch preparation. Official registered
          entity address, support email, and designated DPDP Grievance Officer details will be
          published here prior to public beta and commercial payment onboarding.
        </p>

        <section className="space-y-2">
          <h2 className="text-[1.125rem] font-semibold">1. Privacy &amp; Data Rights</h2>
          <p className="text-[0.9375rem] text-text-secondary">
            Authenticated users can export their entire workspace archive (JSON + Markdown ZIP) or
            permanently erase their account directly inside{' '}
            <Link href="/settings/data" className="font-medium text-primary hover:underline">
              Settings → Data &amp; Account
            </Link>
            .
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[1.125rem] font-semibold">2. Policies &amp; Legal Drafts</h2>
          <ul className="list-disc space-y-1 pl-5 text-[0.9375rem] text-text-secondary">
            <li>
              <Link href="/privacy" className="text-primary hover:underline">
                Privacy Notice
              </Link>
            </li>
            <li>
              <Link href="/terms" className="text-primary hover:underline">
                Terms of Service
              </Link>
            </li>
            <li>
              <Link href="/refund-policy" className="text-primary hover:underline">
                Refund &amp; Cancellation Policy
              </Link>
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}
