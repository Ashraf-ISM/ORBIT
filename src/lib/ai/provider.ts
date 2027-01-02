import 'server-only';
import { getServerEnv } from '@/lib/env';
import { OrbitError } from '@/lib/errors';
import { logger } from '@/lib/logger';
import {
  buildGeminiInteractionsPayload,
  classifyUpstreamAiError,
  DEFAULT_OPENAI_MODELS,
  GEMINI_API_REVISION,
  normalizeGeminiModel,
  parseGeminiInteractionsResponse,
  resolveProviderOrder,
  type AiChatMessageParam,
  type AiCompletionRequest,
  type AiCompletionResult,
  type AiModelPurpose,
  type AiProviderId,
  type AiProviderPreference,
  type AiToolSchemaDef,
} from '@/features/ai/domain/provider-helpers';

export type {
  AiChatMessageParam,
  AiCompletionRequest,
  AiCompletionResult,
  AiModelPurpose,
  AiProviderId,
  AiProviderPreference,
  AiToolSchemaDef,
};

/**
 * Provider-agnostic AI abstraction (docs/architecture/10-ai-architecture.md §2).
 * Supports:
 * - Google Gemini natively via the modern v1 Interactions API (`gemini-helium`, `gemini-3.5-flash-lite`)
 * - OpenAI (or any OpenAI-compatible endpoint via OPENAI_BASE_URL: `gpt-4.1-mini`, `gpt-4.1-nano`)
 * - Automatic failover in `AI_PROVIDER=auto` mode when both keys are configured.
 */

export interface AiProvider {
  isConfigured(): boolean;
  getModelName(purpose: AiModelPurpose, preferredProvider?: AiProviderPreference): string;
  complete(request: AiCompletionRequest): Promise<AiCompletionResult>;
}

export interface AiProviderStatusSummary {
  configured: boolean;
  defaultPreference: AiProviderPreference;
  activeProvider: AiProviderId | null;
  activeChatModel: string | null;
  availableProviders: Array<{
    id: AiProviderId;
    label: string;
    chatModel: string;
  }>;
}

function isUsableApiKey(value: string | undefined): boolean {
  const key = value?.trim() ?? '';
  return key.length > 10 && !key.includes('REPLACE_ME') && !key.includes('your-');
}

export function isGeminiConfigured(): boolean {
  return isUsableApiKey(process.env.GEMINI_API_KEY);
}

export function isOpenAiConfigured(): boolean {
  return isUsableApiKey(process.env.OPENAI_API_KEY);
}

function getDefaultPreferenceFromEnv(): AiProviderPreference {
  const raw = process.env.AI_PROVIDER?.trim().toLowerCase();
  if (raw === 'gemini' || raw === 'openai') return raw;
  return 'auto';
}

function resolveOpenAiModel(purpose: AiModelPurpose): string {
  const env = getServerEnv();
  if (purpose === 'extract') return env.OPENAI_MODEL_EXTRACT || DEFAULT_OPENAI_MODELS.extract;
  if (purpose === 'summarize') {
    return env.OPENAI_MODEL_SUMMARIZE || env.OPENAI_MODEL_CHAT || DEFAULT_OPENAI_MODELS.summarize;
  }
  return env.OPENAI_MODEL_CHAT || DEFAULT_OPENAI_MODELS.chat;
}

function resolveGeminiModel(purpose: AiModelPurpose): string {
  const env = getServerEnv();
  const raw =
    purpose === 'extract'
      ? env.GEMINI_MODEL_EXTRACT
      : purpose === 'summarize'
        ? env.GEMINI_MODEL_SUMMARIZE || env.GEMINI_MODEL_CHAT
        : env.GEMINI_MODEL_CHAT;
  return normalizeGeminiModel(raw, purpose);
}

function parseRetryAfterMs(response: Response): number {
  const raw = response.headers.get('retry-after');
  if (!raw) return 1_000;
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(Math.round(seconds * 1_000), 2_500);
  }
  return 1_000;
}

async function sleepMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

class UpstreamProviderError extends OrbitError {
  readonly shouldFallback: boolean;
  readonly retryable: boolean;

  constructor(message: string, opts: { shouldFallback: boolean; retryable: boolean }) {
    super('AI_UNAVAILABLE', message);
    this.shouldFallback = opts.shouldFallback;
    this.retryable = opts.retryable;
  }
}

class GeminiInteractionsProvider {
  readonly id: AiProviderId = 'gemini';

  isConfigured(): boolean {
    return isGeminiConfigured();
  }

  getModelName(purpose: AiModelPurpose): string {
    return resolveGeminiModel(purpose);
  }

  async complete(request: AiCompletionRequest): Promise<AiCompletionResult> {
    const env = getServerEnv();
    const apiKey = env.GEMINI_API_KEY?.trim();
    if (!isUsableApiKey(apiKey) || !apiKey) {
      throw new UpstreamProviderError(
        'Google Gemini is not configured yet. Add GEMINI_API_KEY to your server environment settings.',
        { shouldFallback: true, retryable: false },
      );
    }

    const baseUrl = (env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1').replace(
      /\/+$/,
      '',
    );
    const model = this.getModelName(request.purpose);
    const body = buildGeminiInteractionsPayload({ model, request });

    for (let attempt = 0; attempt < 2; attempt += 1) {
      let response: Response;
      try {
        response = await fetch(`${baseUrl}/interactions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
            'Api-Revision': GEMINI_API_REVISION,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(45_000),
        });
      } catch (err) {
        const isTimeout = err instanceof Error && err.name === 'TimeoutError';
        throw new UpstreamProviderError(
          isTimeout
            ? `Google Gemini (${model}) took too long to respond. Your ORBIT quota unit has been refunded — please try again.`
            : `Could not reach Google Gemini (${model}). Your ORBIT quota unit has been refunded.`,
          { shouldFallback: true, retryable: false },
        );
      }

      if (!response.ok) {
        const rawBody = await response.text().catch(() => '');
        const info = classifyUpstreamAiError({
          provider: 'gemini',
          model,
          status: response.status,
          rawBody,
        });
        if (info.retryable && attempt === 0) {
          await sleepMs(parseRetryAfterMs(response));
          continue;
        }
        throw new UpstreamProviderError(info.userMessage, {
          shouldFallback: info.shouldFallback,
          retryable: info.retryable,
        });
      }

      const json = (await response.json()) as Parameters<typeof parseGeminiInteractionsResponse>[0];
      return parseGeminiInteractionsResponse(json, model);
    }

    throw new UpstreamProviderError(
      'Google Gemini could not complete this request. Your ORBIT quota unit has been refunded.',
      { shouldFallback: true, retryable: false },
    );
  }
}

class OpenAiCompatibleProvider {
  readonly id: AiProviderId = 'openai';

  isConfigured(): boolean {
    return isOpenAiConfigured();
  }

  getModelName(purpose: AiModelPurpose): string {
    return resolveOpenAiModel(purpose);
  }

  async complete(request: AiCompletionRequest): Promise<AiCompletionResult> {
    const env = getServerEnv();
    const apiKey = env.OPENAI_API_KEY?.trim();
    if (!isUsableApiKey(apiKey) || !apiKey) {
      throw new UpstreamProviderError(
        'OpenAI is not configured yet. Add OPENAI_API_KEY or GEMINI_API_KEY to your server environment settings.',
        { shouldFallback: true, retryable: false },
      );
    }

    const baseUrl = (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = this.getModelName(request.purpose);

    // Strip internal provider-only fields before sending to OpenAI-compatible endpoints
    const cleanMessages = request.messages.map((msg) => {
      const out: Record<string, unknown> = {
        role: msg.role,
        content: msg.content,
      };
      if (msg.tool_call_id) out.tool_call_id = msg.tool_call_id;
      if (msg.tool_calls) out.tool_calls = msg.tool_calls;
      return out;
    });

    const body: Record<string, unknown> = {
      model,
      messages: cleanMessages,
      max_tokens: Math.min(request.maxOutputTokens ?? 1500, 2000),
      temperature: request.temperature ?? 0.2,
    };

    if (request.tools && request.tools.length > 0) {
      body.tools = request.tools.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      }));
      body.tool_choice = 'auto';
    }

    if (request.responseFormatJson || request.responseJsonSchema) {
      body.response_format = { type: 'json_object' };
    }

    for (let attempt = 0; attempt < 2; attempt += 1) {
      let response: Response;
      try {
        response = await fetch(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(30_000),
        });
      } catch (err) {
        const isTimeout = err instanceof Error && err.name === 'TimeoutError';
        throw new UpstreamProviderError(
          isTimeout
            ? `OpenAI (${model}) took too long to respond. Your ORBIT quota unit has been refunded — please try again.`
            : `Could not reach OpenAI (${model}). Your ORBIT quota unit has been refunded.`,
          { shouldFallback: true, retryable: false },
        );
      }

      if (!response.ok) {
        const rawBody = await response.text().catch(() => '');
        const info = classifyUpstreamAiError({
          provider: 'openai',
          model,
          status: response.status,
          rawBody,
        });
        if (info.retryable && attempt === 0) {
          await sleepMs(parseRetryAfterMs(response));
          continue;
        }
        throw new UpstreamProviderError(info.userMessage, {
          shouldFallback: info.shouldFallback,
          retryable: info.retryable,
        });
      }

      const json = (await response.json()) as {
        model?: string;
        choices?: Array<{
          finish_reason?: string;
          message?: {
            content?: string | null;
            tool_calls?: Array<{
              id: string;
              type: string;
              function: { name: string; arguments: string };
            }>;
          };
        }>;
        usage?: {
          prompt_tokens?: number;
          completion_tokens?: number;
        };
      };

      const choice = json.choices?.[0];
      const message = choice?.message;
      const rawToolCalls = message?.tool_calls ?? [];

      return {
        content: message?.content ?? '',
        toolCalls: rawToolCalls.map((tc) => ({
          id: tc.id,
          name: tc.function.name,
          argumentsJson: tc.function.arguments ?? '{}',
        })),
        model: json.model ?? model,
        provider: 'openai',
        inputTokens: json.usage?.prompt_tokens ?? 0,
        outputTokens: json.usage?.completion_tokens ?? 0,
        finishReason: choice?.finish_reason ?? 'stop',
      };
    }

    throw new UpstreamProviderError(
      'OpenAI could not complete this request. Your ORBIT quota unit has been refunded.',
      { shouldFallback: true, retryable: false },
    );
  }
}

class MultiAiProviderRouter implements AiProvider {
  private readonly gemini = new GeminiInteractionsProvider();
  private readonly openai = new OpenAiCompatibleProvider();

  private getProviderById(id: AiProviderId) {
    return id === 'gemini' ? this.gemini : this.openai;
  }

  private getOrderedIds(preferredProvider?: AiProviderPreference): AiProviderId[] {
    const preference = preferredProvider ?? getDefaultPreferenceFromEnv();
    return resolveProviderOrder({
      preference,
      geminiConfigured: this.gemini.isConfigured(),
      openaiConfigured: this.openai.isConfigured(),
    });
  }

  isConfigured(): boolean {
    return this.getOrderedIds().length > 0;
  }

  getModelName(purpose: AiModelPurpose, preferredProvider?: AiProviderPreference): string {
    const ids = this.getOrderedIds(preferredProvider);
    const first = ids[0];
    if (!first) {
      return getDefaultPreferenceFromEnv() === 'openai'
        ? resolveOpenAiModel(purpose)
        : resolveGeminiModel(purpose);
    }
    return this.getProviderById(first).getModelName(purpose);
  }

  async complete(request: AiCompletionRequest): Promise<AiCompletionResult> {
    // If mid-tool-loop with Gemini-native steps, stay locked to Gemini for consistency.
    const hasGeminiSteps = request.messages.some(
      (m) => Array.isArray(m.provider_steps) && m.provider_steps.length > 0,
    );
    const ids = hasGeminiSteps
      ? this.gemini.isConfigured()
        ? (['gemini'] as AiProviderId[])
        : []
      : this.getOrderedIds(request.preferredProvider);

    if (ids.length === 0) {
      throw new OrbitError(
        'AI_UNAVAILABLE',
        'No AI provider is configured yet. Add GEMINI_API_KEY (recommended, free tier via Google AI Studio) or OPENAI_API_KEY in .env.local.',
      );
    }

    let lastError: unknown = null;

    for (let i = 0; i < ids.length; i += 1) {
      const id = ids[i]!;
      const provider = this.getProviderById(id);
      try {
        return await provider.complete(request);
      } catch (err) {
        lastError = err;
        const canFailover =
          i < ids.length - 1 &&
          !hasGeminiSteps &&
          (err instanceof UpstreamProviderError ? err.shouldFallback : false);

        if (canFailover) {
          logger.warn(
            { failedProvider: id, nextProvider: ids[i + 1], purpose: request.purpose },
            'ai.provider_failover',
          );
          continue;
        }
        throw err;
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new OrbitError('AI_UNAVAILABLE', 'AI request failed. Your ORBIT quota unit has been refunded.');
  }
}

const defaultProvider = new MultiAiProviderRouter();
let overrideProvider: AiProvider | null = null;

export function getAiProvider(): AiProvider {
  return overrideProvider ?? defaultProvider;
}

export function isAiProviderConfigured(): boolean {
  return getAiProvider().isConfigured();
}

export function getAiProviderStatus(): AiProviderStatusSummary {
  const defaultPreference = getDefaultPreferenceFromEnv();
  const geminiReady = isGeminiConfigured();
  const openaiReady = isOpenAiConfigured();
  const availableProviders: AiProviderStatusSummary['availableProviders'] = [];

  if (geminiReady) {
    availableProviders.push({
      id: 'gemini',
      label: 'Google Gemini',
      chatModel: resolveGeminiModel('chat'),
    });
  }
  if (openaiReady) {
    availableProviders.push({
      id: 'openai',
      label: 'OpenAI',
      chatModel: resolveOpenAiModel('chat'),
    });
  }

  const order = resolveProviderOrder({
    preference: defaultPreference,
    geminiConfigured: geminiReady,
    openaiConfigured: openaiReady,
  });
  const activeProvider = order[0] ?? null;
  const activeChatModel = activeProvider
    ? activeProvider === 'gemini'
      ? resolveGeminiModel('chat')
      : resolveOpenAiModel('chat')
    : null;

  return {
    configured: overrideProvider ? overrideProvider.isConfigured() : availableProviders.length > 0,
    defaultPreference,
    activeProvider,
    activeChatModel,
    availableProviders,
  };
}

/**
 * Allows automated unit/integration tests to inject a deterministic mock model
 * without mocking global fetch.
 */
export function setAiProviderForTests(provider: AiProvider | null): void {
  overrideProvider = provider;
}
