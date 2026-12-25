import type { Metadata } from 'next';
import { ModuleComingSoon } from '@/components/shared/module-coming-soon';

export const metadata: Metadata = { title: 'Vault' };

export default function VaultPage() {
  return (
    <ModuleComingSoon
      title="Vault — Notes & Documents"
      description="Private personal knowledge base with markdown notes and encrypted private document storage."
      phase={2}
      plannedCapabilities={[
        'Markdown-first rich editor with safe conflict-checked autosave (Phase 2)',
        'Nested folders, pinning, favorites, tags & full-text search (Phase 2)',
        'Private document storage with magic-byte checks & 60 s signed URLs (Phase 4)',
        'Consent-gated AI summarization & Q&A on selected documents (Phase 5)',
      ]}
    />
  );
}
