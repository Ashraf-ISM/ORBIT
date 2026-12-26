'use client';

import * as React from 'react';
import Link from 'next/link';
import { ExternalLink, Send, Sparkles, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { MarkdownPreview } from '@/features/vault/components/markdown-preview';
import { AiProposalCard } from '@/features/ai/components/ai-proposal-card';
import { AI_DISCLAIMER_FOOTER } from '@/features/ai/domain/safety';
import type { AiProposalRow } from '@/features/ai/server/queries';

/**
 * Compact contextual ORBIT AI side panel rendered inside AppShell on desktop (>= lg).
 */
export function ContextualAiPanel() {
  const [nlText, setNlText] = React.useState('');
  const [chatText, setChatText] = React.useState('');
  const [busy, setBusy] = React.useState<'nl' | 'chat' | null>(null);
  const [replyMd, setReplyMd] = React.useState<string | null>(null);
  const [proposals, setProposals] = React.useState<AiProposalRow[]>([]);

  const handleNlDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlText.trim() || busy) return;
    setBusy('nl');
    try {
      const res = await fetch('/api/ai/nl-transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: nlText.trim() }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { proposal: AiProposalRow };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        toast.error(json.error?.message ?? 'Could not draft transaction.');
        return;
      }
      setProposals((prev) => [json.data!.proposal, ...prev]);
      setNlText('');
    } catch {
      toast.error('Network error reaching ORBIT AI.');
    } finally {
      setBusy(null);
    }
  };

  const handleQuickChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || busy) return;
    setBusy('chat');
    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: chatText.trim() }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { assistantContent: string; proposals: AiProposalRow[] };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        toast.error(json.error?.message ?? 'Could not complete AI request.');
        return;
      }
      setReplyMd(json.data.assistantContent);
      if (json.data.proposals.length > 0) {
        setProposals((prev) => [...json.data!.proposals, ...prev]);
      }
      setChatText('');
    } catch {
      toast.error('Network error reaching ORBIT AI.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-1 flex-col justify-between gap-4 overflow-y-auto p-4">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/ai"
            className={buttonVariants({ variant: 'secondary', size: 'sm', className: 'w-full' })}
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            Open full ORBIT AI workspace
          </Link>
        </div>

        <form onSubmit={handleNlDraft} className="space-y-1.5 rounded-[12px] border border-border bg-surface-sunken/40 p-3">
          <label
            htmlFor="panel-nl-tx"
            className="flex items-center gap-1.5 text-xs font-medium text-text-primary"
          >
            <Wallet className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Quick NL Expense / Income
          </label>
          <div className="flex gap-1.5">
            <Input
              id="panel-nl-tx"
              value={nlText}
              onChange={(e) => setNlText(e.target.value)}
              placeholder="₹450 groceries today"
              className="h-8 text-xs"
            />
            <Button type="submit" size="sm" variant="secondary" disabled={busy !== null || !nlText.trim()}>
              {busy === 'nl' ? '…' : 'Draft'}
            </Button>
          </div>
        </form>

        <form onSubmit={handleQuickChat} className="space-y-2">
          <Textarea
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            placeholder="Ask about your spending, tasks, habits, or projects…"
            aria-label="Quick question for ORBIT AI"
            rows={3}
            className="text-xs"
          />
          <Button
            type="submit"
            variant="ai"
            size="sm"
            disabled={busy !== null || !chatText.trim()}
            className="w-full"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            {busy === 'chat' ? 'Thinking…' : 'Ask ORBIT AI'}
          </Button>
        </form>

        {proposals.slice(0, 2).map((p) => (
          <AiProposalCard
            key={p.id}
            proposal={p}
            onStatusChange={(id, nextStatus) =>
              setProposals((prev) =>
                prev.map((row) => (row.id === id ? { ...row, status: nextStatus } : row)),
              )
            }
          />
        ))}

        {replyMd ? (
          <div className="rounded-[12px] border border-border bg-surface-sunken/40 p-3 text-xs">
            <div className="mb-1.5 flex items-center gap-1 font-medium text-accent-ai">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              ORBIT AI
            </div>
            <MarkdownPreview markdown={replyMd} />
          </div>
        ) : null}
      </div>

      <div className="space-y-2">
        <p className="text-[11px] text-text-tertiary">
          Manage AI scopes anytime in{' '}
          <Link href="/settings/privacy" className="text-primary underline">
            Settings → Privacy &amp; AI
          </Link>
          .
        </p>
        <p className="rounded-[10px] border border-border bg-surface-sunken p-2.5 text-[11px] text-text-secondary">
          {AI_DISCLAIMER_FOOTER}
        </p>
      </div>
    </div>
  );
}
