import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  CloudDownload,
  Lock,
  Smartphone,
  Sparkles,
  WifiOff,
  Zap,
} from 'lucide-react';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { ThemeToggleButton } from '@/components/shared/theme-toggle-button';
import { PwaInstallCard } from '@/components/shared/pwa-install-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  DEFAULT_ANDROID_PACKAGE_NAME,
  parseSha256Fingerprints,
} from '@/lib/pwa/android';

export const metadata: Metadata = {
  title: 'Get Android App',
  description:
    'Install ORBIT on your Android phone today as a native full-screen app or package as a signed Google Play Store Android App Bundle (.aab).',
};

const MOBILE_CAPABILITIES = [
  {
    icon: Smartphone,
    title: 'Full-screen Glassmorphism UI',
    body: 'Runs in standalone mode with zero browser chrome, adaptive Android launcher icons, and safe-area gesture navigation support.',
  },
  {
    icon: Zap,
    title: 'Android App Shortcuts',
    body: 'Long-press the ORBIT icon on your Android home screen to jump straight to Dashboard, Finance, Today’s Tasks, or ORBIT AI.',
  },
  {
    icon: WifiOff,
    title: 'Offline Quick-Add Queue',
    body: 'Capture tasks and notes even on trains or spotty mobile networks — safely stored in IndexedDB and synced on reconnect.',
  },
  {
    icon: Lock,
    title: 'Same Private Security Model',
    body: 'Server-verified httpOnly sessions, PostgreSQL Row Level Security, and Google Digital Asset Links for borderless Play Store verification.',
  },
] as const;

export default function DownloadAppPage() {
  const apkDownloadUrl = process.env.NEXT_PUBLIC_ANDROID_APK_URL?.trim() || null;
  const packageName =
    process.env.ANDROID_APP_PACKAGE_NAME?.trim() || DEFAULT_ANDROID_PACKAGE_NAME;
  const fingerprints = parseSha256Fingerprints(process.env.ANDROID_SHA256_CERT_FINGERPRINTS);
  const twaVerified = fingerprints.length > 0;

  return (
    <div className="orbit-ambient-canvas relative flex min-h-dvh flex-col overflow-x-clip text-text-primary">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-48 -right-40 hidden h-[36rem] w-[36rem] rounded-full border border-indigo-400/20 bg-gradient-to-br from-sky-500/15 via-indigo-500/10 to-violet-500/18 lg:block dark:border-sky-300/20 dark:from-sky-400/22 dark:via-indigo-500/16 dark:to-violet-600/22"
      />

      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="orbit-glass-topbar sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="ORBIT Home">
            <OrbitLogo size={26} />
          </Link>
          <nav aria-label="Public" className="flex items-center gap-2.5">
            <Link
              href="/pricing"
              className="hidden rounded-lg px-2.5 py-1.5 text-sm font-medium text-text-secondary hover:text-text-primary sm:inline"
            >
              Pricing
            </Link>
            <ThemeToggleButton className="h-9 w-9" />
            <Link
              href="/dashboard"
              className="orbit-btn-primary inline-flex min-h-9 items-center gap-1.5 rounded-[10px] px-4 text-sm font-medium"
            >
              <span>Open Workspace</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </nav>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="relative z-10 mx-auto w-full max-w-5xl flex-1 space-y-10 px-4 py-12 outline-none sm:px-6"
      >
        <div className="max-w-2xl space-y-4">
          <div className="orbit-glass-pill inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-medium text-primary dark:text-indigo-200">
            <Sparkles className="h-3.5 w-3.5 text-accent-ai" aria-hidden="true" />
            <span>Android Mobile App · Play Store Ready</span>
          </div>
          <h1 className="text-[2.125rem] font-bold leading-tight tracking-tight text-text-primary sm:text-[2.75rem]">
            Install ORBIT on your{' '}
            <span className="orbit-text-gradient">Android phone.</span>
          </h1>
          <p className="text-[1rem] leading-relaxed text-text-secondary">
            Use ORBIT right now as an installable Android app with zero app-store wait, download a
            signed <code className="font-mono text-xs">.apk</code>, or ship the signed{' '}
            <code className="font-mono text-xs">.aab</code> bundle directly to the Google Play
            Store via Trusted Web Activity (TWA).
          </p>
        </div>

        {/* Live Install Prompt + Direct APK Card */}
        <PwaInstallCard apkDownloadUrl={apkDownloadUrl} />

        {/* 4 Mobile Capabilities */}
        <div className="grid gap-4 sm:grid-cols-2">
          {MOBILE_CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <Card key={cap.title} className="orbit-glass-hover">
                <CardContent className="flex items-start gap-3.5 p-5">
                  <div className="orbit-glass-pill flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-primary">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-text-primary">{cap.title}</h2>
                    <p className="mt-1 text-sm leading-relaxed text-text-secondary">{cap.body}</p>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Google Play Store TWA Status Card */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <CloudDownload className="h-4 w-4 text-primary" aria-hidden="true" />
                Google Play Store Packaging (Trusted Web Activity)
              </CardTitle>
              <Badge variant={twaVerified ? 'success' : 'default'}>
                {twaVerified ? (
                  <>
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Digital Asset Links active
                  </>
                ) : (
                  'Awaiting Play signing SHA-256'
                )}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-text-secondary">
            <p>
              ORBIT ships with a Google Play–compliant <code className="font-mono text-xs">manifest.webmanifest</code>{' '}
              (192 px &amp; 512 px adaptive maskable PNG icons), automated cloud{' '}
              <code className="font-mono text-xs">.apk</code> / <code className="font-mono text-xs">.aab</code>{' '}
              builds via GitHub Actions, and a live Digital Asset Links endpoint at{' '}
              <Link
                href="/.well-known/assetlinks.json"
                className="font-mono text-xs font-medium text-primary hover:underline"
              >
                /.well-known/assetlinks.json
              </Link>
              .
            </p>
            <div className="orbit-glass-subtle grid gap-2 rounded-[13px] p-3.5 text-xs sm:grid-cols-2">
              <div>
                <span className="text-text-tertiary">Android Package ID</span>
                <p className="mt-0.5 font-mono font-semibold text-text-primary">{packageName}</p>
              </div>
              <div>
                <span className="text-text-tertiary">Verified SHA-256 Fingerprints</span>
                <p className="mt-0.5 font-mono font-semibold text-text-primary">
                  {twaVerified ? `${fingerprints.length} configured` : 'Set ANDROID_SHA256_CERT_FINGERPRINTS'}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>

      <footer className="orbit-glass-topbar relative z-10 border-t border-b-0 py-6">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-text-secondary sm:px-6">
          <span>© {new Date().getFullYear()} ORBIT.</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/" className="hover:text-text-primary">
              Home
            </Link>
            <Link href="/pricing" className="hover:text-text-primary">
              Pricing
            </Link>
            <Link href="/privacy" className="hover:text-text-primary">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-text-primary">
              Terms of Service
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
