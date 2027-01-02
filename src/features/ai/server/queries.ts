import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getEntitlements, remaining } from '@/lib/entitlements';
import { getAiProviderStatus, isAiProviderConfigured } from '@/lib/ai/provider';
import { getGrantedAiScopes } from '@/features/ai/domain/scopes';
import type { WorkspaceContext } from '@/lib/auth/session';
import type { Database } from '@/types/database';

export type AiConversationRow = Database['public']['Tables']['ai_conversations']['Row'];
export type AiMessageRow = Database['public']['Tables']['ai_messages']['Row'];
export type AiProposalRow = Database['public']['Tables']['ai_action_proposals']['Row'];
export type AiInsightRow = Database['public']['Tables']['ai_insights']['Row'];

export async function getAiWorkspaceData(
  ctx: WorkspaceContext,
  requestedConversationId?: string | null,
) {
  const supabase = await createSupabaseServerClient();

  const [
    entitlements,
    messagesRemaining,
    docActionsRemaining,
    convsRes,
    insightsRes,
    proposalsRes,
  ] = await Promise.all([
    getEntitlements(),
    remaining('ai.messages'),
    remaining('ai.document_actions'),
    supabase
      .from('ai_conversations')
      .select('*')
      .is('archived_at', null)
      .order('updated_at', { ascending: false })
      .limit(40),
    supabase
      .from('ai_insights')
      .select('*')
      .order('period_start', { ascending: false })
      .limit(12),
    supabase
      .from('ai_action_proposals')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20),
  ]);

  const conversations = convsRes.data ?? [];
  const activeConversationId =
    requestedConversationId && conversations.some((c) => c.id === requestedConversationId)
      ? requestedConversationId
      : (conversations[0]?.id ?? null);

  let messages: AiMessageRow[] = [];
  if (activeConversationId) {
    const { data } = await supabase
      .from('ai_messages')
      .select('*')
      .eq('conversation_id', activeConversationId)
      .order('created_at', { ascending: true })
      .limit(100);
    messages = data ?? [];
  }

  const msgLimit = entitlements.features['ai.messages']?.limit ?? 30;
  const docLimit = entitlements.features['ai.document_actions']?.limit ?? 3;
  const msgUsed = msgLimit !== null && messagesRemaining !== null ? Math.max(msgLimit - messagesRemaining, 0) : 0;
  const docUsed =
    docLimit !== null && docActionsRemaining !== null ? Math.max(docLimit - docActionsRemaining, 0) : 0;

  const providerStatus = getAiProviderStatus();

  return {
    providerConfigured: isAiProviderConfigured(),
    providerStatus,
    consented: Boolean(ctx.settings.ai_consented_at),
    historyEnabled: ctx.settings.ai_history_enabled,
    grantedScopes: getGrantedAiScopes(ctx.settings),
    scopeSettings: {
      aiAccessFinance: ctx.settings.ai_access_finance,
      aiAccessPlanner: ctx.settings.ai_access_planner,
      aiAccessGrowth: ctx.settings.ai_access_growth,
      aiAccessCareer: ctx.settings.ai_access_career,
      aiAccessNotes: ctx.settings.ai_access_notes,
      aiAccessDocuments: ctx.settings.ai_access_documents,
      aiAccessJournal: ctx.settings.ai_access_journal,
      aiHistoryEnabled: ctx.settings.ai_history_enabled,
    },
    planId: entitlements.planId,
    weeklyReviewEnabled: entitlements.features['ai.weekly_review']?.enabled === true,
    monthlyReportEnabled: entitlements.features['ai.monthly_report']?.enabled === true,
    usage: {
      messagesUsed: msgUsed,
      messagesLimit: msgLimit,
      messagesRemaining,
      docActionsUsed: docUsed,
      docActionsLimit: docLimit,
      docActionsRemaining,
    },
    conversations,
    activeConversationId,
    messages,
    proposals: proposalsRes.data ?? [],
    insights: insightsRes.data ?? [],
  };
}

export async function getLatestAiInsight(): Promise<AiInsightRow | null> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from('ai_insights')
    .select('*')
    .order('period_start', { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}
