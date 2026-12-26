'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Briefcase,
  CalendarCheck,
  ChartLine,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Library,
  LogOut,
  MoreHorizontal,
  NotebookPen,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sprout,
  Wallet,
  X,
} from 'lucide-react';
import { WORKSPACE_NAV_ITEMS, type NavIconName } from '@/config/navigation';
import { OrbitLogo } from '@/components/shared/orbit-logo';
import { OfflineBanner } from '@/components/shared/offline-banner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { signOutAction } from '@/features/auth/server/actions';
import { GlobalSearchDialog } from '@/features/search/components/global-search-dialog';
import { NotificationBell } from '@/features/notifications/components/notification-bell';
import { QuickAddDialog } from '@/features/dashboard/components/quick-add-dialog';
import type { NotificationRow } from '@/features/notifications/server/queries';
import { cn } from '@/lib/utils/cn';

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
  const [sidebarCollapsed, setSidebarCollapsed] = React.useState(false);
  const [aiPanelOpen, setAiPanelOpen] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const [quickAddOpen, setQuickAddOpen] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);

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

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const handleSignOut = async () => {
    setSigningOut(true);
    await signOutAction();
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background text-text-primary">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>
      <OfflineBanner />

      <div className="flex flex-1">
        {/* Desktop Collapsible Sidebar (>= lg) */}
        <aside
          aria-label="Workspace sidebar"
          className={cn(
            'hidden shrink-0 flex-col border-r border-border bg-surface transition-[width] duration-[var(--duration-base)] ease-[var(--ease-standard)] lg:flex',
            sidebarCollapsed ? 'w-[72px]' : 'w-[264px]',
          )}
        >
          <div className="flex h-15 items-center justify-between border-b border-border/70 px-4">
            <Link
              href="/dashboard"
              aria-label="ORBIT Dashboard"
              className="flex items-center overflow-hidden"
            >
              <OrbitLogo showWordmark={!sidebarCollapsed} size={24} />
            </Link>
            <Button
              variant="ghost"
              size="icon"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!sidebarCollapsed}
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="h-8 w-8 min-h-8 min-w-8"
            >
              {sidebarCollapsed ? (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              )}
            </Button>
          </div>

          <nav aria-label="Primary" className="flex-1 overflow-y-auto p-2.5">
            <ul className="space-y-1">
              {WORKSPACE_NAV_ITEMS.map((item) => {
                const Icon = ICON_MAP[item.icon];
                const active = isActive(item.href);
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      title={sidebarCollapsed ? item.label : undefined}
                      className={cn(
                        'flex min-h-10 items-center gap-3 rounded-[10px] px-3 text-[0.875rem] font-medium transition-colors duration-[var(--duration-fast)]',
                        active
                          ? 'bg-primary-soft text-primary'
                          : 'text-text-secondary hover:bg-surface-sunken hover:text-text-primary',
                        sidebarCollapsed && 'justify-center px-0',
                      )}
                    >
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      {!sidebarCollapsed ? <span className="truncate">{item.label}</span> : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="border-t border-border/70 p-2.5 space-y-1">
            <Link
              href="/settings/profile"
              aria-current={isActive('/settings') ? 'page' : undefined}
              title={sidebarCollapsed ? 'Settings' : undefined}
              className={cn(
                'flex min-h-10 items-center gap-3 rounded-[10px] px-3 text-[0.875rem] font-medium transition-colors',
                isActive('/settings')
                  ? 'bg-primary-soft text-primary'
                  : 'text-text-secondary hover:bg-surface-sunken hover:text-text-primary',
                sidebarCollapsed && 'justify-center px-0',
              )}
            >
              <Settings className="h-5 w-5 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed ? <span>Settings</span> : null}
            </Link>
            <button
              type="button"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
              title={sidebarCollapsed ? 'Sign out' : undefined}
              className={cn(
                'flex min-h-10 w-full cursor-pointer items-center gap-3 rounded-[10px] px-3 text-[0.875rem] font-medium text-text-secondary transition-colors hover:bg-surface-sunken hover:text-text-primary disabled:opacity-50',
                sidebarCollapsed && 'justify-center px-0',
              )}
            >
              <LogOut className="h-5 w-5 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed ? <span>{signingOut ? 'Signing out…' : 'Sign out'}</span> : null}
            </button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Global Top Bar */}
          <header className="sticky top-0 z-30 flex h-15 items-center justify-between gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur lg:px-6">
            <div className="flex items-center gap-3 lg:hidden">
              <Link href="/dashboard" aria-label="ORBIT Dashboard">
                <OrbitLogo showWordmark size={22} />
              </Link>
            </div>

            <div className="hidden items-center gap-2 lg:flex">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className="inline-flex min-h-9 w-64 cursor-pointer items-center justify-between gap-2 rounded-[10px] border border-border bg-surface-sunken px-3 text-[0.8125rem] text-text-secondary transition-colors hover:border-border-strong hover:text-text-primary"
                aria-label="Open global search (Ctrl+K)"
              >
                <span className="inline-flex items-center gap-2">
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Search ORBIT…</span>
                </span>
                <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[0.6875rem] text-text-tertiary">
                  ⌘K
                </kbd>
              </button>
              <Badge variant="default">{user.planName} plan</Badge>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Search workspace"
                onClick={() => setSearchOpen(true)}
                className="h-9 w-9 min-h-9 min-w-9 lg:hidden"
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </Button>

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setQuickAddOpen(true)}
                aria-label="Quick add item"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Quick add</span>
              </Button>

              <NotificationBell
                initialItems={notifications}
                initialUnreadCount={unreadNotificationsCount}
              />

              <Button
                variant={aiPanelOpen ? 'ai' : 'secondary'}
                size="sm"
                aria-expanded={aiPanelOpen}
                aria-controls="orbit-ai-panel"
                onClick={() => setAiPanelOpen((v) => !v)}
                className="hidden lg:inline-flex"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>ORBIT AI</span>
              </Button>

              <Link
                href="/settings/profile"
                aria-label={`Account settings for ${user.displayName}`}
                className="inline-flex min-h-9 items-center gap-2 rounded-full border border-border bg-surface-sunken px-2.5 py-1 text-[0.8125rem] font-medium text-text-primary hover:border-border-strong"
              >
                <span
                  aria-hidden="true"
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-[0.6875rem] font-semibold text-primary-foreground"
                >
                  {initials}
                </span>
                <span className="hidden max-w-[140px] truncate sm:inline">{user.displayName}</span>
              </Link>
            </div>
          </header>

          {/* Page Content */}
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 outline-none md:px-6 lg:px-8 lg:pb-10"
          >
            {children}
          </main>
        </div>

        {/* Desktop Contextual AI Panel Slot */}
        {aiPanelOpen ? (
          <aside
            id="orbit-ai-panel"
            aria-label="ORBIT AI assistant panel"
            className="hidden w-[380px] shrink-0 flex-col border-l border-border bg-surface lg:flex"
          >
            <div className="flex h-15 items-center justify-between border-b border-border/70 px-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent-ai" aria-hidden="true" />
                <span className="text-[0.875rem] font-semibold text-text-primary">ORBIT AI</span>
                <Badge variant="ai">Phase 5</Badge>
              </div>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Close AI panel"
                onClick={() => setAiPanelOpen(false)}
                className="h-8 w-8 min-h-8 min-w-8"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <div className="flex flex-1 flex-col justify-between p-5">
              <div className="space-y-3">
                <p className="text-[0.875rem] text-text-secondary">
                  Contextual AI chat, read tools, and preview-and-confirm actions land in{' '}
                  <strong>Phase 5</strong>.
                </p>
                <p className="text-[0.8125rem] text-text-tertiary">
                  Configure your per-domain AI privacy scopes anytime in{' '}
                  <Link href="/settings/privacy" className="text-primary underline">
                    Settings → Privacy &amp; AI
                  </Link>
                  .
                </p>
              </div>
              <p className="rounded-[10px] border border-border bg-surface-sunken p-3 text-[0.75rem] text-text-secondary">
                ORBIT AI can make mistakes. Check important information. Outputs are not financial
                or medical advice.
              </p>
            </div>
          </aside>
        ) : null}
      </div>

      {/* Mobile Bottom Navigation (< lg) */}
      <nav
        aria-label="Mobile primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur lg:hidden"
      >
        <ul className="grid grid-cols-5">
          {mobilePrimaryItems.map((item) => {
            const Icon = ICON_MAP[item.icon];
            const active = isActive(item.href);
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[0.6875rem] font-medium',
                    active ? 'text-primary' : 'text-text-secondary',
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  <span>{item.shortLabel}</span>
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
                'flex min-h-14 w-full cursor-pointer flex-col items-center justify-center gap-0.5 px-1 text-[0.6875rem] font-medium',
                moreOpen ? 'text-primary' : 'text-text-secondary',
              )}
            >
              <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
              <span>More</span>
            </button>
          </li>
        </ul>
      </nav>

      {/* Mobile Overflow Sheet */}
      {moreOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-black/40"
            onClick={() => setMoreOpen(false)}
          />
          <div
            id="mobile-more-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="More destinations"
            className="absolute inset-x-0 bottom-0 rounded-t-[20px] border-t border-border bg-surface-raised p-5 shadow-[var(--shadow-3)]"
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
                      className="flex min-h-11 items-center gap-2.5 rounded-[10px] border border-border bg-surface px-3 text-[0.875rem] font-medium text-text-primary"
                    >
                      <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
              <li>
                <Link
                  href="/settings/profile"
                  onClick={() => setMoreOpen(false)}
                  className="flex min-h-11 items-center gap-2.5 rounded-[10px] border border-border bg-surface px-3 text-[0.875rem] font-medium text-text-primary"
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
                  className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-[10px] border border-border bg-surface px-3 text-[0.875rem] font-medium text-danger"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{signingOut ? 'Signing out…' : 'Sign out'}</span>
                </button>
              </li>
            </ul>
          </div>
        </div>
      ) : null}
      <GlobalSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
      <QuickAddDialog open={quickAddOpen} onOpenChange={setQuickAddOpen} />
    </div>
  );
}
