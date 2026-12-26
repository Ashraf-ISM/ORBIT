'use client';

import * as React from 'react';
import Link from 'next/link';

function extractDigest(error: unknown): string | undefined {
  if (error instanceof Error && 'digest' in error) {
    const digest = (error as Error & { digest?: unknown }).digest;
    return typeof digest === 'string' ? digest : undefined;
  }
  return undefined;
}

/**
 * Root-layout fatal error boundary (Next.js 16 `global-error.tsx`).
 * Renders its own self-contained HTML document with accessible light/dark fallback styling.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const digest = extractDigest(error);

  return (
    <html lang="en">
      <head>
        <title>Something went wrong | ORBIT</title>
        <meta name="color-scheme" content="light dark" />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1.5rem',
          fontFamily:
            'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          backgroundColor: 'Canvas',
          color: 'CanvasText',
        }}
      >
        <main
          role="alert"
          style={{
            maxWidth: '30rem',
            width: '100%',
            borderRadius: '14px',
            border: '1px solid color-mix(in srgb, CanvasText 16%, transparent)',
            padding: '2rem',
            textAlign: 'center',
          }}
        >
          <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 600 }}>
            ORBIT ran into an unexpected error
          </h1>
          <p
            style={{
              marginTop: '0.75rem',
              marginBottom: 0,
              fontSize: '0.9375rem',
              opacity: 0.78,
              lineHeight: 1.5,
            }}
          >
            Your saved data is safe. Try reloading this view or return to the home screen.
          </p>
          {digest ? (
            <p
              style={{
                marginTop: '0.75rem',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                fontSize: '0.75rem',
                opacity: 0.65,
              }}
            >
              Reference: {digest}
            </p>
          ) : null}
          <div
            style={{
              marginTop: '1.5rem',
              display: 'flex',
              justifyContent: 'center',
              gap: '0.75rem',
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              onClick={() => retry()}
              style={{
                minHeight: '40px',
                padding: '0 1rem',
                borderRadius: '10px',
                border: 'none',
                backgroundColor: '#4652d6',
                color: '#ffffff',
                fontSize: '0.875rem',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Try again
            </button>
            <Link
              href="/dashboard"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: '40px',
                padding: '0 1rem',
                borderRadius: '10px',
                border: '1px solid color-mix(in srgb, CanvasText 22%, transparent)',
                color: 'inherit',
                textDecoration: 'none',
                fontSize: '0.875rem',
                fontWeight: 500,
              }}
            >
              Back to Dashboard
            </Link>
          </div>
        </main>
      </body>
    </html>
  );
}
