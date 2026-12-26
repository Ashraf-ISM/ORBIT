'use client';

import * as React from 'react';
import Link from 'next/link';
import { ErrorState } from '@/components/shared/error-state';
import { buttonVariants } from '@/components/ui/button';

function extractDigest(error: unknown): string | undefined {
  if (error instanceof Error && 'digest' in error) {
    const digest = (error as Error & { digest?: unknown }).digest;
    return typeof digest === 'string' ? digest : undefined;
  }
  return undefined;
}

/**
 * Workspace-scoped error boundary so a module failure preserves sidebar navigation
 * and lets the user retry or navigate safely to another module.
 */
export default function WorkspaceError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = extractDigest(error);

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center justify-center gap-4 py-12">
      <ErrorState
        title="This workspace view couldn’t load"
        message="Something went wrong while loading this section. Your saved data is unaffected — try again or return to your dashboard."
        requestId={digest}
        onRetry={retry}
        className="w-full"
      />
      <Link href="/dashboard" className={buttonVariants({ variant: 'ghost' })}>
        Go to Dashboard
      </Link>
    </div>
  );
}
