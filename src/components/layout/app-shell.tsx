'use client';

import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Briefcase,
  CalendarCheck,
  ChartLine,
  ChevronLeft,
  ChevronRight,
  Crown,
  LayoutGrid,
  Library,
  LogOut,
  Moon,
  MoreHorizontal,
  NotebookPen,
  Plus,
  Search,
  Settings,
  Smartphone,
  Sparkles,
  Sprout,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { WORKSPACE_NAV_ITEMS, type NavIconName } from '@/config/navigation';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { OfflineBanner } from '@/components/shared/offline-banner';
import { useOrbitTheme } from '@/components/shared/theme-provider';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { signOutAction } from '@/features/auth/server/actions';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import type { NotificationRow } from '@/features/notifications/server/queries';
import { cn } from '@/lib/utils/cn';

const GlobalSearchDialog = dynamic(
  () =>
    import('@/features/search/components/global-search-dialog').then(
      (mod) => mod.GlobalSearchDialog,
    ),
  { ssr: false },
);

const QuickAddDialog = dynamic(
  () =>
    import('@/features/dashboard/components/quick-add-dialog').then((mod) => mod.QuickAddDialog),
  { ssr: false },
);

const ContextualAiPanel = dynamic(
  () =>
    import('@/features/ai/components/contextual-ai-panel').then((mod) => mod.ContextualAiPanel),
  { ssr: false },
);

const ICON_MAP: Record<NavIconName, React.ComponentType<{ className?: string }>> = {
  LayoutGrid,
  Wallet,
  CalendarCheck,
  Sprout,
  Library,
  Briefcase,
  NotebookPen,
  Sparkles,
  ChartLine,
  Settings,
};

export interface AppShellProps {
  user: {
    displayName: string;
    email: string;
    planName: string;
  };
  notifications?: NotificationRow[];
  unreadNotificationsCount?: number;
  children: React.ReactNode;
}

export function AppShell({
  user,
  notifications = [],
  unreadNotificationsCount = 0,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const { theme, resolvedSystem, setTheme } = useOrbitTheme();
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [aiPanelOpen, setAiPanelOpen] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [quickAddOpen, setQuickAddOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const [pendingNav, setPendingNav] = React.useState<{ target: string; from: string } | null>(null);

  // Pure derived navigation state — clears automatically as soon as pathname updates
  const activePendingHref =
    pendingNav && pendingNav.from === pathname && pendingNav.target !== pathname
      ? pendingNav.target
      : null;

  const beginNav = (href: string) => {
    if (href === pathname) return;
    setPendingNav({ target: href, from: pathname });
  };

  // Global Cmd/Ctrl+K shortcut stays active even while GlobalSearchDialog is lazily loaded
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const effectiveDark = theme === 'dark' || (theme === 'system' && resolvedSystem === 'dark');

  const toggleLightDark = () => {
    setTheme(effectiveDark ? 'light' : 'dark');
  };

  const initials = React.useMemo(() => {
    const parts = user.displayName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'U';
    if (parts.length === 1) return (parts[0]?.[0] ?? 'U').toUpperCase();
    return `${parts[0]?.[0] ?? ''}${parts[parts.length - 1]?.[0] ?? ''}`.toUpperCase();
  }, [user.displayName]);

  const mobilePrimaryItems = React.useMemo(
    () => WORKSPACE_NAV_ITEMS.filter((item) => item.mobilePrimary),
    [],
  );
  const mobileOverflowItems = React.useMemo(
    () => WORKSPACE_NAV_ITEMS.filter((item) => !item.mobilePrimary),
    [],
  );

  const isActive = (href: string) => {
    if (activePendingHref) {
      return activePendingHref === href || activePendingHref.startsWith(`${href}/`);
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOutAction();
  };

  return (
    <div className="orbit-ambient-canvas relative flex min-h-dvh flex-col overflow-x-clip text-text-primary">
      {/* Instant top route progress bar on tab/link tap */}
      {activePendingHref ? (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-50 h-[3px] overflow-hidden"
        >
          <div className="orbit-route-progress h-full w-full bg-gradient-to-r from-sky-400 via-indigo-500 to-violet-500" />
        </div>
      ) : null}

      {/* Zero-blur desktop-only cosmic orbital light arc (keeps Android GPUs at 60/120fps) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 hidden overflow-hidden lg:block"
      >
        <div className="absolute -right-28 -top-36 h-[420px] w-[420px] rounded-full border border-indigo-400/20 bg-gradient-to-br from-sky-400/16 via-indigo-500/14 to-violet-500/10" />
      </div>

      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>
      <div className="relative z-40">
        <OfflineBanner />
      </div>

      <div className="relative z-10 flex flex-1">
        {/* Desktop Collapsible Frosted Glass Sidebar (>= lg) */}
        <aside
          aria-label="Workspace sidebar"
          className={cn(
            'orbit-glass-sidebar sticky top-0 hidden h-dvh shrink-0 flex-col transition-[width] duration-[var(--duration-base)] ease-[var(--ease-standard)] lg:flex',
            sidebarCollapsed ? 'w-[76px]' : 'w-[252px]',
          )}
        >
          <div className="flex h-16 items-center justify-between px-4">
            <Link
              href="/dashboard"
              aria-label="ORBIT Dashboard"
              className="flex items-center overflow-hidden"
            >
              <OrbitLogo showWordmark={!sidebarCollapsed} size={26} />
            </Link>
            <Button
              variant="ghost"
              size="icon"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!sidebarCollapsed}
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="h-8 w-8 min-h-8 min-w-8 rounded-full hover:bg-white/10"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>

          <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-2">
            <ul className="space-y-1.5">
              {WORKSPACE_NAV_ITEMS.map((item) => {
                const Icon = ICON_MAP[item.icon];
                const active = isActive(item.href);
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={() => beginNav(item.href)}
                      aria-current={active ? 'page' : undefined}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={cn(
                        'group flex min-h-10 items-center gap-3 rounded-[12px] px-3 text-[0.875rem] font-medium transition-all duration-[var(--duration-fast)]',
                        active
                          ? 'orbit-nav-active text-text-primary'
                          : 'border border-transparent text-text-secondary hover:border-border/50 hover:bg-surface-sunken/50 hover:text-text-primary',
                        sidebarCollapsed && 'justify-center px-0',
                      )}
                    >
                      <Icon
                        className={cn(
                          'h-[18px] w-[18px] shrink-0 transition-transform duration-[var(--duration-fast)] group-hover:scale-105',
                          active ? 'text-primary' : 'text-text-secondary group-hover:text-text-primary',
                        )}
                        aria-hidden="true"
                      />
                      {!sidebarCollapsed ? <span className="truncate">{item.label}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Bottom Settings, Sign Out & Frosted Profile Plan Card */}
          <div className="space-y-2 border-t border-border/40 p-3">
            <Link
              href="/settings/profile"
              aria-current={isActive('/settings') ? 'page' : undefined}
              title={sidebarCollapsed ? 'Settings' : undefined}
              className={cn(
                'flex min-h-9 items-center gap-3 rounded-[11px] px-3 text-[0.8125rem] font-medium transition-all',
                isActive('/settings')
                  ? 'orbit-nav-active text-text-primary'
                  : 'border border-transparent text-text-secondary hover:border-border/50 hover:bg-surface-sunken/50 hover:text-text-primary',
                sidebarCollapsed && 'justify-center px-0',
              )}
            >
              <Settings className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
              {!sidebarCollapsed ? <span>Settings</span> : null}
            </Link>

            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              title={sidebarCollapsed ? 'Sign out' : undefined}
              className={cn(
                'flex min-h-9 w-full cursor-pointer items-center gap-3 rounded-[11px] border border-transparent px-3 text-[0.8125rem] font-medium text-text-secondary transition-colors hover:border-border/50 hover:bg-surface-sunken/50 hover:text-text-primary disabled:opacity-50',
                sidebarCollapsed && 'justify-center px-0',
              )}
            >
              <LogOut className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
              {!sidebarCollapsed ? <span>{signingOut ? 'Signing out…' : 'Sign out'}</span> : null}
            </button>

            {/* User & Plan Glass Card (matching Reference Image 4 bottom-left rail) */}
            <Link
              href="/settings/billing"
              aria-label={`${user.displayName} — ${user.planName} Plan`}
              className={cn(
                'orbit-glass orbit-glass-hover mt-1 flex items-center gap-2.5 rounded-[14px] p-2.5',
                sidebarCollapsed && 'justify-center p-2',
              )}
            >
              <span
                aria-hidden="true"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-500 text-xs font-bold text-white shadow-[0_0_12px_rgb(99_102_241/0.45)]"
              >
                {initials}
              </span>
              {!sidebarCollapsed ? (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.8125rem] font-semibold text-text-primary">
                    {user.displayName}
                  </p>
                  <p className="flex items-center gap-1 text-[0.6875rem] font-medium text-text-secondary">
                    <span>{user.planName} Plan</span>
                    {user.planName !== 'Free' ? (
                      <Crown className="h-3 w-3 text-accent-ai" aria-hidden="true" />
                    ) : null}
                  </p>
                </div>
              ) : null}
            </Link>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Global Frosted Glass Top Bar */}
          <header className="orbit-glass-topbar sticky top-0 z-30 flex h-16 items-center justify-between gap-3 px-4 lg:px-8">
            <div className="flex items-center gap-3 lg:hidden">
              <Link href="/dashboard" aria-label="ORBIT Dashboard">
                <OrbitLogo showWordmark size={23} />
              </Link>
            </div>

            {/* Wide Frosted Search Bar Pill (Reference Image 4) */}
            <div className="hidden max-w-md flex-1 items-center gap-2 lg:flex">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="orbit-glass orbit-glass-hover flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-full px-4 text-[0.8125rem] text-text-secondary hover:text-text-primary"
                aria-label="Open global search (Ctrl+K)"
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  <Search className="h-4 w-4 shrink-0 text-text-tertiary" aria-hidden="true" />
                  <span className="truncate">Search or ask ORBIT…</span>
                </span>
                <kbd className="rounded-md border border-border/70 bg-surface-sunken/70 px-1.5 py-0.5 font-mono text-[0.6875rem] text-text-tertiary">
                  Ctrl K
                </kbd>
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Search workspace"
                onClick={() => setSearchOpen(true)}
                className="h-9 w-9 min-h-9 min-w-9 rounded-full lg:hidden"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </Button>

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setQuickAddOpen(true)}
                aria-label="Quick add item"
                className="rounded-full bg-gradient-to-r from-indigo-500 via-primary to-violet-500 text-white shadow-[0_6px_18px_-4px_rgb(99_102_241/0.55)] hover:opacity-95"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Quick add</span>
              </Button>

              <NotificationBell
                initialItems={notifications}
                initialUnreadCount={unreadNotificationsCount}
              />

              {/* Quick Theme Toggle (Dark / Light) right in the top bar (Reference Image 4) */}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={toggleLightDark}
                aria-label={effectiveDark ? 'Switch to light theme' : 'Switch to dark theme'}
                title={effectiveDark ? 'Switch to light theme' : 'Switch to dark theme'}
                className="h-9 w-9 min-h-9 min-w-9 rounded-full"
              >
                {effectiveDark ? (
                  <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
                ) : (
                  <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
                )}
              </Button>

              <Button
                variant={aiPanelOpen ? 'ai' : 'secondary'}
                size="sm"
                aria-expanded={aiPanelOpen}
                aria-controls="orbit-ai-panel"
                onClick={() => setAiPanelOpen((v) => !v)}
                className={cn(
                  'hidden rounded-full lg:inline-flex',
                  !aiPanelOpen && 'orbit-glass orbit-glass-hover border-border/70 bg-transparent',
                )}
              >
                <Sparkles className="h-4 w-4 text-accent-ai" aria-hidden="true" />
                <span>ORBIT AI</span>
              </Button>

              <Link
                href="/settings/profile"
                aria-label={`Account settings for ${user.displayName}`}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-sky-400 via-indigo-500 to-violet-500 text-xs font-bold text-white shadow-[0_0_14px_rgb(99_102_241/0.45)] transition-transform duration-[var(--duration-fast)] hover:scale-105"
              >
                {initials}
              </Link>
            </div>
          </header>

          {/* Page Content */}
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 outline-none md:px-6 lg:px-8 lg:pb-12"
          >
            {children}
          </main>
        </div>

        {/* Desktop Contextual AI Glass Panel Slot */}
        {aiPanelOpen ? (
          <aside
            id="orbit-ai-panel"
            aria-label="ORBIT AI assistant panel"
            className="orbit-glass sticky top-0 hidden h-dvh w-[380px] shrink-0 flex-col rounded-none border-y-0 border-r-0 lg:flex"
          >
            <div className="flex h-16 items-center justify-between border-b border-border/50 px-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent-ai" aria-hidden="true" />
                <span className="text-[0.875rem] font-semibold text-text-primary">ORBIT AI</span>
                <Badge variant="ai">Assistant</Badge>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close AI panel"
                onClick={() => setAiPanelOpen(false)}
                className="h-8 w-8 min-h-8 min-w-8 rounded-full"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <ContextualAiPanel />
          </aside>
        ) : null}
      </div>

      {/* Mobile Frosted Bottom Navigation (< lg) — Native-Sized Touch Targets & Instant Feedback */}
      <nav
        aria-label="Mobile primary"
        className="orbit-glass-bottombar fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {mobilePrimaryItems.map((item) => {
            const Icon = ICON_MAP[item.icon];
            const active = isActive(item.href);
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  prefetch
                  onClick={() => beginNav(item.href)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-[60px] flex-col items-center justify-center gap-1 px-1 py-1.5 text-[0.75rem] font-semibold transition-colors active:scale-95',
                    active ? 'text-primary' : 'text-text-secondary',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                      active && 'orbit-nav-active text-primary dark:text-white',
                    )}
                  >
                    <Icon className="h-[20px] w-[20px]" aria-hidden="true" />
                  </span>
                  <span className="leading-none">{item.shortLabel}</span>
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-controls="mobile-more-sheet"
              onClick={() => setMoreOpen((v) => !v)}
              className={cn(
                'flex min-h-[60px] w-full cursor-pointer flex-col items-center justify-center gap-1 px-1 py-1.5 text-[0.75rem] font-semibold active:scale-95',
                moreOpen ? 'text-primary' : 'text-text-secondary',
              )}
            >
              <span
                className={cn(
                  'flex h-7 w-12 items-center justify-center rounded-full transition-colors',
                  moreOpen && 'orbit-nav-active text-primary dark:text-white',
                )}
              >
                <MoreHorizontal className="h-[20px] w-[20px]" aria-hidden="true" />
              </span>
              <span className="leading-none">More</span>
            </button>
          </li>
        </ul>
      </nav>

      {/* Mobile Overflow Frosted Sheet */}
      {moreOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMoreOpen(false)}
          />
          <div
            id="mobile-more-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="More destinations"
            className="orbit-glass absolute inset-x-0 bottom-0 rounded-t-[24px] rounded-b-none p-5"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[0.9375rem] font-semibold">More</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close menu"
                onClick={() => setMoreOpen(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <ul className="grid grid-cols-2 gap-2">
              {mobileOverflowItems.map((item) => {
                const Icon = ICON_MAP[item.icon];
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      className="orbit-glass orbit-glass-hover flex min-h-11 items-center gap-2.5 rounded-[12px] px-3 text-[0.875rem] font-medium text-text-primary"
                    >
                      <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
              <li>
                <Link
                  href="/download"
                  onClick={() => setMoreOpen(false)}
                  className="orbit-glass orbit-glass-hover flex min-h-11 items-center gap-2.5 rounded-[12px] px-3 text-[0.875rem] font-medium text-text-primary"
                >
                  <Smartphone className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Install App</span>
                </Link>
              </li>
              <li>
                <Link
                  href="/settings/profile"
                  onClick={() => setMoreOpen(false)}
                  className="orbit-glass orbit-glass-hover flex min-h-11 items-center gap-2.5 rounded-[12px] px-3 text-[0.875rem] font-medium text-text-primary"
                >
                  <Settings className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Settings</span>
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  disabled={signingOut}
                  onClick={() => void handleSignOut()}
                  className="orbit-glass flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[12px] px-3 text-[0.875rem] font-medium text-danger"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
                </button>
              </li>
            </ul>
          </div>
        </div>
      ) : null}
      {searchOpen ? <GlobalSearchDialog open={searchOpen} onOpenChange={setSearchOpen} /> : null}
      {quickAddOpen ? <QuickAddDialog open={quickAddOpen} onOpenChange={setQuickAddOpen} /> : null}
    </div>
  );
}
