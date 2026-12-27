'use client';

import * as React from 'react';

/**
 * Registers the static-only ORBIT Service Worker across public & authenticated routes
 * so Android Chrome / Edge WebAPK installation (`beforeinstallprompt`) works from `/`
 * and `/download` as well as inside the workspace.
 */
export function PwaRegistrar() {
  React.useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      process.env.NODE_ENV === 'production'
    ) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
        // Ignore registration errors in private browsing or restricted WebViews.
      });
    }
  }, []);

  return null;
}
