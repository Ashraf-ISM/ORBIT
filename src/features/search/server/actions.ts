'use server';

import { z } from 'zod';
import { defineAction } from '@/lib/actions/define-action';

const searchSchema = z.object({
  query: z.string().trim().min(1).max(120),
  includeArchived: z.boolean().optional().default(false),
});

export interface WorkspaceSearchHit {
  entityType: 'task' | 'goal' | 'note' | 'transaction';
  entityId: string;
  title: string;
  snippet: string;
  href: string;
  updatedAt: string;
}

export const searchWorkspaceAction = defineAction({
  name: 'search.workspace',
  schema: searchSchema,
  rateLimit: { bucket: 'search.query', max: 60, windowSec: 60 },
  handler: async ({ input, ctx }): Promise<WorkspaceSearchHit[]> => {
    const { data, error } = await ctx.supabase.rpc('search_workspace', {
      p_query: input.query,
      p_scopes: ['tasks', 'goals', 'notes', 'transactions'],
      p_include_archived: input.includeArchived,
      p_limit: 24,
    });

    if (error) throw error;
    return (data ?? []).map((row) => ({
      entityType: row.entity_type,
      entityId: row.entity_id,
      title: row.title,
      snippet: row.snippet,
      href: row.href,
      updatedAt: row.updated_at,
    }));
  },
});
