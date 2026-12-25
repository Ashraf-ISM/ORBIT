import type { Metadata } from 'next';
import { ModuleComingSoon } from '@/components/shared/module-coming-soon';

export const metadata: Metadata = { title: 'Analytics' };

export default function AnalyticsPage() {
  return (
    <ModuleComingSoon
      title="Personal Analytics"
      description="Cross-module view of financial cash flow, habit consistency, task completion, and goal momentum."
      phase={3}
      plannedCapabilities={[
        'Reconciled per-currency spending & savings trends (Phase 3)',
        'Habit consistency & goal completion analytics (Phase 2)',
        'Accessible charts with View-as-Table alternatives',
        'Period-over-period comparisons',
      ]}
    />
  );
}
