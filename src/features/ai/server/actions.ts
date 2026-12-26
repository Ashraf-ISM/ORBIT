'use server';

import { z } from 'zod';
import { defineAction } from '@/lib/actions/define-action';
import { OrbitError } from '@/lib/errors';
import {
  confirmProposalSchema,
  deleteConversationSchema,
  generateAiInsightSchema,
  grantAiConsentSchema,
  nlTransactionRequestSchema,
  rejectProposalSchema,
  renameConversationSchema,
} from '@/features/ai/schemas';
import {
  confirmAiProposalService,
  rejectAiProposalService,
} from '@/features/ai/server/proposals';
import { generateAiInsightService } from '@/features/ai/server/insights';
import { draftNlTransactionService } from '@/features/ai/server/nl-transaction-service';

const AI_PATHS = ['/ai', '/dashboard', '/settings/privacy', '/settings/data'];

export const grantAiConsentAction = defineAction({
  name: 'ai.grantConsent',
  schema: grantAiConsentSchema,
  rateLimit: { bucket: 'ai.consent', max: 20, windowSec: 60 },
  revalidatePaths: AI_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('user_settings')
      .update({
        ai_consented_at: ctx.now.toISOString(),
        ai_access_finance: input.aiAccessFinance,
        ai_access_planner: input.aiAccessPlanner,
        ai_access_growth: input.aiAccessGrowth,
        ai_access_career: input.aiAccessCareer,
        ai_access_notes: input.aiAccessNotes,
        ai_access_documents: input.aiAccessDocuments,
        ai_access_journal: input.aiAccessJournal,
        ai_history_enabled: input.aiHistoryEnabled,
      })
      .eq('user_id', ctx.user.id);
    if (error) throw error;
    return { consented: true };
  },
});

export const renameConversationAction = defineAction({
  name: 'ai.renameConversation',
  schema: renameConversationSchema,
  rateLimit: { bucket: 'ai.conv', max: 60, windowSec: 60 },
  revalidatePaths: ['/ai'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('ai_conversations')
      .update({ title: input.title })
      .eq('id', input.id)
      .select('id, title')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Conversation not found.');
    return data;
  },
});

export const deleteConversationAction = defineAction({
  name: 'ai.deleteConversation',
  schema: deleteConversationSchema,
  rateLimit: { bucket: 'ai.conv', max: 30, windowSec: 60 },
  revalidatePaths: ['/ai'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('ai_conversations').delete().eq('id', input.id);
    if (error) throw error;
    return { deleted: true };
  },
});

export const deleteAllAiDataAction = defineAction({
  name: 'ai.deleteAllData',
  schema: z.object({}),
  rateLimit: { bucket: 'ai.erasure', max: 10, windowSec: 3600 },
  revalidatePaths: ['/ai', '/settings/data', '/vault/documents', '/dashboard'],
  handler: async ({ ctx }) => {
    const { data, error } = await ctx.supabase.rpc('delete_all_ai_data');
    if (error) throw error;
    return data;
  },
});

export const confirmAiProposalAction = defineAction({
  name: 'ai.confirmProposal',
  schema: confirmProposalSchema,
  rateLimit: { bucket: 'ai.confirm', max: 60, windowSec: 60 },
  revalidatePaths: ['/ai'],
  handler: async ({ input, ctx }) => {
    return confirmAiProposalService({
      userId: ctx.user.id,
      timezone: ctx.profile.timezone,
      proposalId: input.proposalId,
      overrides: input.overrides,
    });
  },
});

export const rejectAiProposalAction = defineAction({
  name: 'ai.rejectProposal',
  schema: rejectProposalSchema,
  rateLimit: { bucket: 'ai.confirm', max: 60, windowSec: 60 },
  revalidatePaths: ['/ai'],
  handler: async ({ input }) => {
    const ok = await rejectAiProposalService(input.proposalId);
    return { rejected: ok };
  },
});

export const generateAiInsightAction = defineAction({
  name: 'ai.generateInsight',
  schema: generateAiInsightSchema,
  rateLimit: { bucket: 'ai.insight', max: 10, windowSec: 3600 },
  revalidatePaths: ['/ai', '/dashboard'],
  handler: async ({ input, ctx }) => {
    return generateAiInsightService({
      ctx: {
        user: ctx.user,
        profile: ctx.profile,
        settings: ctx.settings,
        consentsComplete: true,
      },
      period: input.period,
    });
  },
});

export const proposeNlTransactionAction = defineAction({
  name: 'ai.proposeNlTransaction',
  schema: nlTransactionRequestSchema,
  rateLimit: { bucket: 'ai.nltx', max: 30, windowSec: 60 },
  revalidatePaths: ['/ai'],
  handler: async ({ input, ctx }) => {
    return draftNlTransactionService({
      ctx: {
        user: ctx.user,
        profile: ctx.profile,
        settings: ctx.settings,
        consentsComplete: true,
      },
      text: input.text,
      conversationId: input.conversationId,
    });
  },
});
