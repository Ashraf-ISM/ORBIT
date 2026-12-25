'use client';

import * as React from 'react';
import { ErrorState } from '@/components/shared/error-state';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl items-center justify-center p-6">
      <ErrorState
        title="Unable to load this page"
        message="An unexpected error occurred. Try again or return to your workspace."
        requestId={error.digest}
        onRetry={reset}
      />
    </main>
  );
}
