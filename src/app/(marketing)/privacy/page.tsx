import type { Metadata } from 'next';
import Link from 'next/link';
import { PRIVACY_VERSION } from '@/config/legal';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { Badge } from '@/components/ui/badge';

export const metadata: Metadata = {
  title: 'Privacy Policy',
};

export default function PrivacyPage() {
  return (
    <div className="min-h-dvh bg-background text-text-primary">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-15 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="ORBIT Home">
            <OrbitLogo size={22} />
          </Link>
          <Badge variant="warning">Draft {PRIVACY_VERSION} — Pending Legal Counsel Review</Badge>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-12 sm:px-6">
        <h1 className="text-[1.75rem] font-semibold tracking-tight">ORBIT Privacy Notice</h1>
        <p className="text-[0.875rem] text-text-secondary">
          Version {PRIVACY_VERSION}. This draft outlines ORBIT&apos;s privacy architecture and is
          scheduled for qualified legal counsel review (India DPDP Act 2023 alignment, OQ-06) before
          external beta launch.
        </p>

        <section className="space-y-2">
          <h2 className="text-[1.125rem] font-semibold">1. Eligibility (18+)</h2>
          <p className="text-[0.9375rem] text-text-secondary">
            ORBIT accounts are currently restricted to individuals aged 18 years or older.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[1.125rem] font-semibold">2. Data We Store &amp; Isolation</h2>
          <p className="text-[0.9375rem] text-text-secondary">
            Your workspace data (profile, settings, and future module records) is stored in a
            managed PostgreSQL database in the Mumbai region (<code>ap-south-1</code>) protected by
            Row Level Security. Private documents are never exposed via public URLs.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[1.125rem] font-semibold">3. AI Privacy Controls</h2>
          <p className="text-[0.9375rem] text-text-secondary">
            ORBIT AI only accesses data domains you explicitly authorize in Settings → Privacy &amp;
            AI. Private Journal entries are excluded from AI processing by default.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-[1.125rem] font-semibold">4. Erasure &amp; Financial Records</h2>
          <p className="text-[0.9375rem] text-text-secondary">
            You can delete your account anytime in Settings → Data &amp; Account. Deleting your
            account permanently erases your personal profile, settings, and workspace content.
            Anonymized payment records required for tax accounting remain separated from your
            personal identity (subject to counsel confirmation of applicable retention periods).
          </p>
        </section>
      </main>
    </div>
  );
}
