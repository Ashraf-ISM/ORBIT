import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { consume } from '@/lib/entitlements';
import { enforceRateLimit } from '@/lib/rate-limit';
import { OrbitError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import {
  getAiProvider,
  isAiProviderConfigured,
  type AiChatMessageParam,
  type AiProviderPreference,
} from '@/lib/ai/provider';
import { buildMinimalAiContext } from '@/lib/ai/context';
import { AI_PROMPT_VERSION, buildChatSystemPrompt } from '@/lib/ai/prompts';
import {
  analyzePromptSafety,
  FINANCIAL_ADVICE_NOTE,
  MEDICAL_ADVICE_NOTE,
  sanitizeAiMarkdown,
} from '@/features/ai/domain/safety';
import { filterToolsByScopes } from '@/features/ai/domain/scopes';
import {
  ORBIT_AI_TOOLS,
  toProviderToolDefs,
  type AiToolExecutionContext,
} from '@/features/ai/server/tools';
import type { AiProposalRow } from '@/features/ai/server/proposals';
import type { WorkspaceContext } from '@/lib/auth/session';
import type { Json } from '@/types/database';

const MAX_TOOL_ROUNDS = 5;

export interface AiChatTurnResult {
  conversationId: string | null;
  assistantContent: string;
  toolSummaries: Array<{ name: string; summary: string }>;
  proposals: AiProposalRow[];
  remainingMessages: number | null;
  model: string;
  historyPersisted: boolean;
}

async function refundUsageBestEffort(userId: string, featureKey: string, qty = 1): Promise<void> {
  try {
    const admin = createSupabaseAdminClient();
    await admin.rpc('internal_refund_usage', {
      p_user_id: userId,
      p_feature_key: featureKey,
      p_qty: qty,
    });
  } catch (err) {
    logger.warn({ err, featureKey }, 'ai.refund_usage_failed');
  }
}

async function recordUsageLogBestEffort(params: {
  userId: string;
  featureKey: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  toolCallsCount: number;
  latencyMs: number;
  status: 'ok' | 'error' | 'refused' | 'rate_limited';
}): Promise<void> {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.from('ai_usage_logs').insert({
      user_id: params.userId,
      feature_key: params.featureKey,
      model: params.model,
      prompt_version: AI_PROMPT_VERSION,
      input_tokens: params.inputTokens,
      output_tokens: params.outputTokens,
      tool_calls_count: params.toolCallsCount,
      latency_ms: params.latencyMs,
      status: params.status,
    });
  } catch (err) {
    logger.warn({ err }, 'ai.usage_log_insert_failed');
  }
}

export async function runOrbitAiChat(params: {
  ctx: WorkspaceContext;
  conversationId?: string | null;
  message: string;
  transientHistory?: Array<{ role: 'user' | 'assistant'; content: string }>;
  preferredProvider?: AiProviderPreference;
}): Promise<AiChatTurnResult> {
  const startedAt = Date.now();
  const { ctx } = params;

  if (!ctx.settings.ai_consented_at) {
    throw new OrbitError(
      'CONSENT_REQUIRED',
      'Review and grant ORBIT AI consent and domain scopes before starting a conversation.',
    );
  }

  // 1. Deterministic prompt-safety check before consuming provider tokens
  const safety = analyzePromptSafety(params.message);
  if (safety.shouldRefuse && safety.refusalMessage) {
    await recordUsageLogBestEffort({
      userId: ctx.user.id,
      featureKey: 'ai.messages',
      model: 'safety-guard',
      inputTokens: 0,
      outputTokens: 0,
      toolCallsCount: 0,
      latencyMs: Date.now() - startedAt,
      status: 'refused',
    });
    return {
      conversationId: params.conversationId ?? null,
      assistantContent: safety.refusalMessage,
      toolSummaries: [],
      proposals: [],
      remainingMessages: null,
      model: 'safety-guard',
      historyPersisted: false,
    };
  }

  // 2. Verify provider config BEFORE consuming monthly quota
  if (!isAiProviderConfigured()) {
    throw new OrbitError(
      'AI_UNAVAILABLE',
      'ORBIT AI provider is not configured yet. Add GEMINI_API_KEY or OPENAI_API_KEY to .env.local (no quota was consumed).',
    );
  }

  // 3. Hard cost-safety rate limits (10/min, 100/day regardless of plan)
  try {
    await enforceRateLimit({ key: `ai:min:${ctx.user.id}`, windowSec: 60, max: 10 });
    await enforceRateLimit({ key: `ai:day:${ctx.user.id}`, windowSec: 86_400, max: 100 });
  } catch (err) {
    await recordUsageLogBestEffort({
      userId: ctx.user.id,
      featureKey: 'ai.messages',
      model: getAiProvider().getModelName('chat'),
      inputTokens: 0,
      outputTokens: 0,
      toolCallsCount: 0,
      latencyMs: Date.now() - startedAt,
      status: 'rate_limited',
    });
    throw err;
  }

  // 4. Reserve 1 unit of ai.messages quota (refunded on upstream failure)
  const { remaining: remainingAfterReserve } = await consume('ai.messages', 1);

  const supabase = await createSupabaseServerClient();
  const aiContext = buildMinimalAiContext(ctx);
  const authorizedTools = filterToolsByScopes(ORBIT_AI_TOOLS, aiContext.grantedScopes);
  const toolByName = new Map(authorizedTools.map((t) => [t.name, t]));

  // 5. Load conversation history server-side when history is enabled (ADR-10)
  let conversationId: string | null = null;
  const priorTurns: AiChatMessageParam[] = [];

  if (aiContext.aiHistoryEnabled) {
    if (params.conversationId) {
      const { data: conv } = await supabase
        .from('ai_conversations')
        .select('id')
        .eq('id', params.conversationId)
        .maybeSingle();
      if (conv) {
        conversationId = conv.id;
        const { data: rows } = await supabase
          .from('ai_messages')
          .select('role, content')
          .eq('conversation_id', conv.id)
          .in('role', ['user', 'assistant'])
          .order('created_at', { ascending: false })
          .limit(20);
        for (const r of [...(rows ?? [])].reverse()) {
          priorTurns.push({
            role: r.role as 'user' | 'assistant',
            content: r.content,
          });
        }
      }
    }

    if (!conversationId) {
      const autoTitle = params.message.replace(/\s+/g, ' ').trim().slice(0, 80) || 'New conversation';
      const { data: created } = await supabase
        .from('ai_conversations')
        .insert({ user_id: ctx.user.id, title: autoTitle })
        .select('id')
        .single();
      conversationId = created?.id ?? null;
    }
  } else {
    // Transient history only (never persisted; user/assistant roles only)
    for (const m of (params.transientHistory ?? []).slice(-20)) {
      priorTurns.push({ role: m.role, content: m.content });
    }
  }

  const messages: AiChatMessageParam[] = [
    { role: 'system', content: buildChatSystemPrompt(aiContext) },
    ...priorTurns,
    { role: 'user', content: params.message },
  ];

  const toolExecCtx: AiToolExecutionContext = {
    userId: ctx.user.id,
    conversationId,
    timezone: aiContext.timezone,
    todayLocal: aiContext.todayLocal,
    defaultCurrency: aiContext.defaultCurrency,
    defaultAccountId: ctx.settings.default_account_id,
    weekStart: aiContext.weekStart,
    createdProposals: [],
  };

  const provider = getAiProvider();
  const providerToolDefs = toProviderToolDefs(authorizedTools);

  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let activePreference: AiProviderPreference | undefined = params.preferredProvider;
  let lastModel = provider.getModelName('chat', activePreference);
  let finalText = '';
  const toolSummaries: Array<{ name: string; summary: string }> = [];

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
      const completion = await provider.complete({
        purpose: 'chat',
        messages,
        tools: providerToolDefs,
        maxOutputTokens: 1500,
        preferredProvider: activePreference,
      });

      totalInputTokens += completion.inputTokens;
      totalOutputTokens += completion.outputTokens;
      lastModel = completion.model;
      if (completion.provider) {
        activePreference = completion.provider;
      }

      if (completion.toolCalls.length === 0) {
        finalText = completion.content;
        break;
      }

      messages.push({
        role: 'assistant',
        content: completion.content || null,
        tool_calls: completion.toolCalls.map((tc) => ({
          id: tc.id,
          type: 'function',
          function: { name: tc.name, arguments: tc.argumentsJson },
        })),
        provider_steps: completion.providerSteps,
      });

      for (const tc of completion.toolCalls) {
        const tool = toolByName.get(tc.name);
        if (!tool) {
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            tool_name: tc.name,
            content: JSON.stringify({
              error: `Tool "${tc.name}" is not authorized for the user's current privacy scopes.`,
            }),
          });
          continue;
        }

        try {
          const parsedArgs = JSON.parse(tc.argumentsJson || '{}') as Record<string, unknown>;
          const { result, summary } = await tool.execute(parsedArgs, toolExecCtx);
          toolSummaries.push({ name: tc.name, summary });
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            tool_name: tc.name,
            content: JSON.stringify(result),
          });
        } catch (toolErr) {
          const errMsg = toolErr instanceof Error ? toolErr.message : 'Tool validation failed.';
          toolSummaries.push({ name: tc.name, summary: `Tool error: ${errMsg}` });
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            tool_name: tc.name,
            content: JSON.stringify({ error: errMsg }),
          });
        }
      }

      // If final round still had tool calls without final prose, ask for a crisp synthesis
      if (round === MAX_TOOL_ROUNDS - 1) {
        const synth = await provider.complete({
          purpose: 'chat',
          messages,
          maxOutputTokens: 1200,
          preferredProvider: activePreference,
        });
        totalInputTokens += synth.inputTokens;
        totalOutputTokens += synth.outputTokens;
        lastModel = synth.model;
        finalText = synth.content;
      }
    }
  } catch (err) {
    await refundUsageBestEffort(ctx.user.id, 'ai.messages', 1);
    await recordUsageLogBestEffort({
      userId: ctx.user.id,
      featureKey: 'ai.messages',
      model: lastModel,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      toolCallsCount: toolSummaries.length,
      latencyMs: Date.now() - startedAt,
      status: 'error',
    });
    throw err;
  }

  let sanitized = sanitizeAiMarkdown(
    finalText.trim() ||
      (toolExecCtx.createdProposals.length > 0
        ? 'I drafted a preview card below for your review. Nothing has been saved yet — click **Confirm** if everything looks right.'
        : 'I completed your request.'),
  );

  if (safety.financialAdviceNote) {
    sanitized = `${sanitized}\n\n> ${FINANCIAL_ADVICE_NOTE}`;
  }
  if (safety.medicalAdviceNote) {
    sanitized = `${sanitized}\n\n> ${MEDICAL_ADVICE_NOTE}`;
  }

  // Persist messages ONLY when ai_history_enabled = true
  if (aiContext.aiHistoryEnabled && conversationId) {
    await supabase.from('ai_messages').insert([
      {
        user_id: ctx.user.id,
        conversation_id: conversationId,
        role: 'user',
        content: params.message,
        prompt_version: AI_PROMPT_VERSION,
      },
      {
        user_id: ctx.user.id,
        conversation_id: conversationId,
        role: 'assistant',
        content: sanitized,
        tool_calls: (toolSummaries.length > 0 ? toolSummaries : null) as Json | null,
        model: lastModel,
        prompt_version: AI_PROMPT_VERSION,
        input_tokens: totalInputTokens,
        output_tokens: totalOutputTokens,
      },
    ]);

    await supabase
      .from('ai_conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId);
  }

  // Always log content-free usage telemetry (ADR-10)
  await recordUsageLogBestEffort({
    userId: ctx.user.id,
    featureKey: 'ai.messages',
    model: lastModel,
    inputTokens: totalInputTokens,
    outputTokens: totalOutputTokens,
    toolCallsCount: toolSummaries.length,
    latencyMs: Date.now() - startedAt,
    status: 'ok',
  });

  return {
    conversationId,
    assistantContent: sanitized,
    toolSummaries,
    proposals: toolExecCtx.createdProposals,
    remainingMessages: remainingAfterReserve,
    model: lastModel,
    historyPersisted: aiContext.aiHistoryEnabled && conversationId !== null,
  };
}
