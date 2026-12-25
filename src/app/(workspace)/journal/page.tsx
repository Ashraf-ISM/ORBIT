import type { Metadata } from 'next';
import { ModuleComingSoon } from '@/components/shared/module-coming-soon';

export const metadata: Metadata = { title: 'Journal' };

export default function JournalPage() {
  return (
    <ModuleComingSoon
      title="Private Journal"
      description="A calm, date-organized reflection space excluded from AI processing by default."
      phase={4}
      plannedCapabilities={[
        'Daily markdown entries with optional mood labels & tags',
        'Month calendar view, favorites & search',
        'Markdown ZIP and JSON export',
        'Strict opt-in AI control (off by default)',
      ]}
    />
  );
}
