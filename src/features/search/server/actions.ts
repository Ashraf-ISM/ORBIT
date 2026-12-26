'use server';

import { z } from 'zod';
import { defineAction } from '@/lib/actions/define-action';
import {
  rankSemanticItems,
  type SemanticCorpusItem,
} from '@/features/vault/domain/semantic-search';

const searchSchema = z.object({
  query: z.string().trim().min(1).max(120),
  includeArchived: z.boolean().optional().default(false),
});

export interface WorkspaceSearchHit {
  entityType:
    | 'task'
    | 'goal'
    | 'note'
    | 'transaction'
    | 'document'
    | 'project'
    | 'skill'
    | 'journal';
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
      p_scopes: ['tasks', 'goals', 'notes', 'transactions', 'documents', 'projects', 'skills', 'journal'],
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

export interface SemanticWorkspaceHit {
  entityType: 'note' | 'document' | 'project' | 'journal';
  entityId: string;
  title: string;
  snippet: string;
  href: string;
  score: number;
  matchedTerms: string[];
}

/**
 * Permission-aware Semantic Knowledge Search (Master Spec §5 Vault).
 * Ranks RLS-scoped Notes, Documents (summaries + extracted text), Projects,
 * and (ONLY when `include_journal_in_search = true`) Journal entries via TF-IDF cosine similarity.
 */
export const semanticSearchAction = defineAction({
  name: 'search.semantic',
  schema: searchSchema,
  rateLimit: { bucket: 'search.semantic', max: 40, windowSec: 60 },
  handler: async ({ input, ctx }): Promise<SemanticWorkspaceHit[]> => {
    const includeJournal = ctx.settings.include_journal_in_search === true;

    const notesQuery = ctx.supabase
      .from('notes')
      .select('id, title, content_md, tags, updated_at, archived_at')
      .order('updated_at', { ascending: false })
      .limit(120);
    if (!input.includeArchived) {
      notesQuery.is('archived_at', null);
    }

    const [notesRes, docsRes, projectsRes, journalRes] = await Promise.all([
      notesQuery,
      ctx.supabase
        .from('documents')
        .select('id, name, ai_summary, extracted_text, tags, updated_at')
        .eq('status', 'ready')
        .order('updated_at', { ascending: false })
        .limit(80),
      ctx.supabase
        .from('projects')
        .select('id, name, description_md, updated_at')
        .order('updated_at', { ascending: false })
        .limit(60),
      includeJournal
        ? ctx.supabase
            .from('journal_entries')
            .select('id, title, entry_date, content_md, tags, updated_at')
            .order('entry_date', { ascending: false })
            .limit(80)
        : Promise.resolve({ data: [] }),
    ]);

    const corpus: SemanticCorpusItem[] = [
      ...(notesRes.data ?? []).map((n) => ({
        id: n.id,
        kind: 'note' as const,
        title: n.title,
        body: n.content_md.slice(0, 3000),
        tags: n.tags,
        href: `/vault/notes/${n.id}`,
        updatedAt: n.updated_at,
      })),
      ...(docsRes.data ?? []).map((d) => ({
        id: d.id,
        kind: 'document' as const,
        title: d.name,
        body: `${d.ai_summary ?? ''} ${(d.extracted_text ?? '').slice(0, 2500)}`.trim(),
        tags: d.tags,
        href: `/vault/documents/${d.id}`,
        updatedAt: d.updated_at,
      })),
      ...(projectsRes.data ?? []).map((p) => ({
        id: p.id,
        kind: 'project' as const,
        title: p.name,
        body: (p.description_md ?? '').slice(0, 2500),
        href: `/career/projects/${p.id}`,
        updatedAt: p.updated_at,
      })),
      ...(journalRes.data ?? []).map((j) => ({
        id: j.id,
        kind: 'journal' as const,
        title: j.title || `Journal — ${j.entry_date}`,
        body: j.content_md.slice(0, 2500),
        tags: j.tags,
        href: `/journal/${j.id}`,
        updatedAt: j.updated_at,
      })),
    ];

    return rankSemanticItems(input.query, corpus, 15).map((hit) => ({
      entityType: hit.kind,
      entityId: hit.id,
      title: hit.title,
      snippet: hit.snippet,
      href: hit.href,
      score: hit.score,
      matchedTerms: hit.matchedTerms,
    }));
  },
});
