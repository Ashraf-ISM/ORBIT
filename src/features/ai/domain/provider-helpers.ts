/**
 * Pure multi-provider AI helpers (Google Gemini Interactions API v1 + OpenAI Chat Completions).
 * Framework-independent and 100% unit-testable.
 */

export type AiProviderId = 'gemini' | 'openai';
export type AiProviderPreference = 'auto' | AiProviderId;
export type AiModelPurpose = 'chat' | 'extract' | 'summarize';

export interface AiToolSchemaDef {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface AiChatMessageParam {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  tool_name?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  }>;
  /**
   * Opaque provider-native assistant steps (e.g. Gemini Interactions `thought` + signature
   * + `function_call` steps) preserved verbatim across stateless multi-round tool calls.
   */
  provider_steps?: unknown[];
}

export interface AiCompletionRequest {
  purpose: AiModelPurpose;
  messages: AiChatMessageParam[];
  tools?: AiToolSchemaDef[];
  maxOutputTokens?: number;
  temperature?: number;
  responseFormatJson?: boolean;
  responseJsonSchema?: Record<string, unknown>;
  preferredProvider?: AiProviderPreference;
}

export interface AiCompletionResult {
  content: string;
  toolCalls: Array<{
    id: string;
    name: string;
    argumentsJson: string;
  }>;
  model: string;
  provider?: AiProviderId;
  providerSteps?: unknown[];
  inputTokens: number;
  outputTokens: number;
  finishReason: string;
}

export const GEMINI_API_REVISION = '2026-05-20';
export const DEFAULT_GEMINI_MODELS: Record<AiModelPurpose, string> = {
  chat: 'gemini-helium',
  extract: 'gemini-3.5-flash-lite',
  summarize: 'gemini-helium',
};

export const DEFAULT_OPENAI_MODELS: Record<AiModelPurpose, string> = {
  chat: 'gpt-4.1-mini',
  extract: 'gpt-4.1-nano',
  summarize: 'gpt-4.1-mini',
};

/**
 * Resolves ordered list of providers to attempt based on preference and configured keys.
 * In `auto` mode, prefers Gemini first (generous free tier) and automatically falls back
 * to OpenAI on HTTP 429 / 5xx if both keys are configured.
 */
export function resolveProviderOrder(params: {
  preference: AiProviderPreference;
  geminiConfigured: boolean;
  openaiConfigured: boolean;
}): AiProviderId[] {
  const { preference, geminiConfigured, openaiConfigured } = params;
  if (preference === 'gemini') {
    return geminiConfigured ? ['gemini'] : [];
  }
  if (preference === 'openai') {
    return openaiConfigured ? ['openai'] : [];
  }
  const order: AiProviderId[] = [];
  if (geminiConfigured) order.push('gemini');
  if (openaiConfigured) order.push('openai');
  return order;
}

/**
 * Upgrades retired/legacy Gemini model IDs to current Interactions API equivalents
 * so accidental old env values still succeed cleanly.
 */
export function normalizeGeminiModel(rawModel: string | undefined, purpose: AiModelPurpose): string {
  const trimmed = rawModel?.trim();
  if (!trimmed) return DEFAULT_GEMINI_MODELS[purpose];

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('gemini-1.5-') ||
    lower.startsWith('gemini-2.0-') ||
    lower.startsWith('gemini-2.5-')
  ) {
    return lower.includes('lite') || purpose === 'extract'
      ? 'gemini-3.5-flash-lite'
      : 'gemini-helium';
  }
  if (lower === 'gemini-4-argon' || lower === 'gemini-3-pro-preview') {
    return 'gemini-4-neon';
  }
  return trimmed;
}

export function resolveGeminiGenerationConfig(
  model: string,
  purpose: AiModelPurpose,
  requestedMaxOutputTokens?: number,
): Record<string, unknown> {
  const lower = model.toLowerCase();
  const isHelium = lower === 'gemini-helium' || lower.startsWith('gemini-helium-');
  const isGemini4 = lower.startsWith('gemini-4-');
  const isFlashLite = lower.includes('flash-lite');

  const config: Record<string, unknown> = {};

  if (isHelium || isFlashLite) {
    config.thinking_level = purpose === 'extract' ? 'minimal' : 'low';
  } else if (isGemini4) {
    // Gemini 4 Neon/Carbon/Hydrogen do not accept "minimal"; "low" is valid across all three.
    config.thinking_level = 'low';
  }

  // Helium & Gemini 4 share max_output_tokens across thinking + final output; keep >= 32,768.
  if (isHelium || isGemini4) {
    config.max_output_tokens = Math.max(requestedMaxOutputTokens ?? 1500, 32_768);
  } else {
    config.max_output_tokens = Math.max(requestedMaxOutputTokens ?? 1500, 4_096);
  }

  return config;
}

/**
 * Builds a stateless Gemini Interactions API v1 request body (`store: false` for Zero Data Retention).
 */
export function buildGeminiInteractionsPayload(params: {
  model: string;
  request: AiCompletionRequest;
}): Record<string, unknown> {
  const { model, request } = params;
  const systemParts: string[] = [];
  const inputSteps: unknown[] = [];

  for (const msg of request.messages) {
    if (msg.role === 'system') {
      if (msg.content && msg.content.trim().length > 0) {
        systemParts.push(msg.content.trim());
      }
      continue;
    }

    if (msg.role === 'user') {
      inputSteps.push({
        type: 'user_input',
        content: [{ type: 'text', text: msg.content ?? '' }],
      });
      continue;
    }

    if (msg.role === 'assistant') {
      if (msg.provider_steps && msg.provider_steps.length > 0) {
        // Preserve exact Gemini steps (thought + cryptographic signature + function_call) verbatim
        inputSteps.push(...msg.provider_steps);
      } else {
        if (msg.content && msg.content.length > 0) {
          inputSteps.push({
            type: 'model_output',
            content: [{ type: 'text', text: msg.content }],
          });
        }
        if (msg.tool_calls && msg.tool_calls.length > 0) {
          for (const tc of msg.tool_calls) {
            let parsedArgs: Record<string, unknown> = {};
            try {
              const raw = JSON.parse(tc.function.arguments || '{}');
              if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
                parsedArgs = raw as Record<string, unknown>;
              }
            } catch {
              parsedArgs = {};
            }
            inputSteps.push({
              type: 'function_call',
              id: tc.id,
              name: tc.function.name,
              arguments: parsedArgs,
            });
          }
        }
      }
      continue;
    }

    if (msg.role === 'tool') {
      inputSteps.push({
        type: 'function_result',
        call_id: msg.tool_call_id ?? '',
        name: msg.tool_name ?? 'tool',
        result: [{ type: 'text', text: msg.content ?? '{}' }],
      });
    }
  }

  const body: Record<string, unknown> = {
    model,
    store: false,
    input: inputSteps,
    generation_config: resolveGeminiGenerationConfig(
      model,
      request.purpose,
      request.maxOutputTokens,
    ),
  };

  if (systemParts.length > 0) {
    body.system_instruction = systemParts.join('\n\n');
  }

  if (request.tools && request.tools.length > 0) {
    body.tools = request.tools.map((t) => ({
      type: 'function',
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    }));
  }

  if (request.responseJsonSchema) {
    body.response_format = {
      type: 'text',
      mime_type: 'application/json',
      schema: request.responseJsonSchema,
    };
  } else if (request.responseFormatJson) {
    body.response_format = {
      type: 'text',
      mime_type: 'application/json',
    };
  }

  return body;
}

interface RawGeminiStep {
  type?: string;
  id?: string;
  name?: string;
  arguments?: unknown;
  content?: Array<{ type?: string; text?: string }>;
}

interface RawGeminiInteractionResponse {
  model?: string;
  status?: string;
  output_text?: string | null;
  steps?: RawGeminiStep[];
  usage?: {
    total_input_tokens?: number;
    input_tokens?: number;
    total_output_tokens?: number;
    output_tokens?: number;
    total_thought_tokens?: number;
  };
}

export function parseGeminiInteractionsResponse(
  json: RawGeminiInteractionResponse,
  fallbackModel: string,
): AiCompletionResult {
  const steps = Array.isArray(json.steps) ? json.steps : [];
  const textParts: string[] = [];
  const toolCalls: AiCompletionResult['toolCalls'] = [];

  for (const step of steps) {
    if (step.type === 'function_call' && step.name) {
      const argsJson =
        typeof step.arguments === 'string'
          ? step.arguments
          : JSON.stringify(step.arguments ?? {});
      toolCalls.push({
        id: step.id ?? `call_${toolCalls.length + 1}`,
        name: step.name,
        argumentsJson: argsJson,
      });
    } else if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block.type === 'text' && typeof block.text === 'string') {
          textParts.push(block.text);
        }
      }
    }
  }

  const content =
    textParts.length > 0
      ? textParts.join('')
      : typeof json.output_text === 'string'
        ? json.output_text
        : '';

  const inputTokens = json.usage?.total_input_tokens ?? json.usage?.input_tokens ?? 0;
  const outputTokens =
    (json.usage?.total_output_tokens ?? json.usage?.output_tokens ?? 0) +
    (json.usage?.total_thought_tokens ?? 0);

  return {
    content,
    toolCalls,
    model: json.model ?? fallbackModel,
    provider: 'gemini',
    providerSteps: steps,
    inputTokens,
    outputTokens,
    finishReason:
      toolCalls.length > 0
        ? 'tool_calls'
        : json.status === 'completed'
          ? 'stop'
          : (json.status ?? 'stop'),
  };
}

export interface UpstreamAiErrorInfo {
  retryable: boolean;
  shouldFallback: boolean;
  userMessage: string;
}

/**
 * Classifies upstream OpenAI / Gemini HTTP failures into clear, safe user-facing diagnostics
 * (never leaks API keys or raw sensitive headers).
 */
export function classifyUpstreamAiError(params: {
  provider: AiProviderId;
  model: string;
  status: number;
  rawBody: string;
}): UpstreamAiErrorInfo {
  const providerLabel = params.provider === 'gemini' ? 'Google Gemini' : 'OpenAI';
  let errorCode = '';
  let errorMessage = '';

  try {
    const parsed = JSON.parse(params.rawBody) as {
      error?: { code?: string | number; type?: string; status?: string; message?: string };
    };
    errorCode = String(
      parsed.error?.code ?? parsed.error?.type ?? parsed.error?.status ?? '',
    ).toLowerCase();
    errorMessage = String(parsed.error?.message ?? '').toLowerCase();
  } catch {
    errorMessage = params.rawBody.slice(0, 200).toLowerCase();
  }

  if (params.status === 429) {
    const isBillingOrQuotaExhausted =
      errorCode.includes('insufficient_quota') ||
      errorMessage.includes('exceeded your current quota') ||
      errorMessage.includes('billing') ||
      errorMessage.includes('credit balance');

    if (isBillingOrQuotaExhausted) {
      const hint =
        params.provider === 'openai'
          ? 'Your OpenAI API billing credits are exhausted (HTTP 429). Top up credits on platform.openai.com or connect a Google Gemini API key from Google AI Studio.'
          : 'Your Google Gemini API quota is exhausted (HTTP 429). Check your quota in Google AI Studio or switch providers.';
      return {
        retryable: false,
        shouldFallback: true,
        userMessage: `${hint} Your ORBIT quota unit has been refunded.`,
      };
    }

    return {
      retryable: true,
      shouldFallback: true,
      userMessage: `${providerLabel} (${params.model}) is temporarily rate-limited (HTTP 429). Please wait a few seconds and try again — your ORBIT quota unit has been refunded.`,
    };
  }

  if (params.status === 401 || params.status === 403) {
    return {
      retryable: false,
      shouldFallback: true,
      userMessage: `${providerLabel} rejected the configured API key (HTTP ${params.status}). Check your server API key configuration — your ORBIT quota unit has been refunded.`,
    };
  }

  if (params.status === 404) {
    return {
      retryable: false,
      shouldFallback: true,
      userMessage: `${providerLabel} model "${params.model}" was not found (HTTP 404). Check your configured model name — your ORBIT quota unit has been refunded.`,
    };
  }

  if (params.status >= 500) {
    return {
      retryable: true,
      shouldFallback: true,
      userMessage: `${providerLabel} is temporarily unavailable (HTTP ${params.status}). Your ORBIT quota unit has been refunded — please try again.`,
    };
  }

  return {
    retryable: false,
    shouldFallback: false,
    userMessage: `${providerLabel} (${params.model}) returned HTTP ${params.status}. Your ORBIT quota unit has been refunded.`,
  };
}
