'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  CalendarRange,
  FileEdit,
  Lock,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wallet,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { UsageMeter } from '@/components/shared/usage-meter';
import { MarkdownPreview } from '@/features/vault/components/markdown-preview';
import { AiConsentGate, type InitialScopePrefs } from '@/features/ai/components/ai-consent-gate';
import { AiProposalCard } from '@/features/ai/components/ai-proposal-card';
import { AI_DISCLAIMER_FOOTER } from '@/features/ai/domain/safety';
import type { AiScope } from '@/features/ai/domain/scopes';
import {
  deleteAllAiDataAction,
  deleteConversationAction,
  generateAiInsightAction,
  renameConversationAction,
} from '@/features/ai/server/actions';
import type {
  AiConversationRow,
  AiInsightRow,
  AiMessageRow,
  AiProposalRow,
} from '@/features/ai/server/queries';
import type { AiProviderPreference } from '@/features/ai/domain/provider-helpers';
import type { AiProviderStatusSummary } from '@/lib/ai/provider';
import { cn } from '@/lib/utils/cn';

const STARTER_PROMPTS = [
  'How much did I spend on food this month?',
  'Add an expense of ₹450 for groceries today',
  'What payments are due next week?',
  'Create a 7-day study plan for my active projects',
  'Which habits have I missed this week?',
  'Summarize my active projects and skills',
] as const;

interface UiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string | null;
  toolSummaries?: Array<{ name: string; summary: string }>;
}

export interface AiWorkspaceClientProps {
  providerConfigured: boolean;
  providerStatus: AiProviderStatusSummary;
  consented: boolean;
  historyEnabled: boolean;
  grantedScopes: AiScope[];
  scopeSettings: InitialScopePrefs;
  planId: string;
  weeklyReviewEnabled: boolean;
  monthlyReportEnabled: boolean;
  usage: {
    messagesUsed: number;
    messagesLimit: number | null;
    messagesRemaining: number | null;
    docActionsUsed: number;
    docActionsLimit: number | null;
    docActionsRemaining: number | null;
  };
  conversations: AiConversationRow[];
  activeConversationId: string | null;
  initialMessages: AiMessageRow[];
  initialProposals: AiProposalRow[];
  insights: AiInsightRow[];
}

export function AiWorkspaceClient(props: AiWorkspaceClientProps) {
  const router = useRouter();
  const [consented, setConsented] = React.useState(props.consented);
  const [activeTab, setActiveTab] = React.useState<'chat' | 'insights'>('chat');

  const [conversationId, setConversationId] = React.useState<string | null>(
    props.activeConversationId,
  );
  const [selectedProvider, setSelectedProvider] = React.useState<AiProviderPreference>(
    props.providerStatus.defaultPreference,
  );
  const [messages, setMessages] = React.useState<UiChatMessage[]>(() =>
    props.initialMessages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({
        id: m.id,
        role: m.role as 'user' | 'assistant',
        content: m.content,
        model: m.model,
        toolSummaries: Array.isArray(m.tool_calls)
          ? (m.tool_calls as Array<{ name: string; summary: string }>)
          : undefined,
      })),
  );
  const [proposals, setProposals] = React.useState<AiProposalRow[]>(props.initialProposals);
  const [draftInput, setDraftInput] = React.useState('');
  const [sending, setSending] = React.useState(false);

  const [nlTxText, setNlTxText] = React.useState('');
  const [draftingNlTx, setDraftingNlTx] = React.useState(false);

  const [renamingId, setRenamingId] = React.useState<string | null>(null);
  const [renameTitle, setRenameTitle] = React.useState('');
  const [deleteConvTarget, setDeleteConvTarget] = React.useState<AiConversationRow | null>(null);
  const [deleteAllOpen, setDeleteAllOpen] = React.useState(false);
  const [erasing, setErasing] = React.useState(false);

  const [generatingPeriod, setGeneratingPeriod] = React.useState<'week' | 'month' | null>(null);
  const [remainingMsgs, setRemainingMsgs] = React.useState<number | null>(
    props.usage.messagesRemaining,
  );
  const msgCounterRef = React.useRef(0);

  if (!consented) {
    return (
      <div className="space-y-6">
        <AiConsentGate initial={props.scopeSettings} onGranted={() => setConsented(true)} />
      </div>
    );
  }

  const nextLocalId = (prefix: 'u' | 'a') => {
    msgCounterRef.current += 1;
    return `${prefix}-${msgCounterRef.current}`;
  };

  const handleSendChat = async (textOverride?: string) => {
    const content = (textOverride ?? draftInput).trim();
    if (!content || sending) return;

    const tempUserId = nextLocalId('u');
    const nextHistory = messages.map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, { id: tempUserId, role: 'user', content }]);
    setDraftInput('');
    setSending(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId,
          message: content,
          transientHistory: props.historyEnabled ? [] : nextHistory.slice(-20),
          provider: selectedProvider,
        }),
      });

      const json = (await res.json()) as {
        ok?: boolean;
        data?: {
          conversationId: string | null;
          assistantContent: string;
          toolSummaries: Array<{ name: string; summary: string }>;
          proposals: AiProposalRow[];
          remainingMessages: number | null;
          model?: string;
        };
        error?: { code?: string; message?: string };
      };

      if (!res.ok || !json.ok || !json.data) {
        toast.error(json.error?.message ?? 'Could not complete AI request.');
        setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
        setDraftInput(content);
        return;
      }

      if (json.data.conversationId && json.data.conversationId !== conversationId) {
        setConversationId(json.data.conversationId);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: nextLocalId('a'),
          role: 'assistant',
          content: json.data!.assistantContent,
          model: json.data!.model ?? null,
          toolSummaries: json.data!.toolSummaries,
        },
      ]);

      if (json.data.proposals.length > 0) {
        setProposals((prev) => [...json.data!.proposals, ...prev]);
      }

      if (json.data.remainingMessages !== null) {
        setRemainingMsgs(json.data.remainingMessages);
      }

      if (props.historyEnabled) {
        router.refresh();
      }
    } catch {
      toast.error('Network error contacting ORBIT AI.');
      setMessages((prev) => prev.filter((m) => m.id !== tempUserId));
      setDraftInput(content);
    } finally {
      setSending(false);
    }
  };

  const handleDraftNlTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = nlTxText.trim();
    if (!text || draftingNlTx) return;
    setDraftingNlTx(true);
    try {
      const res = await fetch('/api/ai/nl-transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, conversationId }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { proposal: AiProposalRow; extractor: string };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        toast.error(json.error?.message ?? 'Could not parse transaction draft.');
        return;
      }
      setProposals((prev) => [json.data!.proposal, ...prev]);
      setNlTxText('');
      toast.info('Transaction draft created below — review and click Confirm & Save.');
    } catch {
      toast.error('Network error drafting transaction.');
    } finally {
      setDraftingNlTx(false);
    }
  };

  const handleRenameSubmit = async (id: string) => {
    if (!renameTitle.trim()) return;
    const res = await renameConversationAction({ id, title: renameTitle.trim() });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setRenamingId(null);
    toast.success('Conversation renamed.');
    router.refresh();
  };

  const handleDeleteConversation = async () => {
    if (!deleteConvTarget) return;
    setErasing(true);
    const res = await deleteConversationAction({ id: deleteConvTarget.id });
    setErasing(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    if (conversationId === deleteConvTarget.id) {
      setConversationId(null);
      setMessages([]);
    }
    setDeleteConvTarget(null);
    toast.success('Conversation deleted.');
    router.push('/ai');
    router.refresh();
  };

  const handleDeleteAllAi = async () => {
    setErasing(true);
    const res = await deleteAllAiDataAction({});
    setErasing(false);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    setDeleteAllOpen(false);
    setConversationId(null);
    setMessages([]);
    setProposals([]);
    toast.success('All AI conversations, proposals, insights, and document summaries deleted.');
    router.push('/ai');
    router.refresh();
  };

  const handleGenerateInsight = async (period: 'week' | 'month') => {
    setGeneratingPeriod(period);
    const res = await generateAiInsightAction({ period });
    setGeneratingPeriod(null);
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(`Generated ${period}ly AI review.`);
    router.refresh();
  };

  const usedMsgs =
    props.usage.messagesLimit !== null && remainingMsgs !== null
      ? Math.max(props.usage.messagesLimit - remainingMsgs, 0)
      : props.usage.messagesUsed;
  const quotaExhausted = remainingMsgs !== null && remainingMsgs <= 0;

  return (
    <div className="space-y-6">
      {/* Top Status & Usage Strip */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-text-secondary">
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  Authorized scopes:
                </span>
                {props.grantedScopes.length === 0 ? (
                  <Badge variant="warning">None enabled</Badge>
                ) : (
                  props.grantedScopes.map((scope) => (
                    <Badge key={scope} variant={scope === 'journal' ? 'warning' : 'default'}>
                      {scope}
                    </Badge>
                  ))
                )}
              </div>
              <p className="text-xs text-text-tertiary">
                {props.historyEnabled
                  ? 'Conversation history is saved (delete any thread or all AI data anytime).'
                  : 'Ephemeral mode: conversation history is OFF and never stored in Postgres.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                href="/settings/privacy"
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Scopes &amp; Privacy
              </Link>
              <div className="orbit-glass-pill inline-flex rounded-[12px] p-0.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className={cn(
                    'rounded-[9px] px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                    activeTab === 'chat'
                      ? 'orbit-nav-active text-primary dark:text-white'
                      : 'text-text-secondary hover:text-text-primary',
                  )}
                >
                  Chat &amp; Drafts
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('insights')}
                  className={cn(
                    'rounded-[9px] px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                    activeTab === 'insights'
                      ? 'orbit-nav-active text-primary dark:text-white'
                      : 'text-text-secondary hover:text-text-primary',
                  )}
                >
                  Reviews ({props.insights.length})
                </button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3 p-4">
            <UsageMeter
              label="AI Messages (monthly)"
              used={usedMsgs}
              limit={props.usage.messagesLimit}
              unit="msgs"
            />
            <UsageMeter
              label="Document AI (monthly)"
              used={props.usage.docActionsUsed}
              limit={props.usage.docActionsLimit}
              unit="docs"
            />
          </CardContent>
        </Card>
      </div>

      {activeTab === 'insights' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-accent-ai" aria-hidden="true" />
                  AI Weekly &amp; Monthly Reviews
                </CardTitle>
                <CardDescription>
                  Generated strictly from pre-computed aggregate metrics within your granted scopes
                  (Plus+: Weekly Review · Pro: Monthly Report · Current plan:{' '}
                  <strong className="uppercase">{props.planId}</strong>).
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="ai"
                  size="sm"
                  disabled={!props.weeklyReviewEnabled || generatingPeriod !== null}
                  onClick={() => void handleGenerateInsight('week')}
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  {generatingPeriod === 'week'
                    ? 'Generating…'
                    : props.weeklyReviewEnabled
                      ? 'Generate Weekly Review'
                      : 'Weekly Review (Plus+)'}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!props.monthlyReportEnabled || generatingPeriod !== null}
                  onClick={() => void handleGenerateInsight('month')}
                >
                  {generatingPeriod === 'month'
                    ? 'Generating…'
                    : props.monthlyReportEnabled
                      ? 'Generate Monthly Report'
                      : 'Monthly Report (Pro)'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {props.insights.length === 0 ? (
                <div className="rounded-[12px] border border-dashed border-border p-6 text-center text-sm text-text-secondary">
                  No AI reviews generated yet. Deterministic rule-based weekly insights are always
                  available for free on your{' '}
                  <Link href="/dashboard" className="font-medium text-primary hover:underline">
                    Dashboard
                  </Link>
                  .
                </div>
              ) : (
                props.insights.map((ins) => (
                  <Card key={ins.id} className="bg-surface-sunken/30">
                    <CardHeader className="pb-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <CardTitle className="text-base capitalize">
                          {ins.period}ly Review — starting {ins.period_start}
                        </CardTitle>
                        <div className="flex flex-wrap gap-1.5">
                          {ins.data_scopes.map((s) => (
                            <Badge key={s} variant="default">
                              {s}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <MarkdownPreview markdown={ins.content_md} />
                    </CardContent>
                  </Card>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-4">
          {/* Conversation Sidebar */}
          <Card className="lg:col-span-1">
            <CardHeader className="space-y-2 pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">Conversations</CardTitle>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setConversationId(null);
                    setMessages([]);
                    router.push('/ai');
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  New
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {props.conversations.length === 0 ? (
                <p className="text-xs text-text-secondary">
                  No saved conversations yet. Start a chat on the right.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {props.conversations.map((conv) => {
                    const active = conv.id === conversationId;
                    return (
                      <li
                        key={conv.id}
                        className={cn(
                          'rounded-[11px] border p-2 text-xs transition-all',
                          active
                            ? 'orbit-nav-active text-primary dark:text-white'
                            : 'border-transparent hover:bg-[var(--glass-bg-subtle)]',
                        )}
                      >
                        {renamingId === conv.id ? (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleRenameSubmit(conv.id);
                            }}
                            className="flex gap-1"
                          >
                            <Input
                              value={renameTitle}
                              onChange={(e) => setRenameTitle(e.target.value)}
                              className="h-7 text-xs"
                              autoFocus
                            />
                            <Button type="submit" size="sm" variant="primary" className="h-7 px-2">
                              Save
                            </Button>
                          </form>
                        ) : (
                          <div className="flex items-center justify-between gap-1">
                            <Link
                              href={`/ai?c=${conv.id}`}
                              className="min-w-0 flex-1 truncate font-medium text-text-primary"
                            >
                              {conv.title}
                            </Link>
                            <div className="flex shrink-0 items-center gap-0.5">
                              <button
                                type="button"
                                aria-label={`Rename ${conv.title}`}
                                onClick={() => {
                                  setRenamingId(conv.id);
                                  setRenameTitle(conv.title);
                                }}
                                className="rounded p-1 text-text-tertiary hover:text-text-primary"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${conv.title}`}
                                onClick={() => setDeleteConvTarget(conv)}
                                className="rounded p-1 text-text-tertiary hover:text-danger"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="border-t border-border pt-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeleteAllOpen(true)}
                  className="w-full justify-start text-danger hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete all AI data
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Main Chat & Proposals Column */}
          <div className="space-y-4 lg:col-span-3">
            {/* Quick Natural-Language Transaction Drafter (AI-03) */}
            {props.grantedScopes.includes('finance') ? (
              <Card className="orbit-glass-kpi-violet border-violet-400/35">
                <CardContent className="p-4">
                  <form onSubmit={handleDraftNlTransaction} className="space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
                      <Wallet className="h-3.5 w-3.5 text-primary dark:text-indigo-300" aria-hidden="true" />
                      Natural-Language Transaction Draft (preview &amp; confirm before saving)
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        value={nlTxText}
                        onChange={(e) => setNlTxText(e.target.value)}
                        placeholder='e.g. "Spent ₹450 on groceries via UPI today" or "kal 200 ka petrol"'
                        aria-label="Describe a transaction in natural language"
                      />
                      <Button
                        type="submit"
                        variant="ai"
                        disabled={draftingNlTx || !nlTxText.trim()}
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        {draftingNlTx ? 'Drafting…' : 'Draft preview'}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            ) : null}

            {/* Pending / Recent Proposals */}
            {proposals.filter((p) => p.status === 'pending').length > 0 ? (
              <div className="space-y-3">
                {proposals
                  .filter((p) => p.status === 'pending')
                  .slice(0, 4)
                  .map((p) => (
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
              </div>
            ) : null}

            {/* Chat Panel */}
            <Card>
              <CardContent className="space-y-4 p-5">
                {props.providerStatus.availableProviders.length > 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-border/70 bg-surface-sunken/30 px-3 py-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium text-text-secondary">
                        <Sparkles className="h-3.5 w-3.5 text-accent-ai" aria-hidden="true" />
                        Active model:
                      </span>
                      <Badge variant="ai">
                        {selectedProvider === 'auto'
                          ? `${props.providerStatus.activeProvider === 'gemini' ? 'Gemini' : 'OpenAI'} · ${props.providerStatus.activeChatModel}`
                          : (() => {
                              const found = props.providerStatus.availableProviders.find(
                                (p) => p.id === selectedProvider,
                              );
                              return found
                                ? `${found.id === 'gemini' ? 'Gemini' : 'OpenAI'} · ${found.chatModel}`
                                : props.providerStatus.activeChatModel ?? 'Auto';
                            })()}
                      </Badge>
                    </div>
                    {props.providerStatus.availableProviders.length > 1 ? (
                      <div
                        role="group"
                        aria-label="Choose AI provider"
                        className="orbit-glass-pill inline-flex rounded-[10px] p-0.5"
                      >
                        {(
                          [
                            { id: 'auto', label: 'Auto' },
                            { id: 'gemini', label: 'Gemini' },
                            { id: 'openai', label: 'OpenAI' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setSelectedProvider(opt.id)}
                            aria-pressed={selectedProvider === opt.id}
                            className={cn(
                              'cursor-pointer rounded-[8px] px-2.5 py-1 text-[11px] font-medium transition-all',
                              selectedProvider === opt.id
                                ? 'orbit-nav-active text-primary dark:text-white'
                                : 'text-text-secondary hover:text-text-primary',
                            )}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {!props.providerConfigured ? (
                  <div className="flex items-start gap-2.5 rounded-[10px] border border-warning/40 bg-warning-soft/50 p-3 text-xs text-warning">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="font-medium">Live AI chat is not enabled on this environment yet</p>
                      <p>
                        Multi-turn LLM chat requires the server AI provider to be configured by
                        your workspace administrator. The Natural-Language Transaction Draft bar
                        above works right now using ORBIT’s local Indian/English parser.
                      </p>
                    </div>
                  </div>
                ) : null}

                {messages.length === 0 ? (
                  <div className="space-y-6 py-4">
                    {/* Cosmic Glowing Orbital Ring Hero (Reference Image 3 Panel 8) */}
                    <div className="flex flex-col items-center text-center">
                      <div className="relative flex h-20 w-20 items-center justify-center">
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 rounded-full bg-gradient-to-tr from-sky-500/35 via-indigo-500/35 to-violet-500/40 blur-xl"
                        />
                        <svg
                          viewBox="0 0 80 80"
                          className="relative h-16 w-16"
                          aria-hidden="true"
                        >
                          <defs>
                            <linearGradient id="aiOrbGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                              <stop offset="0%" stopColor="#38bdf8" />
                              <stop offset="50%" stopColor="#6366f1" />
                              <stop offset="100%" stopColor="#c084fc" />
                            </linearGradient>
                          </defs>
                          <circle
                            cx="40"
                            cy="40"
                            r="28"
                            fill="none"
                            stroke="url(#aiOrbGrad)"
                            strokeWidth="4.5"
                          />
                          <circle
                            cx="40"
                            cy="40"
                            r="20"
                            fill="none"
                            stroke="url(#aiOrbGrad)"
                            strokeWidth="1.25"
                            strokeOpacity="0.45"
                          />
                        </svg>
                      </div>
                      <h2 className="mt-3 text-lg font-bold tracking-tight text-text-primary">
                        How can I help you today?
                      </h2>
                      <p className="mt-1 max-w-md text-xs text-text-secondary">
                        Ask questions about your authorized workspace data or draft transactions,
                        tasks, and notes with preview-and-confirm safety.
                      </p>
                    </div>

                    {/* 4 Capability Glass Cards (Reference Image 2 Panel 5) */}
                    <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                      {[
                        {
                          icon: BarChart3,
                          title: 'Analyze',
                          desc: 'Understand spending & habits',
                        },
                        {
                          icon: CalendarRange,
                          title: 'Plan',
                          desc: 'Draft tasks & schedules',
                        },
                        {
                          icon: FileEdit,
                          title: 'Draft',
                          desc: 'Notes, reviews & summaries',
                        },
                        {
                          icon: ShieldCheck,
                          title: 'With Your Control',
                          desc: 'Always preview & confirm',
                        },
                      ].map((cap) => {
                        const Icon = cap.icon;
                        return (
                          <div
                            key={cap.title}
                            className="orbit-glass-subtle rounded-[13px] p-3"
                          >
                            <Icon className="h-4 w-4 text-accent-ai" aria-hidden="true" />
                            <p className="mt-2 text-xs font-semibold text-text-primary">
                              {cap.title}
                            </p>
                            <p className="mt-0.5 text-[0.75rem] text-text-secondary">{cap.desc}</p>
                          </div>
                        );
                      })}
                    </div>

                    {/* Clickable Frosted Starter Prompts */}
                    <div className="grid gap-2 sm:grid-cols-2">
                      {STARTER_PROMPTS.map((prompt) => (
                        <button
                          key={prompt}
                          type="button"
                          disabled={sending || quotaExhausted}
                          onClick={() => void handleSendChat(prompt)}
                          className="orbit-glass-subtle cursor-pointer rounded-[12px] p-3 text-left text-xs font-medium text-text-secondary transition-all hover:border-[var(--glass-border-hover)] hover:text-text-primary disabled:opacity-50"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="max-h-[460px] space-y-4 overflow-y-auto pr-1">
                    {messages.map((msg) => (
                      <div
                        key={msg.id}
                        className={cn(
                          'rounded-[16px] p-4 text-sm',
                          msg.role === 'user'
                            ? 'orbit-glass-kpi-blue ml-auto max-w-[85%] text-text-primary'
                            : 'orbit-glass-subtle mr-auto max-w-[95%] text-text-primary',
                        )}
                      >
                        <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-text-tertiary">
                          <span>{msg.role === 'user' ? 'You' : 'ORBIT AI'}</span>
                          {msg.role === 'assistant' && msg.model ? (
                            <span className="font-mono text-[10px] font-normal text-text-tertiary">
                              {msg.model}
                            </span>
                          ) : null}
                        </div>
                        {msg.role === 'assistant' ? (
                          <div className="space-y-2.5">
                            {msg.toolSummaries && msg.toolSummaries.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {msg.toolSummaries.map((ts, i) => (
                                  <span
                                    key={`${ts.name}-${i}`}
                                    className="orbit-glass-pill inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] text-text-secondary"
                                  >
                                    <Wrench className="h-3 w-3 text-accent-ai" aria-hidden="true" />
                                    {ts.summary}
                                  </span>
                                ))}
                              </div>
                            ) : null}
                            <MarkdownPreview markdown={msg.content} />
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap">{msg.content}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {quotaExhausted ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-warning/40 bg-warning-soft/50 p-3 text-xs text-warning">
                    <span>
                      You have reached your monthly AI message limit for the{' '}
                      <strong className="uppercase">{props.planId}</strong> plan. Usage resets at
                      the start of the next UTC month.
                    </span>
                    <Link
                      href="/settings/billing"
                      className="font-semibold underline hover:opacity-80"
                    >
                      Upgrade plan →
                    </Link>
                  </div>
                ) : null}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSendChat();
                  }}
                  className="space-y-2"
                >
                  <Textarea
                    value={draftInput}
                    onChange={(e) => setDraftInput(e.target.value)}
                    placeholder="Ask about your spending, tasks, habits, projects, or ask me to draft records…"
                    aria-label="Message ORBIT AI"
                    rows={3}
                    disabled={sending || quotaExhausted}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] text-text-tertiary">{AI_DISCLAIMER_FOOTER}</p>
                    <Button
                      type="submit"
                      variant="ai"
                      disabled={sending || quotaExhausted || !draftInput.trim()}
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      {sending ? 'Thinking…' : 'Send'}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteConvTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteConvTarget(null);
        }}
        title="Delete this conversation?"
        description={`This permanently deletes "${deleteConvTarget?.title ?? ''}" and all of its messages.`}
        confirmLabel="Delete conversation"
        destructive
        isLoading={erasing}
        onConfirm={handleDeleteConversation}
      />

      <ConfirmDialog
        open={deleteAllOpen}
        onOpenChange={setDeleteAllOpen}
        title="Delete all AI data?"
        description="This permanently deletes all AI conversations, messages, action proposals, saved AI insights, memories, and cached document summaries. Your actual Vault documents, transactions, tasks, notes, and journal entries remain untouched."
        confirmLabel="Delete all AI data"
        destructive
        isLoading={erasing}
        onConfirm={handleDeleteAllAi}
      />
    </div>
  );
}
