import Link from 'next/link';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { OfflineBanner } from '@/components/shared/offline-banner';

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-text-primary">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>
      <OfflineBanner />
      <header className="flex h-16 items-center justify-center border-b border-border/60 bg-surface/80 px-4">
        <Link href="/dashboard" aria-label="ORBIT">
          <OrbitLogo size={24} />
        </Link>
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-10 outline-none"
      >
        {children}
      </main>
    </div>
  );
}
