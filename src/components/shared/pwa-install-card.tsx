'use client';

import * as React from 'react';
import { CheckCircle2, Download, Share, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function subscribeStandalone(callback: () => void) {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia('(display-mode: standalone)');
  mq.addEventListener('change', callback);
  return () => mq.removeEventListener('change', callback);
}

function getStandaloneSnapshot(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneMq = window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const twaReferrer = document.referrer.startsWith('android-app://');
  return standaloneMq || iosStandalone || twaReferrer;
}

function getServerStandaloneSnapshot(): boolean {
  return false;
}

export function PwaInstallCard({ apkDownloadUrl }: { apkDownloadUrl?: string | null }) {
  const isStandalone = React.useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    getServerStandaloneSnapshot,
  );
  const [deferredPrompt, setDeferredPrompt] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [installedNow, setInstalledNow] = React.useState(false);
  const [installing, setInstalling] = React.useState(false);

  React.useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalledNow(true);
      setDeferredPrompt(null);
      toast.success('ORBIT installed on your device!');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    setInstalling(true);
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstalledNow(true);
      }
      setDeferredPrompt(null);
    } finally {
      setInstalling(false);
    }
  };

  const runningAsApp = isStandalone || installedNow;

  return (
    <div className="orbit-glass-strong space-y-5 rounded-[22px] p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/icons/icon-192.png"
            alt="ORBIT Android App Icon"
            width={64}
            height={64}
            className="h-16 w-16 rounded-[18px] shadow-[var(--shadow-2)]"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-text-primary">ORBIT for Android</h2>
              {runningAsApp ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Installed
                </Badge>
              ) : (
                <Badge variant="primary">Android App &amp; PWA</Badge>
              )}
            </div>
            <p className="mt-0.5 text-sm text-text-secondary">
              Full-screen glassmorphism workspace · Home screen shortcuts · Offline Quick-Add
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {runningAsApp ? (
            <span className="orbit-glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              Running as installed app
            </span>
          ) : deferredPrompt ? (
            <Button
              type="button"
              size="lg"
              disabled={installing}
              onClick={() => void handleInstallClick()}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{installing ? 'Installing…' : 'Install ORBIT App'}</span>
            </Button>
          ) : null}

          {apkDownloadUrl ? (
            <a
              href={apkDownloadUrl}
              download
              className={buttonVariants({
                variant: deferredPrompt ? 'secondary' : 'primary',
                size: 'lg',
              })}
            >
              <Smartphone className="h-4 w-4" aria-hidden="true" />
              <span>Download Signed APK</span>
            </a>
          ) : null}
        </div>
      </div>

      {!runningAsApp && !deferredPrompt ? (
        <div className="grid gap-3 pt-1 sm:grid-cols-2">
          <div className="orbit-glass-subtle rounded-[14px] p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Smartphone className="h-4 w-4 text-primary" aria-hidden="true" />
              Install directly on Android (Chrome / Edge / Brave)
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-text-secondary">
              <li>Open your deployed HTTPS ORBIT URL in Chrome on your Android phone.</li>
              <li>
                Tap the <strong className="text-text-primary">⋮ menu</strong> in the top-right
                corner.
              </li>
              <li>
                Tap <strong className="text-text-primary">Install app</strong> (Android creates a
                native WebAPK in your App Drawer with zero browser bar).
              </li>
            </ol>
          </div>

          <div className="orbit-glass-subtle rounded-[14px] p-4">
            <p className="flex items-center gap-2 text-sm font-semibold text-text-primary">
              <Share className="h-4 w-4 text-accent-ai" aria-hidden="true" />
              Install on iPhone / iPad (Safari)
            </p>
            <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-text-secondary">
              <li>Open your deployed HTTPS ORBIT URL in Safari.</li>
              <li>
                Tap the <strong className="text-text-primary">Share</strong> button at the bottom.
              </li>
              <li>
                Scroll down and tap{' '}
                <strong className="text-text-primary">Add to Home Screen</strong>.
              </li>
            </ol>
          </div>
        </div>
      ) : null}
    </div>
  );
}
