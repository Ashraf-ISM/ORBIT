import type { Metadata } from 'next';
import Link from 'next/link';
import { WifiOff } from 'lucide-react';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { Card, CardContent } from '@/components/ui/card';

export const metadata: Metadata = {
  title: 'Offline',
};

export default function OfflinePage() {
  return (
    <div className="orbit-ambient-canvas min-h-dvh">
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center p-6 text-center">
        <OrbitLogo size={28} />
        <Card className="mt-8 w-full">
          <CardContent className="flex flex-col items-center py-10">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-warning/30 bg-warning-soft text-warning">
              <WifiOff className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-[1.25rem] font-semibold text-text-primary">You&apos;re offline</h1>
            <p className="mt-2 text-[0.875rem] text-text-secondary">
              ORBIT needs an internet connection to load live workspace data. Any Quick-Add Tasks or
              Notes you queued while already in the app are stored safely in your browser and will
              sync automatically once you reconnect.
            </p>
            <Link
              href="/dashboard"
              className="orbit-btn-primary mt-6 inline-flex min-h-10 items-center justify-center rounded-[11px] px-5 text-[0.875rem] font-medium"
            >
              Try reconnecting
            </Link>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
