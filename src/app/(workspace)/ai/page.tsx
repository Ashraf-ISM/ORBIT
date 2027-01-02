import type { Metadata } from 'next';
import { ShieldCheck } from 'lucide-react';
import { z } from 'zod';
import { requireWorkspaceContext } from '@/lib/auth/session';
import { PageHeader } from '@/components/shared/page-header';
import { Badge } from '@/components/ui/badge';
import { getAiWorkspaceData } from '@/features/ai/server/queries';
import { AiWorkspaceClient } from '@/features/ai/components/ai-workspace-client';

export const metadata: Metadata = {
  title: 'ORBIT AI',
};

export default async function AiPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireWorkspaceContext();
  const sp = await searchParams;
  const rawC = typeof sp.c === 'string' ? sp.c : null;
  const requestedId = rawC && z.string().uuid().safeParse(rawC).success ? rawC : null;

  const data = await getAiWorkspaceData(ctx, requestedId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="ORBIT AI"
        description="Your private, permission-scoped assistant with read tools, natural-language drafts, and mandatory human confirmation before writes."
        actions={
          <Badge variant="ai" className="px-3 py-1 text-xs">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Preview &amp; Confirm
          </Badge>
        }
      />
      <AiWorkspaceClient
        key={data.activeConversationId ?? 'new'}
        providerConfigured={data.providerConfigured}
        providerStatus={data.providerStatus}
        consented={data.consented}
        historyEnabled={data.historyEnabled}
        grantedScopes={data.grantedScopes}
        scopeSettings={data.scopeSettings}
        planId={data.planId}
        weeklyReviewEnabled={data.weeklyReviewEnabled}
        monthlyReportEnabled={data.monthlyReportEnabled}
        usage={data.usage}
        conversations={data.conversations}
        activeConversationId={data.activeConversationId}
        initialMessages={data.messages}
        initialProposals={data.proposals}
        insights={data.insights}
      />
    </div>
  );
}
