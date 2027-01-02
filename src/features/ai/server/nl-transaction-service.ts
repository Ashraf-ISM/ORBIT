import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { enforceRateLimit } from '@/lib/rate-limit';
import { OrbitError } from '@/lib/errors';
import { todayLocal } from '@/lib/dates';
import { getAiProvider, isAiProviderConfigured } from '@/lib/ai/provider';
import { AI_PROMPT_VERSION } from '@/lib/ai/prompts';
import {
  parseNaturalLanguageTransaction,
  resolveTransactionEntities,
} from '@/features/ai/domain/nl-transaction';
import { suggestFinanceCategory } from '@/features/ai/domain/category-suggest';
import {
  listAccountsWithBalances,
  listCategories,
  listTransactions,
} from '@/features/finance/server/queries';
import { createAiProposal, type AiProposalRow } from '@/features/ai/server/proposals';
import { proposeTransactionPayloadSchema } from '@/features/ai/schemas';
import type { WorkspaceContext } from '@/lib/auth/session';

export interface NlTransactionDraftResult {
  proposal: AiProposalRow;
  extractor: 'llm' | 'local_parser';
  warnings: string[];
}

/**
 * Natural-language transaction workflow (AI-03, docs/architecture/10-ai-architecture.md §6):
 * User text -> structured extraction -> Zod schema validation -> entity resolution ->
 * pending ai_action_proposals preview -> user confirmation -> finance write.
 */
export async function draftNlTransactionService(params: {
  ctx: WorkspaceContext;
  text: string;
  conversationId?: string | null;
}): Promise<NlTransactionDraftResult> {
  const { ctx } = params;
  if (!ctx.settings.ai_consented_at) {
    throw new OrbitError(
      'CONSENT_REQUIRED',
      'Review and enable ORBIT AI consent before using natural-language transaction drafts.',
    );
  }
  if (!ctx.settings.ai_access_finance) {
    throw new OrbitError(
      'FORBIDDEN',
      'Finance AI scope is disabled. Enable it in Settings → Privacy & AI.',
    );
  }

  await enforceRateLimit({ key: `ai:nltx:${ctx.user.id}`, windowSec: 60, max: 20 });

  const tz = ctx.profile.timezone || 'Asia/Kolkata';
  const today = todayLocal(tz);
  const defaultCurrency = ctx.profile.default_currency || 'INR';

  let extractor: 'llm' | 'local_parser' = 'local_parser';
  let extracted: {
    type: 'income' | 'expense';
    amount: string;
    currency: string;
    date: string;
    description: string;
    paymentMethod?: string | null;
    accountName?: string | null;
    categoryName?: string | null;
  } | null = null;

  if (isAiProviderConfigured()) {
    const startedAt = Date.now();
    try {
      const provider = getAiProvider();
      const res = await provider.complete({
        purpose: 'extract',
        responseFormatJson: true,
        responseJsonSchema: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['income', 'expense'] },
            amount: { type: 'string' },
            currency: { type: 'string' },
            date: { type: 'string' },
            description: { type: 'string' },
            paymentMethod: {
              type: ['string', 'null'],
              enum: [
                'cash',
                'upi',
                'debit_card',
                'credit_card',
                'net_banking',
                'wallet',
                'cheque',
                'other',
                null,
              ],
            },
            accountName: { type: ['string', 'null'] },
            categoryName: { type: ['string', 'null'] },
          },
          required: ['type', 'amount', 'currency', 'date', 'description'],
        },
        maxOutputTokens: 300,
        temperature: 0,
        messages: [
          {
            role: 'system',
            content: [
              `Extract one personal finance transaction as strict JSON. Local today is ${today} (${tz}), default currency is ${defaultCurrency}.`,
              'Return ONLY JSON with keys: type ("income"|"expense"), amount (positive decimal string, no commas/symbols), currency (3-letter ISO), date (YYYY-MM-DD), description (concise), paymentMethod (null|"cash"|"upi"|"debit_card"|"credit_card"|"net_banking"|"wallet"|"cheque"|"other"), accountName (string|null), categoryName (string|null).',
            ].join('\n'),
          },
          { role: 'user', content: params.text },
        ],
      });

      const rawJson = JSON.parse(res.content || '{}') as Record<string, unknown>;
      const checked = proposeTransactionPayloadSchema.safeParse({
        ...rawJson,
        currency: typeof rawJson.currency === 'string' ? rawJson.currency : defaultCurrency,
        date: typeof rawJson.date === 'string' ? rawJson.date : today,
      });

      if (checked.success) {
        extracted = checked.data;
        extractor = 'llm';
        const supabase = await createSupabaseServerClient();
        await supabase.from('ai_usage_logs').insert({
          user_id: ctx.user.id,
          feature_key: 'ai.nl_transaction',
          model: res.model,
          prompt_version: AI_PROMPT_VERSION,
          input_tokens: res.inputTokens,
          output_tokens: res.outputTokens,
          tool_calls_count: 0,
          latency_ms: Date.now() - startedAt,
          status: 'ok',
        });
      }
    } catch {
      // Fallback transparently to deterministic Indian/English local extractor
    }
  }

  if (!extracted) {
    const localParsed = parseNaturalLanguageTransaction(params.text, today, defaultCurrency);
    if (!localParsed) {
      throw new OrbitError(
        'VALIDATION',
        'Could not detect a positive amount from your message. Example: "Spent ₹450 on groceries via UPI today".',
      );
    }
    extracted = {
      type: localParsed.type,
      amount: localParsed.amount,
      currency: localParsed.currency,
      date: localParsed.date,
      description: localParsed.description,
      paymentMethod: localParsed.paymentMethod,
      accountName: localParsed.accountHint,
      categoryName: localParsed.categoryHint,
    };
    extractor = 'local_parser';
  }

  const [accounts, categories, recent] = await Promise.all([
    listAccountsWithBalances(false),
    listCategories(false),
    listTransactions({ limit: 50 }),
  ]);

  const resolved = resolveTransactionEntities({
    type: extracted.type,
    currency: extracted.currency,
    accountHint: extracted.accountName ?? null,
    categoryHint: extracted.categoryName ?? null,
    defaultAccountId: ctx.settings.default_account_id,
    accounts: accounts.map((a) => ({
      id: a.id,
      name: a.name,
      currency: a.currency,
      type: a.type,
      is_active: a.isActive,
    })),
    categories: categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
  });

  // History-aware category fallback if categoryHint didn't resolve directly
  let finalCategoryId = resolved.categoryId;
  let finalCategoryName = resolved.categoryName;
  if (!finalCategoryId) {
    const suggested = suggestFinanceCategory({
      description: extracted.description,
      type: extracted.type,
      categories: categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
      recentTransactions: recent.items.map((t) => ({
        description: t.description,
        category_id: t.categoryId,
        type: t.type,
      })),
    });
    if (suggested) {
      finalCategoryId = suggested.categoryId;
      finalCategoryName = suggested.categoryName;
    }
  }

  const payload = proposeTransactionPayloadSchema.parse({
    type: extracted.type,
    amount: extracted.amount,
    currency: resolved.accountCurrency ?? extracted.currency,
    date: extracted.date,
    description: extracted.description,
    accountId: resolved.accountId,
    accountName: resolved.accountName,
    categoryId: finalCategoryId,
    categoryName: finalCategoryName,
    paymentMethod: extracted.paymentMethod ?? null,
    notes: '',
  });

  const proposal = await createAiProposal({
    userId: ctx.user.id,
    conversationId: params.conversationId ?? null,
    toolName: 'propose_transaction',
    payload,
    preview: {
      extractor,
      warnings: resolved.warnings,
      accountOptions: accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency })),
      categoryOptions: categories
        .filter((c) => c.kind === payload.type)
        .map((c) => ({ id: c.id, name: c.name })),
    },
  });

  return {
    proposal,
    extractor,
    warnings: resolved.warnings,
  };
}
