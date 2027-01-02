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
  { id: 'notifications', label: 'Notifications', href: '/settings/notifications' },
  { id: 'privacy', label: 'Privacy & AI', href: '/settings/privacy' },
  { id: 'automations', label: 'Automations', href: '/settings/automations' },
  { id: 'integrations', label: 'Integrations & FX', href: '/settings/integrations' },
  { id: 'billing', label: 'Billing', href: '/settings/billing' },
  { id: 'feedback', label: 'Feedback', href: '/settings/feedback' },
  { id: 'security', label: 'Security', href: '/settings/security' },
  { id: 'data', label: 'Data & Account', href: '/settings/data' },
] as const;

export const PLANNER_SUB_NAV = [
  { id: 'today', label: 'Today', href: '/planner', exact: true },
  { id: 'upcoming', label: 'Upcoming', href: '/planner/upcoming', exact: false },
  { id: 'tasks', label: 'Tasks', href: '/planner/tasks', exact: false },
  { id: 'board', label: 'Board', href: '/planner/board', exact: false },
  { id: 'calendar', label: 'Calendar', href: '/planner/calendar', exact: false },
  { id: 'focus', label: 'Focus', href: '/planner/focus', exact: false },
  { id: 'review', label: 'Review', href: '/planner/review', exact: false },
] as const;

export const GROWTH_SUB_NAV = [
  { id: 'habits', label: 'Habits', href: '/growth/habits', exact: false },
  { id: 'goals', label: 'Goals', href: '/growth/goals', exact: false },
  { id: 'analytics', label: 'Analytics', href: '/growth/analytics', exact: false },
] as const;

export const VAULT_SUB_NAV = [
  { id: 'notes', label: 'Notes', href: '/vault/notes', exact: false },
  { id: 'documents', label: 'Documents', href: '/vault/documents', exact: false },
] as const;

export const FINANCE_SUB_NAV = [
  { id: 'overview', label: 'Overview', href: '/finance', exact: true },
  { id: 'monthly', label: 'Monthly Report', href: '/finance/monthly', exact: false },
  { id: 'transactions', label: 'Transactions', href: '/finance/transactions', exact: false },
  { id: 'people', label: 'People & Family', href: '/finance/people', exact: false },
  { id: 'accounts', label: 'Accounts', href: '/finance/accounts', exact: false },
  { id: 'budgets', label: 'Budgets', href: '/finance/budgets', exact: false },
  { id: 'savings', label: 'Savings', href: '/finance/savings', exact: false },
  { id: 'loans', label: 'Loans', href: '/finance/loans', exact: false },
  { id: 'recurring', label: 'Recurring', href: '/finance/recurring', exact: false },
  { id: 'categories', label: 'Categories', href: '/finance/categories', exact: false },
  { id: 'import', label: 'Import', href: '/finance/import', exact: false },
  { id: 'analytics', label: 'Analytics', href: '/finance/analytics', exact: false },
] as const;

export const CAREER_SUB_NAV = [
  { id: 'overview', label: 'Overview', href: '/career', exact: true },
  { id: 'skills', label: 'Skills', href: '/career/skills', exact: false },
  { id: 'projects', label: 'Projects', href: '/career/projects', exact: false },
  { id: 'certifications', label: 'Certifications', href: '/career/certifications', exact: false },
  { id: 'interviews', label: 'Interviews', href: '/career/interviews', exact: false },
] as const;

export const JOURNAL_SUB_NAV = [
  { id: 'entries', label: 'Entries', href: '/journal', exact: true },
  { id: 'calendar', label: 'Calendar', href: '/journal/calendar', exact: false },
] as const;
