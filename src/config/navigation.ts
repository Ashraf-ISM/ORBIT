export type NavIconName =
  | 'LayoutGrid'
  | 'Wallet'
  | 'CalendarCheck'
  | 'Sprout'
  | 'Library'
  | 'Briefcase'
  | 'NotebookPen'
  | 'Sparkles'
  | 'ChartLine'
  | 'Settings';

export interface NavItem {
  id: string;
  label: string;
  shortLabel: string;
  href: string;
  icon: NavIconName;
  phase: number;
  mobilePrimary?: boolean;
  description: string;
}

export const WORKSPACE_NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Home',
    href: '/dashboard',
    icon: 'LayoutGrid',
    phase: 2,
    mobilePrimary: true,
    description: 'Unified overview of money, time, habits, goals, and knowledge.',
  },
  {
    id: 'finance',
    label: 'Finance',
    shortLabel: 'Finance',
    href: '/finance',
    icon: 'Wallet',
    phase: 3,
    mobilePrimary: true,
    description: 'Accounts, transactions, transfers, budgets, savings, and loans.',
  },
  {
    id: 'planner',
    label: 'Planner',
    shortLabel: 'Planner',
    href: '/planner',
    icon: 'CalendarCheck',
    phase: 2,
    mobilePrimary: true,
    description: 'Tasks, kanban board, calendar events, and reminders.',
  },
  {
    id: 'growth',
    label: 'Growth',
    shortLabel: 'Growth',
    href: '/growth',
    icon: 'Sprout',
    phase: 2,
    description: 'Non-punitive habits, streaks, goals, and milestones.',
  },
  {
    id: 'vault',
    label: 'Vault',
    shortLabel: 'Vault',
    href: '/vault',
    icon: 'Library',
    phase: 2,
    description: 'Markdown notes, folders, and private document storage.',
  },
  {
    id: 'career',
    label: 'Career',
    shortLabel: 'Career',
    href: '/career',
    icon: 'Briefcase',
    phase: 4,
    description: 'Skills, projects, certifications, resumes, and interviews.',
  },
  {
    id: 'journal',
    label: 'Journal',
    shortLabel: 'Journal',
    href: '/journal',
    icon: 'NotebookPen',
    phase: 4,
    description: 'Private daily reflection with strict AI opt-in controls.',
  },
  {
    id: 'ai',
    label: 'ORBIT AI',
    shortLabel: 'AI',
    href: '/ai',
    icon: 'Sparkles',
    phase: 5,
    mobilePrimary: true,
    description: 'Contextual assistant with preview-and-confirm actions.',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    shortLabel: 'Analytics',
    href: '/analytics',
    icon: 'ChartLine',
    phase: 3,
    description: 'Cross-module personal progress and financial trends.',
  },
] as const;

export const SETTINGS_NAV_ITEMS = [
  { id: 'profile', label: 'Profile', href: '/settings/profile' },
  { id: 'appearance', label: 'Appearance', href: '/settings/appearance' },
  { id: 'privacy', label: 'Privacy & AI', href: '/settings/privacy' },
  { id: 'security', label: 'Security', href: '/settings/security' },
  { id: 'data', label: 'Data & Account', href: '/settings/data' },
] as const;
