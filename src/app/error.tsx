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

export default function RouteError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = extractDigest(error);

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 p-6">
      <ErrorState
        title="Unable to load this page"
        message="An unexpected error occurred. Try again or return to ORBIT."
        requestId={digest}
        onRetry={retry}
      />
      <Link href="/" className={buttonVariants({ variant: 'ghost' })}>
        Back to ORBIT
      </Link>
    </main>
  );
}
