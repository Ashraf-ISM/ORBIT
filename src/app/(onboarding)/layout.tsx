import Link from 'next/link';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { OfflineBanner } from '@/components/shared/offline-banner';
import { ThemeToggleButton } from '@/components/shared/theme-toggle-button';

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="orbit-ambient-canvas relative flex min-h-dvh flex-col overflow-x-clip text-text-primary">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>
      <OfflineBanner />
      <header className="orbit-glass-topbar sticky top-0 z-20 flex h-16 items-center justify-between px-4 sm:px-6">
        <div className="w-10" aria-hidden="true" />
        <Link href="/dashboard" aria-label="ORBIT">
          <OrbitLogo size={26} />
        </Link>
        <ThemeToggleButton />
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="relative z-10 mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-10 outline-none"
      >
        {children}
      </main>
    </div>
  );
}
