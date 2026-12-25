import Link from 'next/link';
import { Layers, ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/shared/page-header';

export interface ModuleComingSoonProps {
  title: string;
  description: string;
  phase: number;
  plannedCapabilities: readonly string[];
}

/**
 * Honest Phase 1 placeholder shell for upcoming modules (12-roadmap.md task 1.4).
 * Never presents fake data or dead interactive controls.
 */
export function ModuleComingSoon({
  title,
  description,
  phase,
  plannedCapabilities,
}: ModuleComingSoonProps) {
  return (
    <div>
      <PageHeader
        title={title}
        description={description}
        actions={<Badge variant="primary">Scheduled for Phase {phase}</Badge>}
      />

      <Card>
        <CardContent className="p-6">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-primary">
              <Layers className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-3">
              <div>
                <h2 className="text-[1.0625rem] font-semibold text-text-primary">
                  Phase 1 Foundation Active
                </h2>
                <p className="mt-1 text-[0.875rem] text-text-secondary">
                  This workspace route is wired into ORBIT&apos;s authenticated navigation shell.
                  End-to-end persistence, validation, RLS policies, and UI for {title} will ship in{' '}
                  <strong>Phase {phase}</strong>.
                </p>
              </div>
              <ul className="grid gap-2 text-[0.875rem] text-text-secondary sm:grid-cols-2">
                {plannedCapabilities.map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-2 rounded-[10px] border border-border bg-surface-sunken/60 px-3 py-2"
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/settings/profile"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] border border-border bg-surface px-4 text-[0.875rem] font-medium text-text-primary hover:bg-surface-sunken"
                >
                  Configure profile &amp; preferences
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/design-system"
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[10px] px-3 text-[0.875rem] font-medium text-primary hover:underline"
                >
                  Open Step 2 Design Workbench
                </Link>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
