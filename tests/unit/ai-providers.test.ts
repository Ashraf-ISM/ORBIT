import { describe, expect, it } from 'vitest';
import {
  buildGeminiInteractionsPayload,
  classifyUpstreamAiError,
  normalizeGeminiModel,
  parseGeminiInteractionsResponse,
  resolveGeminiGenerationConfig,
  resolveProviderOrder,
} from '@/features/ai/domain/provider-helpers';
import { aiChatRequestSchema } from '@/features/ai/schemas';

describe('Multi-Provider AI (Google Gemini Interactions API v1 + OpenAI)', () => {
  it('resolves provider priority order across auto, gemini, and openai modes', () => {
    // Auto prefers Gemini first, then falls back to OpenAI if both are configured
    expect(
      resolveProviderOrder({ preference: 'auto', geminiConfigured: true, openaiConfigured: true }),
    ).toEqual(['gemini', 'openai']);
    expect(
      resolveProviderOrder({ preference: 'auto', geminiConfigured: false, openaiConfigured: true }),
    ).toEqual(['openai']);
    expect(
      resolveProviderOrder({ preference: 'auto', geminiConfigured: true, openaiConfigured: false }),
    ).toEqual(['gemini']);
    expect(
      resolveProviderOrder({ preference: 'auto', geminiConfigured: false, openaiConfigured: false }),
    ).toEqual([]);

    // Explicit provider preferences never silently jump to the other provider
    expect(
      resolveProviderOrder({ preference: 'gemini', geminiConfigured: true, openaiConfigured: true }),
    ).toEqual(['gemini']);
    expect(
      resolveProviderOrder({ preference: 'openai', geminiConfigured: true, openaiConfigured: true }),
    ).toEqual(['openai']);
    expect(
      resolveProviderOrder({ preference: 'gemini', geminiConfigured: false, openaiConfigured: true }),
    ).toEqual([]);
  });

  it('normalizes legacy Gemini model IDs to current Interactions API models', () => {
    expect(normalizeGeminiModel(undefined, 'chat')).toBe('gemini-helium');
    expect(normalizeGeminiModel(undefined, 'extract')).toBe('gemini-3.5-flash-lite');
    expect(normalizeGeminiModel('gemini-helium', 'chat')).toBe('gemini-helium');
    expect(normalizeGeminiModel('gemini-4-neon', 'chat')).toBe('gemini-4-neon');

    // Legacy / retired models auto-upgrade cleanly
    expect(normalizeGeminiModel('gemini-2.5-flash', 'chat')).toBe('gemini-helium');
    expect(normalizeGeminiModel('gemini-2.0-flash-lite', 'extract')).toBe('gemini-3.5-flash-lite');
    expect(normalizeGeminiModel('gemini-1.5-pro', 'summarize')).toBe('gemini-helium');
    expect(normalizeGeminiModel('gemini-4-argon', 'chat')).toBe('gemini-4-neon');
  });

  it('applies valid Gemini generation_config (no deprecated temperature/top_k; safe thinking_level & max_output_tokens)', () => {
    const heliumChat = resolveGeminiGenerationConfig('gemini-helium', 'chat', 1500);
    expect(heliumChat).toEqual({ thinking_level: 'low', max_output_tokens: 32_768 });
    expect('temperature' in heliumChat).toBe(false);
    expect('top_k' in heliumChat).toBe(false);

    expect(resolveGeminiGenerationConfig('gemini-helium', 'extract', 300)).toEqual({
      thinking_level: 'minimal',
      max_output_tokens: 32_768,
    });

    // Gemini 4 Neon/Carbon reject "minimal" — always use "low"
    expect(resolveGeminiGenerationConfig('gemini-4-neon', 'extract', 300)).toEqual({
      thinking_level: 'low',
      max_output_tokens: 32_768,
    });

    expect(resolveGeminiGenerationConfig('gemini-3.5-flash-lite', 'extract', 300)).toEqual({
      thinking_level: 'minimal',
      max_output_tokens: 4_096,
    });

    // Non-thinking Gemma model omits thinking_level
    expect(resolveGeminiGenerationConfig('gemma-4-31b-it', 'chat', 1500)).toEqual({
      max_output_tokens: 4_096,
    });
  });

  it('builds stateless Gemini v1/interactions payloads preserving thought signatures & function results', () => {
    const opaqueThoughtStep = {
      type: 'thought',
      text: 'Check food spending this month.',
      signature: 'sig_opaque_abc123',
    };
    const opaqueFnCallStep = {
      type: 'function_call',
      id: 'fc_1',
      name: 'finance_get_summary',
      arguments: { from: '2027-01-01', to: '2027-01-31' },
    };

    const payload = buildGeminiInteractionsPayload({
      model: 'gemini-helium',
      request: {
        purpose: 'chat',
        messages: [
          { role: 'system', content: 'You are ORBIT AI.' },
          { role: 'user', content: 'How much did I spend this month?' },
          {
            role: 'assistant',
            content: null,
            tool_calls: [
              {
                id: 'fc_1',
                type: 'function',
                function: {
                  name: 'finance_get_summary',
                  arguments: '{"from":"2027-01-01","to":"2027-01-31"}',
                },
              },
            ],
            provider_steps: [opaqueThoughtStep, opaqueFnCallStep],
          },
          {
            role: 'tool',
            tool_call_id: 'fc_1',
            tool_name: 'finance_get_summary',
            content: '{"expense":"12450.00"}',
          },
        ],
        tools: [
          {
            name: 'finance_get_summary',
            description: 'Get summary',
            parameters: { type: 'object', properties: {} },
          },
        ],
      },
    });

    expect(payload.model).toBe('gemini-helium');
    expect(payload.store).toBe(false);
    expect(payload.system_instruction).toBe('You are ORBIT AI.');
    expect(payload.tools).toEqual([
      {
        type: 'function',
        name: 'finance_get_summary',
        description: 'Get summary',
        parameters: { type: 'object', properties: {} },
      },
    ]);
    expect(payload.input).toEqual([
      { type: 'user_input', content: [{ type: 'text', text: 'How much did I spend this month?' }] },
      opaqueThoughtStep,
      opaqueFnCallStep,
      {
        type: 'function_result',
        call_id: 'fc_1',
        name: 'finance_get_summary',
        result: [{ type: 'text', text: '{"expense":"12450.00"}' }],
      },
    ]);
  });

  it('builds structured JSON response_format and parses Gemini Interactions responses accurately', () => {
    const extractPayload = buildGeminiInteractionsPayload({
      model: 'gemini-3.5-flash-lite',
      request: {
        purpose: 'extract',
        responseFormatJson: true,
        responseJsonSchema: {
          type: 'object',
          properties: { amount: { type: 'string' } },
          required: ['amount'],
        },
        messages: [{ role: 'user', content: 'Spent 450 on groceries' }],
      },
    });

    expect(extractPayload.response_format).toEqual({
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: { amount: { type: 'string' } },
        required: ['amount'],
      },
    });

    // Parse tool-calling response
    const toolRes = parseGeminiInteractionsResponse(
      {
        model: 'gemini-helium',
        status: 'requires_action',
        steps: [
          { type: 'thought' },
          {
            type: 'function_call',
            id: 'call_42',
            name: 'finance_get_summary',
            arguments: { from: '2027-01-01', to: '2027-01-31' },
          },
        ],
        usage: {
          total_input_tokens: 180,
          total_output_tokens: 24,
          total_thought_tokens: 60,
        },
      },
      'gemini-helium',
    );
    expect(toolRes.provider).toBe('gemini');
    expect(toolRes.toolCalls).toEqual([
      {
        id: 'call_42',
        name: 'finance_get_summary',
        argumentsJson: '{"from":"2027-01-01","to":"2027-01-31"}',
      },
    ]);
    expect(toolRes.providerSteps).toHaveLength(2);
    expect(toolRes.inputTokens).toBe(180);
    expect(toolRes.outputTokens).toBe(84);

    // Parse final text output
    const textRes = parseGeminiInteractionsResponse(
      {
        model: 'gemini-helium',
        status: 'completed',
        steps: [
          {
            type: 'model_output',
            content: [
              { type: 'text', text: 'You spent ' },
              { type: 'text', text: '₹12,450.00 this month.' },
            ],
          },
        ],
        usage: { total_input_tokens: 250, total_output_tokens: 18 },
      },
      'gemini-helium',
    );
    expect(textRes.content).toBe('You spent ₹12,450.00 this month.');
    expect(textRes.toolCalls).toEqual([]);
    expect(textRes.finishReason).toBe('stop');
  });

  it('classifies OpenAI & Gemini HTTP 429 quota vs rate-limit errors accurately and validates chat provider param', () => {
    const openaiQuota = classifyUpstreamAiError({
      provider: 'openai',
      model: 'gpt-4.1-mini',
      status: 429,
      rawBody: JSON.stringify({
        error: {
          code: 'insufficient_quota',
          message: 'You exceeded your current quota, please check your plan and billing details.',
        },
      }),
    });
    expect(openaiQuota.retryable).toBe(false);
    expect(openaiQuota.shouldFallback).toBe(true);
    expect(openaiQuota.userMessage).toContain('OpenAI API billing credits are exhausted');

    const geminiRateLimit = classifyUpstreamAiError({
      provider: 'gemini',
      model: 'gemini-helium',
      status: 429,
      rawBody: JSON.stringify({
        error: { status: 'RESOURCE_EXHAUSTED', message: 'Rate limit exceeded. Try again soon.' },
      }),
    });
    expect(geminiRateLimit.retryable).toBe(true);
    expect(geminiRateLimit.shouldFallback).toBe(true);
    expect(geminiRateLimit.userMessage).toContain('Google Gemini (gemini-helium)');

    const badKey = classifyUpstreamAiError({
      provider: 'gemini',
      model: 'gemini-helium',
      status: 403,
      rawBody: '{"error":{"message":"API key invalid"}}',
    });
    expect(badKey.retryable).toBe(false);
    expect(badKey.shouldFallback).toBe(true);

    expect(
      aiChatRequestSchema.safeParse({ message: 'Hello', provider: 'gemini' }).success,
    ).toBe(true);
    expect(
      aiChatRequestSchema.safeParse({ message: 'Hello', provider: 'invalid' }).success,
    ).toBe(false);
  });
});

