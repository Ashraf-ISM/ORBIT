import 'server-only';
import { getServerEnv } from '@/lib/env';
import { OrbitError } from '@/lib/errors';

/**
 * Provider-agnostic AI abstraction (docs/architecture/10-ai-architecture.md §2).
 * Talks to any OpenAI-compatible Chat Completions endpoint (OpenAI, OpenRouter,
 * Gemini OpenAI-compatibility, local Ollama) with zero extra npm dependencies,
 * strict timeouts, and a mockable provider interface for tests.
 */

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
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  }>;
}

export interface AiCompletionRequest {
  purpose: AiModelPurpose;
  messages: AiChatMessageParam[];
  tools?: AiToolSchemaDef[];
  maxOutputTokens?: number;
  temperature?: number;
  responseFormatJson?: boolean;
}

export interface AiCompletionResult {
  content: string;
  toolCalls: Array<{
    id: string;
    name: string;
    argumentsJson: string;
  }>;
  model: string;
  inputTokens: number;
  outputTokens: number;
  finishReason: string;
}

export interface AiProvider {
  isConfigured(): boolean;
  getModelName(purpose: AiModelPurpose): string;
  complete(request: AiCompletionRequest): Promise<AiCompletionResult>;
}

function resolveModelName(purpose: AiModelPurpose): string {
  const env = getServerEnv();
  if (purpose === 'extract') return env.OPENAI_MODEL_EXTRACT || 'gpt-4.1-nano';
  if (purpose === 'summarize') return env.OPENAI_MODEL_SUMMARIZE || env.OPENAI_MODEL_CHAT || 'gpt-4.1-mini';
  return env.OPENAI_MODEL_CHAT || 'gpt-4.1-mini';
}

class OpenAiCompatibleProvider implements AiProvider {
  isConfigured(): boolean {
    const key = process.env.OPENAI_API_KEY?.trim() ?? '';
    return key.length > 10 && !key.includes('REPLACE_ME') && !key.includes('your-');
  }

  getModelName(purpose: AiModelPurpose): string {
    return resolveModelName(purpose);
  }

  async complete(request: AiCompletionRequest): Promise<AiCompletionResult> {
    const env = getServerEnv();
    const apiKey = env.OPENAI_API_KEY?.trim();
    if (!apiKey || apiKey.includes('REPLACE_ME')) {
      throw new OrbitError(
        'AI_UNAVAILABLE',
        'ORBIT AI provider is not configured yet. Add OPENAI_API_KEY to .env.local to enable live AI completions.',
      );
    }

    const baseUrl = (env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
    const model = this.getModelName(request.purpose);

    const body: Record<string, unknown> = {
      model,
      messages: request.messages,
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

    if (request.responseFormatJson) {
      body.response_format = { type: 'json_object' };
    }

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
      throw new OrbitError(
        'AI_UNAVAILABLE',
        isTimeout
          ? 'The AI provider took too long to respond. Your quota unit has been refunded — please try again.'
          : 'Could not reach the AI provider. Your quota unit has been refunded.',
      );
    }

    if (!response.ok) {
      throw new OrbitError(
        'AI_UNAVAILABLE',
        `AI provider returned HTTP ${response.status}. Your quota unit has been refunded.`,
      );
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
      inputTokens: json.usage?.prompt_tokens ?? 0,
      outputTokens: json.usage?.completion_tokens ?? 0,
      finishReason: choice?.finish_reason ?? 'stop',
    };
  }
}

const defaultProvider = new OpenAiCompatibleProvider();
let overrideProvider: AiProvider | null = null;

export function getAiProvider(): AiProvider {
  return overrideProvider ?? defaultProvider;
}

export function isAiProviderConfigured(): boolean {
  return getAiProvider().isConfigured();
}

/**
 * Allows automated unit/integration tests to inject a deterministic mock model
 * without mocking global fetch.
 */
export function setAiProviderForTests(provider: AiProvider | null): void {
  overrideProvider = provider;
}
