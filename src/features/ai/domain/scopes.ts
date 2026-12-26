/**
 * Pure ORBIT AI domain scope definitions and tool-filtering rules
 * (docs/architecture/10-ai-architecture.md §4).
 */

export type AiScope =
  | 'finance'
  | 'planner'
  | 'growth'
  | 'career'
  | 'notes'
  | 'documents'
  | 'journal';

export interface AiScopeSettingsSnapshot {
  ai_consented_at: string | null;
  ai_access_finance: boolean;
  ai_access_planner: boolean;
  ai_access_growth: boolean;
  ai_access_career: boolean;
  ai_access_notes: boolean;
  ai_access_documents: boolean;
  ai_access_journal: boolean;
  ai_history_enabled: boolean;
}

export interface AiScopeMeta {
  scope: AiScope;
  label: string;
  description: string;
  defaultEnabled: boolean;
  sensitive?: boolean;
  settingKey:
    | 'ai_access_finance'
    | 'ai_access_planner'
    | 'ai_access_growth'
    | 'ai_access_career'
    | 'ai_access_notes'
    | 'ai_access_documents'
    | 'ai_access_journal';
}

export const AI_SCOPE_CATALOG: readonly AiScopeMeta[] = [
  {
    scope: 'finance',
    label: 'Personal Finance',
    description: 'Read spending summaries, accounts, budgets, upcoming dues; draft transactions & budget adjustments.',
    defaultEnabled: true,
    settingKey: 'ai_access_finance',
  },
  {
    scope: 'planner',
    label: 'Planner & Calendar',
    description: 'Read today/upcoming/overdue tasks and calendar events; draft tasks and events.',
    defaultEnabled: true,
    settingKey: 'ai_access_planner',
  },
  {
    scope: 'growth',
    label: 'Growth & Habits',
    description: 'Review habit consistency, streaks, and goal progress; draft habit check-ins.',
    defaultEnabled: true,
    settingKey: 'ai_access_growth',
  },
  {
    scope: 'career',
    label: 'Career & Skills',
    description: 'Read active projects, skills, practice volume, and certifications.',
    defaultEnabled: true,
    settingKey: 'ai_access_career',
  },
  {
    scope: 'notes',
    label: 'Vault Notes',
    description: 'Off by default. Search and read Vault Markdown notes; draft new notes.',
    defaultEnabled: false,
    settingKey: 'ai_access_notes',
  },
  {
    scope: 'documents',
    label: 'Vault Documents',
    description: 'Off by default. Search, summarize, and ask questions about uploaded documents.',
    defaultEnabled: false,
    settingKey: 'ai_access_documents',
  },
  {
    scope: 'journal',
    label: 'Private Journal',
    description:
      'Strictly off by default. Allows ORBIT AI to search and read your private reflections only when you opt in.',
    defaultEnabled: false,
    sensitive: true,
    settingKey: 'ai_access_journal',
  },
] as const;

export function getGrantedAiScopes(settings: AiScopeSettingsSnapshot): AiScope[] {
  if (!settings.ai_consented_at) return [];
  const granted: AiScope[] = [];
  for (const item of AI_SCOPE_CATALOG) {
    if (settings[item.settingKey]) {
      granted.push(item.scope);
    }
  }
  return granted;
}

export function filterToolsByScopes<T extends { requiredScope: AiScope }>(
  tools: readonly T[],
  grantedScopes: readonly AiScope[],
): T[] {
  const allowed = new Set<AiScope>(grantedScopes);
  return tools.filter((t) => allowed.has(t.requiredScope));
}
