import 'server-only';
import { todayLocal } from '@/lib/dates';
import type { WorkspaceContext } from '@/lib/auth/session';
import { getGrantedAiScopes, type AiScope } from '@/features/ai/domain/scopes';

/**
 * Minimal profile-only AI context builder (docs/architecture/10-ai-architecture.md §2).
 * Never injects database records directly; all records enter strictly through scope-gated tools.
 */

export interface AiMinimalContext {
  userId: string;
  displayName: string;
  timezone: string;
  todayLocal: string;
  defaultCurrency: string;
  weekStart: number;
  grantedScopes: AiScope[];
  aiHistoryEnabled: boolean;
}

export function buildMinimalAiContext(ctx: WorkspaceContext): AiMinimalContext {
  const tz = ctx.profile.timezone || 'Asia/Kolkata';
  return {
    userId: ctx.user.id,
    displayName: ctx.profile.display_name,
    timezone: tz,
    todayLocal: todayLocal(tz),
    defaultCurrency: ctx.profile.default_currency || 'INR',
    weekStart: ctx.profile.week_start || 1,
    grantedScopes: getGrantedAiScopes(ctx.settings),
    aiHistoryEnabled: ctx.settings.ai_history_enabled,
  };
}
