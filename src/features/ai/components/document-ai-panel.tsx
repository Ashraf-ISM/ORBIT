'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eraser, FilePlus2, HelpCircle, ListChecks, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { MarkdownPreview } from '@/features/vault/components/markdown-preview';
import { AiProposalCard } from '@/features/ai/components/ai-proposal-card';
import { AI_DISCLAIMER_FOOTER } from '@/features/ai/domain/safety';
import type { AiProposalRow } from '@/features/ai/server/queries';

export function DocumentAiPanel({
  documentId,
  existingSummary,
  aiConsented,
  documentsScopeEnabled,
}: {
  documentId: string;
  existingSummary: string | null;
  aiConsented: boolean;
  documentsScopeEnabled: boolean;
}) {
  const router = useRouter();
  const [summaryMd, setSummaryMd] = React.useState<string | null>(existingSummary);
  const [extractedMd, setExtractedMd] = React.useState<string | null>(null);
  const [question, setQuestion] = React.useState('');
  const [answerMd, setAnswerMd] = React.useState<string | null>(null);
  const [citations, setCitations] = React.useState<Array<{ passage: number; excerpt: string }>>([]);
  const [noteProposal, setNoteProposal] = React.useState<AiProposalRow | null>(null);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);

  const runAction = async (
    action: 'summarize' | 'extract_key_points' | 'ask' | 'clear_summary' | 'draft_note',
    q?: string,
  ) => {
    setBusyAction(action);
    try {
      const res = await fetch(`/api/ai/documents/${documentId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, question: q }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: {
          contentMd?: string;
          citations?: Array<{ passage: number; excerpt: string }>;
          proposal?: AiProposalRow;
        };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok) {
        toast.error(json.error?.message ?? 'Document AI action failed.');
        return;
      }

      if (action === 'summarize' && json.data?.contentMd) {
        setSummaryMd(json.data.contentMd);
        toast.success('Document summarized.');
        router.refresh();
      } else if (action === 'extract_key_points' && json.data?.contentMd) {
        setExtractedMd(json.data.contentMd);
        toast.success('Key points extracted.');
      } else if (action === 'ask' && json.data?.contentMd) {
        setAnswerMd(json.data.contentMd);
        setCitations(json.data.citations ?? []);
      } else if (action === 'clear_summary') {
        setSummaryMd(null);
        setExtractedMd(null);
        setAnswerMd(null);
        setCitations([]);
        toast.success('Cleared cached AI summary and extracted text.');
        router.refresh();
      } else if (action === 'draft_note' && json.data?.proposal) {
        setNoteProposal(json.data.proposal);
        toast.info('Review the note draft below and click Confirm & Save.');
      }
    } catch {
      toast.error('Network error reaching ORBIT AI.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <Card className="border-accent-ai/25">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent-ai" aria-hidden="true" />
          ORBIT AI Document Assistant
        </CardTitle>
        <CardDescription>
          Summarize, extract key facts, ask cited questions, or convert summaries into Vault notes.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!aiConsented || !documentsScopeEnabled ? (
          <div className="rounded-[10px] border border-border bg-surface-sunken p-3 text-xs text-text-secondary space-y-1.5">
            <p className="font-medium text-text-primary">
              {!aiConsented
                ? 'ORBIT AI consent has not been granted yet.'
                : 'Vault Documents AI scope is currently off.'}
            </p>
            <p>
              To analyze documents with AI, enable Vault Documents access in{' '}
              <Link href="/settings/privacy" className="font-medium text-primary hover:underline">
                Settings → Privacy &amp; AI
              </Link>{' '}
              or open{' '}
              <Link href="/ai" className="font-medium text-primary hover:underline">
                ORBIT AI
              </Link>
              .
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="ai"
                size="sm"
                disabled={busyAction !== null}
                onClick={() => void runAction('summarize')}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {busyAction === 'summarize' ? 'Summarizing…' : 'Summarize'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={busyAction !== null}
                onClick={() => void runAction('extract_key_points')}
              >
                <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                {busyAction === 'extract_key_points' ? 'Extracting…' : 'Extract key facts'}
              </Button>
              {summaryMd ? (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={busyAction !== null}
                    onClick={() => void runAction('draft_note')}
                  >
                    <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Convert summary to note
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busyAction !== null}
                    onClick={() => void runAction('clear_summary')}
                  >
                    <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear AI data
                  </Button>
                </>
              ) : null}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!question.trim()) return;
                void runAction('ask', question.trim());
              }}
              className="flex gap-2"
            >
              <Input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask a question about this document…"
                aria-label="Ask a question about this document"
              />
              <Button type="submit" variant="secondary" size="sm" disabled={busyAction !== null || !question.trim()}>
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                {busyAction === 'ask' ? 'Asking…' : 'Ask'}
              </Button>
            </form>
          </>
        )}

        {noteProposal ? (
          <AiProposalCard proposal={noteProposal} />
        ) : null}

        {summaryMd ? (
          <div className="space-y-2 rounded-[12px] border border-border bg-surface-sunken/40 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Saved AI Summary
            </p>
            <MarkdownPreview markdown={summaryMd} />
          </div>
        ) : null}

        {extractedMd ? (
          <div className="space-y-2 rounded-[12px] border border-border bg-surface-sunken/40 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Extracted Key Facts
            </p>
            <MarkdownPreview markdown={extractedMd} />
          </div>
        ) : null}

        {answerMd ? (
          <div className="space-y-3 rounded-[12px] border border-border bg-surface-sunken/40 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
              Answer
            </p>
            <MarkdownPreview markdown={answerMd} />
            {citations.length > 0 ? (
              <div className="space-y-1.5 border-t border-border pt-2">
                <p className="text-[11px] font-medium text-text-tertiary">Cited passages</p>
                {citations.map((c) => (
                  <p key={c.passage} className="text-xs text-text-secondary">
                    <strong className="text-text-primary">[Passage {c.passage}]</strong> {c.excerpt}…
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <p className="text-[11px] text-text-tertiary">{AI_DISCLAIMER_FOOTER}</p>
      </CardContent>
    </Card>
  );
}
