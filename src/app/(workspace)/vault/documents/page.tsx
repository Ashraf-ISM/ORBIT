import type { Metadata } from 'next';
import { ModuleComingSoon } from '@/components/shared/module-coming-soon';

export const metadata: Metadata = {
  title: 'Documents — Vault',
};

export default function VaultDocumentsPage() {
  return (
    <ModuleComingSoon
      title="Private Document Storage"
      phase={4}
      description="Encrypted private file uploads (PDF, images, Office docs) with magic-byte validation, signed 60-second downloads, and storage quota meters."
      plannedCapabilities={[
        'Private bucket uploads via short-lived signed upload tokens (never public URLs)',
        'Server-side MIME & magic-byte validation with quota enforcement (ADR-13)',
        'Sandboxed PDF & image preview + folder organization',
        'AI document summarization & note conversion (Phase 5)',
      ]}
    />
  );
}
