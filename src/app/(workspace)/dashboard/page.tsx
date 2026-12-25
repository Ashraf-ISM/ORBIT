import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { formatLocalDateDisplay, greetingForLocalTime, todayLocal } from '@/lib/dates';

export const metadata: Metadata = {
  title: 'Dashboard',
};

export default async function DashboardPage() {
  const ctx = await requireWorkspaceContext();
  const today = todayLocal(ctx.profile.timezone);
  const greeting = greetingForLocalTime(ctx.profile.timezone);
  const formattedDate = formatLocalDateDisplay(today, ctx.profile.locale);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting}, ${ctx.profile.display_name}`}
        description={`${formattedDate} · ${ctx.profile.timezone} · Default currency ${ctx.profile.default_currency}`}
        actions={<Badge variant="primary">Phase 1 Foundation</Badge>}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-success" aria-hidden="true" />
              Workspace Active &amp; Verified
            </CardTitle>
            <CardDescription>
              Your server-only BFF session, profile, settings, and privacy audit trail are live.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-[0.875rem] text-text-secondary">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <span>
                Consents recorded (Terms {ctx.profile.terms_version} · Privacy{' '}
                {ctx.profile.privacy_version})
              </span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <span>Journal AI access: {ctx.settings.ai_access_journal ? 'Enabled' : 'Off (default)'}</span>
            </div>
            <div className="pt-2">
              <Link
                href="/settings/profile"
                className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
              >
                Review profile &amp; privacy settings
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Dashboard Widgets Roadmap</CardTitle>
            <CardDescription>
              ORBIT never displays fabricated numbers — real widgets activate as each module ships.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-[0.875rem] text-text-secondary">
            <p>
              <strong className="text-text-primary">Phase 2:</strong> Today&apos;s tasks, upcoming
              events, habit summary, active goals, recent notes, configurable widget layout.
            </p>
            <p>
              <strong className="text-text-primary">Phase 3:</strong> Net position by currency,
              income vs expense, spending trends, savings progress, upcoming bills &amp; EMIs.
            </p>
            <p>
              <strong className="text-text-primary">Phase 4–5:</strong> Career progress, private
              journal summaries, and ORBIT AI weekly insights.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
