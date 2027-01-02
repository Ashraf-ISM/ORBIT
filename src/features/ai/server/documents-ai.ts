import 'server-only';
import { revalidatePath } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { consume } from '@/lib/entitlements';
import { enforceRateLimit } from '@/lib/rate-limit';
import { OrbitError } from '@/lib/errors';
import { getAiProvider, isAiProviderConfigured } from '@/lib/ai/provider';
import {
  AI_PROMPT_VERSION,
  DOCUMENT_ASK_SYSTEM_PROMPT,
  DOCUMENT_EXTRACT_SYSTEM_PROMPT,
  DOCUMENT_SUMMARIZE_SYSTEM_PROMPT,
} from '@/lib/ai/prompts';
import { extractTextFromDocumentBytes } from '@/lib/ai/extract-binary';
import {
  chunkDocumentText,
  selectRelevantPassages,
} from '@/features/ai/domain/documents-text';
import {
  sanitizeAiMarkdown,
  wrapUntrustedContent,
} from '@/features/ai/domain/safety';
import { getDocumentDetail } from '@/features/vault/server/documents-queries';
import { createAiProposal, type AiProposalRow } from '@/features/ai/server/proposals';
import type { WorkspaceContext } from '@/lib/auth/session';

export interface DocumentAiResult {
  action: 'summarize' | 'extract_key_points' | 'ask' | 'clear_summary' | 'draft_note';
  contentMd?: string;
  citations?: Array<{ passage: number; excerpt: string }>;
  proposal?: AiProposalRow;
  remainingActions?: number | null;
}

async function ensureDocumentExtractedText(
  docId: string,
  userId: string,
  storageBucket: string,
  storagePath: string,
  mimeType: string,
  existingText: string | null,
): Promise<string> {
  if (existingText && existingText.trim().length > 0) {
    return existingText;
  }

  // Ownership was already verified under RLS via getDocumentDetail(docId).
  const admin = createSupabaseAdminClient();
  const { data: blob, error } = await admin.storage.from(storageBucket).download(storagePath);
  if (error || !blob) {
    throw new OrbitError('NOT_FOUND', 'Could not read document binary from private storage.');
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  const extracted = extractTextFromDocumentBytes(bytes, mimeType);
  if (!extracted) {
    throw new OrbitError(
      'VALIDATION',
      'No extractable text was found in this file (scanned images or binary formats without embedded text are not yet supported).',
    );
  }

  await admin
    .from('documents')
    .update({ extracted_text: extracted })
    .eq('id', docId)
    .eq('user_id', userId);

  return extracted;
}

export async function runDocumentAiAction(params: {
  ctx: WorkspaceContext;
  documentId: string;
  action: 'summarize' | 'extract_key_points' | 'ask' | 'clear_summary' | 'draft_note';
  question?: string;
}): Promise<DocumentAiResult> {
  const { ctx } = params;
  const supabase = await createSupabaseServerClient();

  // Verify ownership under user's RLS client first
  const doc = await getDocumentDetail(params.documentId);
  if (!doc) {
    throw new OrbitError('NOT_FOUND', 'Document not found.');
  }

  // Clear AI summary requires zero quota and no AI provider
  if (params.action === 'clear_summary') {
    await supabase.rpc('clear_document_ai_data', { p_document_id: doc.id });
    revalidatePath(`/vault/documents/${doc.id}`);
    return { action: 'clear_summary' };
  }

  // Draft Vault Note from existing summary requires zero quota (creates pending proposal)
  if (params.action === 'draft_note') {
    if (!doc.ai_summary) {
      throw new OrbitError('VALIDATION', 'Generate an AI summary first before drafting a note.');
    }
    const proposal = await createAiProposal({
      userId: ctx.user.id,
      toolName: 'propose_note',
      payload: {
        title: `Summary — ${doc.name}`.slice(0, 200),
        contentMd: doc.ai_summary,
        tags: ['summary', 'document'],
        sourceDocumentId: doc.id,
      },
      preview: {
        title: `Summary — ${doc.name}`.slice(0, 200),
        sourceDocumentName: doc.name,
      },
    });
    return { action: 'draft_note', proposal };
  }

  // Consent & scope checks for LLM document actions (VLT-09)
  if (!ctx.settings.ai_consented_at) {
    throw new OrbitError('CONSENT_REQUIRED', 'Enable ORBIT AI consent first in /ai or Settings → Privacy & AI.');
  }
  if (!ctx.settings.ai_access_documents) {
    throw new OrbitError(
      'FORBIDDEN',
      'Document AI access is currently off. Enable "Allow ORBIT AI to read Vault documents" in Settings → Privacy & AI.',
    );
  }
  if (params.action === 'ask' && (!params.question || params.question.trim().length < 2)) {
    throw new OrbitError('VALIDATION', 'Enter a question about this document.');
  }
  if (!isAiProviderConfigured()) {
    throw new OrbitError(
      'AI_UNAVAILABLE',
      'ORBIT AI provider is not configured yet. Add GEMINI_API_KEY or OPENAI_API_KEY to .env.local to run Document AI.',
    );
  }

  await enforceRateLimit({ key: `ai:doc:${ctx.user.id}`, windowSec: 60, max: 6 });

  const extracted = await ensureDocumentExtractedText(
    doc.id,
    ctx.user.id,
    doc.storage_bucket,
    doc.storage_path,
    doc.mime_type,
    doc.extracted_text,
  );

  // Reserve 1 ai.document_actions unit (ADR-10 item 6)
  const { remaining } = await consume('ai.document_actions', 1);
  const provider = getAiProvider();
  const startedAt = Date.now();
  let totalIn = 0;
  let totalOut = 0;
  let model = provider.getModelName('summarize');

  try {
    let outputMd = '';
    let citations: Array<{ passage: number; excerpt: string }> | undefined;

    if (params.action === 'ask') {
      const ranked = selectRelevantPassages(extracted, params.question!, 4);
      citations = ranked.map((r, i) => ({
        passage: i + 1,
        excerpt: r.excerpt.slice(0, 280),
      }));
      const contextText = ranked
        .map((r, i) => `[Passage ${i + 1}]\n${wrapUntrustedContent(`doc:${doc.id}#${r.chunkIndex}`, r.excerpt, 1800)}`)
        .join('\n\n');

      const res = await provider.complete({
        purpose: 'summarize',
        maxOutputTokens: 1200,
        messages: [
          { role: 'system', content: DOCUMENT_ASK_SYSTEM_PROMPT },
          {
            role: 'user',
            content: `Document: ${doc.name}\n\n${contextText}\n\nQuestion: ${params.question}`,
          },
        ],
      });
      totalIn += res.inputTokens;
      totalOut += res.outputTokens;
      model = res.model;
      outputMd = sanitizeAiMarkdown(res.content.trim());
    } else {
      const systemPrompt =
        params.action === 'extract_key_points'
          ? DOCUMENT_EXTRACT_SYSTEM_PROMPT
          : DOCUMENT_SUMMARIZE_SYSTEM_PROMPT;
      const chunks = chunkDocumentText(extracted, 16000, 300).slice(0, 6);

      if (chunks.length === 1) {
        const res = await provider.complete({
          purpose: 'summarize',
          maxOutputTokens: 1200,
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: `Document: ${doc.name}\n\n${wrapUntrustedContent(`doc:${doc.id}`, chunks[0]!.text, 16500)}`,
            },
          ],
        });
        totalIn += res.inputTokens;
        totalOut += res.outputTokens;
        model = res.model;
        outputMd = sanitizeAiMarkdown(res.content.trim());
      } else {
        // Map-reduce for long documents (§8)
        const partials: string[] = [];
        for (const chunk of chunks) {
          const partialRes = await provider.complete({
            purpose: 'summarize',
            maxOutputTokens: 500,
            messages: [
              { role: 'system', content: systemPrompt },
              {
                role: 'user',
                content: `Document: ${doc.name} (Section ${chunk.index + 1}/${chunks.length})\n\n${wrapUntrustedContent(`doc:${doc.id}#${chunk.index}`, chunk.text, 16500)}`,
              },
            ],
          });
          totalIn += partialRes.inputTokens;
          totalOut += partialRes.outputTokens;
          partials.push(partialRes.content.trim());
        }
        const reduceRes = await provider.complete({
          purpose: 'summarize',
          maxOutputTokens: 1200,
          messages: [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: `Combine these section summaries for "${doc.name}" into one crisp, deduplicated final result:\n\n${partials.join('\n\n---\n\n')}`,
            },
          ],
        });
        totalIn += reduceRes.inputTokens;
        totalOut += reduceRes.outputTokens;
        model = reduceRes.model;
        outputMd = sanitizeAiMarkdown(reduceRes.content.trim());
      }

      if (params.action === 'summarize') {
        const admin = createSupabaseAdminClient();
        await admin
          .from('documents')
          .update({ ai_summary: outputMd })
          .eq('id', doc.id)
          .eq('user_id', ctx.user.id);
        revalidatePath(`/vault/documents/${doc.id}`);
      }
    }

    await supabase.from('ai_usage_logs').insert({
      user_id: ctx.user.id,
      feature_key: 'ai.document_actions',
      model,
      prompt_version: AI_PROMPT_VERSION,
      input_tokens: totalIn,
      output_tokens: totalOut,
      tool_calls_count: 0,
      latency_ms: Date.now() - startedAt,
      status: 'ok',
    });

    return {
      action: params.action,
      contentMd: outputMd,
      citations,
      remainingActions: remaining,
    };
  } catch (err) {
    try {
      const admin = createSupabaseAdminClient();
      await admin.rpc('internal_refund_usage', {
        p_user_id: ctx.user.id,
        p_feature_key: 'ai.document_actions',
        p_qty: 1,
      });
    } catch {
      // ignore refund failure
    }
    throw err;
  }
}
