'use client';

import * as React from 'react';
import { WifiOff } from 'lucide-react';

/**
 * Registers the static-only PWA service worker (ADR-09) and shows an explicit
 * offline banner whenever the browser loses connectivity.
 */
export function OfflineBanner() {
  const [isOffline, setIsOffline] = React.useState(false);

  React.useEffect(() => {
    const update = () => setIsOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);

    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Non-fatal if SW registration is blocked by browser privacy settings.
      });
    }

    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center justify-center gap-2 border-b border-warning/30 bg-warning-soft px-4 py-2 text-[0.8125rem] font-medium text-text-primary"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
      <span>You are offline — changes cannot be saved until your connection returns.</span>
    </div>
  );
}
