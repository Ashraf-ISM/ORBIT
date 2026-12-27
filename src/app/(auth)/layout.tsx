import Link from 'next/link';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { OfflineBanner } from '@/components/shared/offline-banner';
import { ThemeToggleButton } from '@/components/shared/theme-toggle-button';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="orbit-ambient-canvas relative flex min-h-dvh flex-col overflow-x-clip text-text-primary">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-40 -right-40 hidden h-[34rem] w-[34rem] rounded-full border border-indigo-400/20 bg-gradient-to-br from-sky-500/15 via-indigo-500/10 to-violet-500/15 md:block dark:border-sky-300/20 dark:from-sky-400/20 dark:via-indigo-500/15 dark:to-violet-600/20"
      />
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>
      <OfflineBanner />
      <header className="orbit-glass-topbar sticky top-0 z-20 flex h-16 items-center justify-between px-4 sm:px-6">
        <div className="w-10" aria-hidden="true" />
        <Link href="/" aria-label="ORBIT Home">
          <OrbitLogo size={26} />
        </Link>
        <ThemeToggleButton />
      </header>
      <main
        id="main-content"
        tabIndex={-1}
        className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 outline-none"
      >
        {children}
      </main>
    </div>
  );
}
