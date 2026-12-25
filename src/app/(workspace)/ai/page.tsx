import type { Metadata } from 'next';
import { ModuleComingSoon } from '@/components/shared/module-coming-soon';

export const metadata: Metadata = { title: 'ORBIT AI' };

export default function AiPage() {
  return (
    <ModuleComingSoon
      title="ORBIT AI"
      description="Permission-scoped assistant with read tools and human-confirmed write previews."
      phase={5}
      plannedCapabilities={[
        'Natural-language transaction entry with mandatory preview & confirmation',
        'Cross-module summaries strictly within granted privacy scopes',
        'Weekly planning & study-plan task draft checklists',
        'Transparent monthly quota tracking & conversation deletion controls',
      ]}
    />
  );
}
