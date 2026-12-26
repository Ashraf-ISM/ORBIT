import 'server-only';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { AiToolSchemaDef } from '@/lib/ai/provider';
import type { AiScope } from '@/features/ai/domain/scopes';
import { wrapUntrustedContent } from '@/features/ai/domain/safety';
import { resolveTransactionEntities } from '@/features/ai/domain/nl-transaction';
import { suggestFinanceCategory } from '@/features/ai/domain/category-suggest';
import { selectRelevantPassages } from '@/features/ai/domain/documents-text';
import {
  getFinanceAnalytics,
  getFinancePeriodSummary,
  getUpcomingPayments,
  listAccountsWithBalances,
  listBudgetsWithStatus,
  listCategories,
  listTransactions,
} from '@/features/finance/server/queries';
import {
  getTodayPlannerData,
  getUpcomingPlannerData,
  listEventsInRange,
  listTasksForView,
} from '@/features/planner/server/queries';
import { listGoalsWithProgress, listHabitsWithStats } from '@/features/growth/server/queries';
import { listProjectsWithProgress, listSkillsWithLogs } from '@/features/career/server/queries';
import { getNoteDetail, listNoteFolders, listNotes } from '@/features/vault/server/queries';
import { getDocumentDetail, listDocuments } from '@/features/vault/server/documents-queries';
import { getJournalEntry, listJournalEntries } from '@/features/journal/server/queries';
import { createAiProposal, type AiProposalRow } from '@/features/ai/server/proposals';
import {
  proposeBudgetAdjustmentPayloadSchema,
  proposeEventPayloadSchema,
  proposeHabitLogPayloadSchema,
  proposeNotePayloadSchema,
  proposeTasksPayloadSchema,
  proposeTransactionPayloadSchema,
} from '@/features/ai/schemas';
import { addDaysYmd } from '@/features/growth/domain/habits';

export interface AiToolExecutionContext {
  userId: string;
  conversationId: string | null;
  timezone: string;
  todayLocal: string;
  defaultCurrency: string;
  defaultAccountId: string | null;
  weekStart: number;
  createdProposals: AiProposalRow[];
}

export interface RegisteredAiTool {
  name: string;
  description: string;
  requiredScope: AiScope;
  parameters: Record<string, unknown>;
  execute: (
    rawArgs: Record<string, unknown>,
    ctx: AiToolExecutionContext,
  ) => Promise<{ result: unknown; summary: string }>;
}

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const ORBIT_AI_TOOLS: readonly RegisteredAiTool[] = [
  // =========================================================================
  // FINANCE READ TOOLS (ai_access_finance)
  // =========================================================================
  {
    name: 'finance_get_summary',
    description:
      'Get pre-computed income, expense, net cash flow, and savings rate grouped per currency for a date range (<= 366 days). Quote returned strings verbatim.',
    requiredScope: 'finance',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Start date YYYY-MM-DD' },
        to: { type: 'string', description: 'End date YYYY-MM-DD' },
      },
      required: ['from', 'to'],
    },
    execute: async (rawArgs) => {
      const parsed = z.object({ from: ymd, to: ymd }).parse(rawArgs);
      const summary = await getFinancePeriodSummary(parsed.from, parsed.to);
      return {
        result: { from: parsed.from, to: parsed.to, byCurrency: summary },
        summary: `Fetched finance summary (${parsed.from} to ${parsed.to}, ${summary.length} currency groups)`,
      };
    },
  },
  {
    name: 'finance_query_transactions',
    description:
      'Query user transactions with optional date range, type, text search, or limit (<= 25).',
    requiredScope: 'finance',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Start date YYYY-MM-DD' },
        to: { type: 'string', description: 'End date YYYY-MM-DD' },
        type: { type: 'string', enum: ['income', 'expense'] },
        text: { type: 'string', description: 'Keyword match on description/notes' },
        limit: { type: 'integer', minimum: 1, maximum: 25 },
      },
    },
    execute: async (rawArgs) => {
      const parsed = z
        .object({
          from: ymd.optional(),
          to: ymd.optional(),
          type: z.enum(['income', 'expense']).optional(),
          text: z.string().max(120).optional(),
          limit: z.coerce.number().int().min(1).max(25).default(15),
        })
        .parse(rawArgs);

      const page = await listTransactions({
        from: parsed.from,
        to: parsed.to,
        type: parsed.type,
        q: parsed.text,
        limit: parsed.limit,
      });

      const compact = page.items.map((t) => ({
        date: t.transactionDate,
        type: t.type,
        amount: t.amount,
        currency: t.currency,
        account: t.accountName,
        category: t.categoryName,
        description: wrapUntrustedContent('tx', t.description, 200),
      }));

      return {
        result: {
          count: compact.length,
          totalsByCurrency: page.totalsByCurrency,
          transactions: compact,
        },
        summary: `Queried ${compact.length} transactions`,
      };
    },
  },
  {
    name: 'finance_category_breakdown',
    description:
      'Get pre-computed spending or income breakdown by category for a date range.',
    requiredScope: 'finance',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Start date YYYY-MM-DD' },
        to: { type: 'string', description: 'End date YYYY-MM-DD' },
      },
      required: ['from', 'to'],
    },
    execute: async (rawArgs) => {
      const parsed = z.object({ from: ymd, to: ymd }).parse(rawArgs);
      const analytics = await getFinanceAnalytics(parsed.from, parsed.to, 6);
      return {
        result: {
          from: parsed.from,
          to: parsed.to,
          periodSummary: analytics.summary,
          expenseBreakdown: analytics.expenseBreakdown,
        },
        summary: `Fetched category breakdown (${analytics.expenseBreakdown.length} categories)`,
      };
    },
  },
  {
    name: 'finance_get_budgets',
    description: 'Get budgets with per-category limits, spent amounts, remaining amounts, and status.',
    requiredScope: 'finance',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      const budgets = await listBudgetsWithStatus();
      const compact = budgets.slice(0, 8).map((b) => ({
        id: b.id,
        name: b.name,
        period: `${b.startDate} to ${b.endDate}`,
        currency: b.currency,
        totalLimit: b.totalLimit,
        totalSpent: b.totalSpent,
        totalRemaining: b.totalRemaining,
        utilizationPct: b.overallUtilizationPct,
        lines: b.lines.map((l) => ({
          categoryId: l.categoryId,
          categoryName: l.categoryName,
          limitAmount: l.limitAmount,
          spentAmount: l.spentAmount,
          remainingAmount: l.remainingAmount,
          state: l.state,
        })),
      }));
      return {
        result: { budgets: compact },
        summary: `Fetched ${compact.length} budgets`,
      };
    },
  },
  {
    name: 'finance_get_upcoming_payments',
    description: 'Get upcoming recurring bills and loan EMIs due within the next N days (<= 60).',
    requiredScope: 'finance',
    parameters: {
      type: 'object',
      properties: {
        days: { type: 'integer', minimum: 1, maximum: 60 },
      },
    },
    execute: async (rawArgs, ctx) => {
      const parsed = z.object({ days: z.coerce.number().int().min(1).max(60).default(14) }).parse(rawArgs);
      const items = await getUpcomingPayments(ctx.todayLocal, parsed.days);
      return {
        result: { days: parsed.days, upcomingPayments: items },
        summary: `Fetched ${items.length} upcoming payments in next ${parsed.days}d`,
      };
    },
  },
  {
    name: 'finance_list_accounts',
    description: 'List active Finance accounts with types, currencies, and exact pre-computed balances.',
    requiredScope: 'finance',
    parameters: { type: 'object', properties: {} },
    execute: async () => {
      const accounts = await listAccountsWithBalances(false);
      return {
        result: {
          accounts: accounts.map((a) => ({
            id: a.id,
            name: a.name,
            type: a.type,
            currency: a.currency,
            balance: a.currentBalance,
            creditLimit: a.creditLimit,
          })),
        },
        summary: `Listed ${accounts.length} active finance accounts`,
      };
    },
  },
  {
    name: 'finance_suggest_category',
    description: 'Suggest the best matching user finance category for a transaction description.',
    requiredScope: 'finance',
    parameters: {
      type: 'object',
      properties: {
        description: { type: 'string' },
        type: { type: 'string', enum: ['income', 'expense'] },
      },
      required: ['description', 'type'],
    },
    execute: async (rawArgs) => {
      const parsed = z
        .object({
          description: z.string().min(1).max(200),
          type: z.enum(['income', 'expense']),
        })
        .parse(rawArgs);
      const [categories, recent] = await Promise.all([
        listCategories(false),
        listTransactions({ limit: 80 }),
      ]);
      const suggestion = suggestFinanceCategory({
        description: parsed.description,
        type: parsed.type,
        categories: categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
        recentTransactions: recent.items.map((t) => ({
          description: t.description,
          category_id: t.categoryId,
          type: t.type,
        })),
      });
      return {
        result: { suggestion },
        summary: suggestion
          ? `Suggested category "${suggestion.categoryName}"`
          : 'No matching category suggestion',
      };
    },
  },

  // =========================================================================
  // PLANNER READ TOOLS (ai_access_planner)
  // =========================================================================
  {
    name: 'planner_list_tasks',
    description: 'List tasks by view (today, upcoming, overdue, completed, all).',
    requiredScope: 'planner',
    parameters: {
      type: 'object',
      properties: {
        view: { type: 'string', enum: ['today', 'upcoming', 'overdue', 'completed', 'all'] },
        limit: { type: 'integer', minimum: 1, maximum: 50 },
      },
      required: ['view'],
    },
    execute: async (rawArgs, ctx) => {
      const parsed = z
        .object({
          view: z.enum(['today', 'upcoming', 'overdue', 'completed', 'all']),
          limit: z.coerce.number().int().min(1).max(50).default(25),
        })
        .parse(rawArgs);

      let items: Array<{
        id: string;
        title: string;
        status: string;
        priority: string;
        due_date: string | null;
        scheduled_date: string | null;
      }> = [];

      if (parsed.view === 'today') {
        const data = await getTodayPlannerData(ctx.todayLocal, ctx.timezone);
        items = [...data.overdue, ...data.today];
      } else if (parsed.view === 'upcoming') {
        const data = await getUpcomingPlannerData(ctx.todayLocal, ctx.timezone, 14);
        items = data.days.flatMap((d) => d.tasks);
      } else {
        items = await listTasksForView(parsed.view, ctx.todayLocal);
      }

      const compact = items.slice(0, parsed.limit).map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        dueDate: t.due_date,
        scheduledDate: t.scheduled_date,
      }));
      return {
        result: { view: parsed.view, count: compact.length, tasks: compact },
        summary: `Listed ${compact.length} ${parsed.view} tasks`,
      };
    },
  },
  {
    name: 'planner_list_events',
    description: 'List expanded calendar events and interview next steps within a date range (<= 31 days).',
    requiredScope: 'planner',
    parameters: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'Start date YYYY-MM-DD' },
        to: { type: 'string', description: 'End date YYYY-MM-DD' },
      },
      required: ['from', 'to'],
    },
    execute: async (rawArgs, ctx) => {
      const parsed = z.object({ from: ymd, to: ymd }).parse(rawArgs);
      const events = await listEventsInRange(parsed.from, parsed.to, ctx.timezone);
      const compact = events.slice(0, 40).map((e) => ({
        title: e.title,
        startAt: e.startAt,
        endAt: e.endAt,
        allDay: e.allDay,
        location: e.location,
      }));
      return {
        result: { from: parsed.from, to: parsed.to, events: compact },
        summary: `Listed ${compact.length} calendar events`,
      };
    },
  },

  // =========================================================================
  // GROWTH READ TOOLS (ai_access_growth)
  // =========================================================================
  {
    name: 'growth_habit_report',
    description:
      'Get active habits with supportive consistency percentages, current/best streaks, and recent missed dates.',
    requiredScope: 'growth',
    parameters: { type: 'object', properties: {} },
    execute: async (_rawArgs, ctx) => {
      const habits = await listHabitsWithStats(ctx.todayLocal, ctx.weekStart, false);
      const last7Cutoff = addDaysYmd(ctx.todayLocal, -6);
      const compact = habits.map((h) => ({
        id: h.habit.id,
        name: h.habit.name,
        schedule: h.habit.schedule,
        currentStreak: h.stats.currentStreak,
        bestStreak: h.stats.bestStreak,
        consistencyPct30d: h.stats.consistencyPct,
        missedDatesLast7d: h.stats.heatmap
          .filter((c) => c.date >= last7Cutoff && c.date <= ctx.todayLocal && c.state === 'missed')
          .map((c) => c.date),
        doneDatesLast7d: h.stats.heatmap
          .filter((c) => c.date >= last7Cutoff && c.date <= ctx.todayLocal && c.state === 'done')
          .map((c) => c.date),
      }));
      return {
        result: { today: ctx.todayLocal, habits: compact },
        summary: `Reviewed ${compact.length} active habits`,
      };
    },
  },
  {
    name: 'growth_list_goals',
    description: 'List user goals with progress percentages and target dates.',
    requiredScope: 'growth',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['active', 'completed', 'paused', 'archived'] },
      },
    },
    execute: async (rawArgs) => {
      const parsed = z
        .object({ status: z.enum(['active', 'completed', 'paused', 'archived']).optional() })
        .parse(rawArgs);
      const goals = await listGoalsWithProgress(parsed.status);
      const compact = goals.slice(0, 20).map((g) => ({
        id: g.goal.id,
        title: g.goal.title,
        category: g.goal.category,
        status: g.goal.status,
        targetDate: g.goal.target_date,
        progressPct: g.progress.percent,
        progressLabel: g.progress.label,
      }));
      return {
        result: { goals: compact },
        summary: `Listed ${compact.length} goals`,
      };
    },
  },

  // =========================================================================
  // CAREER READ TOOLS (ai_access_career)
  // =========================================================================
  {
    name: 'career_list_projects_and_skills',
    description: 'List Career projects (with progress and linked skills) and tracked skills (with levels & 30d practice minutes).',
    requiredScope: 'career',
    parameters: { type: 'object', properties: {} },
    execute: async (_rawArgs, ctx) => {
      const [projects, skills] = await Promise.all([
        listProjectsWithProgress(),
        listSkillsWithLogs(ctx.todayLocal),
      ]);
      return {
        result: {
          projects: projects.slice(0, 20).map((p) => ({
            id: p.project.id,
            name: p.project.name,
            status: p.project.status,
            isPortfolio: p.project.is_portfolio,
            targetDate: p.project.target_date,
            progressPct: p.progress.percent,
            skills: p.skillNames,
          })),
          skills: skills.slice(0, 30).map((s) => ({
            name: s.skill.name,
            category: s.skill.category,
            currentLevel: s.skill.current_level,
            targetLevel: s.skill.target_level,
            practiceMinutes30d: s.totalMinutes30d,
            lastPracticedOn: s.skill.last_practiced_on,
          })),
        },
        summary: `Loaded ${projects.length} projects and ${skills.length} skills`,
      };
    },
  },

  // =========================================================================
  // VAULT NOTES & DOCUMENTS READ TOOLS (ai_access_notes / ai_access_documents)
  // =========================================================================
  {
    name: 'notes_search',
    description: 'Search Vault Markdown notes by keyword (returns titles and short wrapped excerpts).',
    requiredScope: 'notes',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 10 },
      },
      required: ['query'],
    },
    execute: async (rawArgs) => {
      const parsed = z
        .object({ query: z.string().min(1).max(120), limit: z.coerce.number().int().min(1).max(10).default(6) })
        .parse(rawArgs);
      const notes = await listNotes({ q: parsed.query, limit: parsed.limit });
      return {
        result: {
          notes: notes.map((n) => ({
            id: n.id,
            title: n.title,
            tags: n.tags,
            updatedAt: n.updated_at,
            excerpt: wrapUntrustedContent(`note:${n.id}`, n.content_md.slice(0, 500), 500),
          })),
        },
        summary: `Found ${notes.length} notes matching "${parsed.query}"`,
      };
    },
  },
  {
    name: 'notes_get',
    description: 'Read a specific Vault note by UUID (content wrapped as untrusted user data, <= 8k chars).',
    requiredScope: 'notes',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
    execute: async (rawArgs) => {
      const parsed = z.object({ id: z.string().uuid() }).parse(rawArgs);
      const detail = await getNoteDetail(parsed.id);
      if (!detail) return { result: { found: false }, summary: 'Note not found' };
      return {
        result: {
          found: true,
          id: detail.note.id,
          title: detail.note.title,
          tags: detail.note.tags,
          content: wrapUntrustedContent(`note:${detail.note.id}`, detail.note.content_md, 8000),
        },
        summary: `Read Vault note "${detail.note.title}"`,
      };
    },
  },
  {
    name: 'documents_search_and_read',
    description: 'Search Vault documents or retrieve relevant passages from a specific document.',
    requiredScope: 'documents',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keyword or question' },
        documentId: { type: 'string', description: 'Optional specific document UUID' },
      },
      required: ['query'],
    },
    execute: async (rawArgs) => {
      const parsed = z
        .object({ query: z.string().min(1).max(200), documentId: z.string().uuid().optional() })
        .parse(rawArgs);

      if (parsed.documentId) {
        const doc = await getDocumentDetail(parsed.documentId);
        if (!doc) return { result: { found: false }, summary: 'Document not found' };
        const passages = doc.extracted_text
          ? selectRelevantPassages(doc.extracted_text, parsed.query, 4).map((p, i) => ({
              passage: i + 1,
              content: wrapUntrustedContent(`doc:${doc.id}#${p.chunkIndex}`, p.excerpt, 1500),
            }))
          : [];
        return {
          result: {
            found: true,
            id: doc.id,
            name: doc.name,
            aiSummary: doc.ai_summary ? wrapUntrustedContent(`doc_summary:${doc.id}`, doc.ai_summary, 2500) : null,
            passages,
          },
          summary: `Read passages from document "${doc.name}"`,
        };
      }

      const docs = await listDocuments({ q: parsed.query });
      return {
        result: {
          documents: docs.slice(0, 10).map((d) => ({
            id: d.id,
            name: d.name,
            kind: d.kind,
            mimeType: d.mime_type,
            hasSummary: Boolean(d.ai_summary),
            summaryPreview: d.ai_summary
              ? wrapUntrustedContent(`doc_summary:${d.id}`, d.ai_summary, 400)
              : null,
          })),
        },
        summary: `Found ${docs.length} Vault documents`,
      };
    },
  },

  // =========================================================================
  // PRIVATE JOURNAL READ TOOLS (ai_access_journal — STRICTLY OFF BY DEFAULT)
  // =========================================================================
  {
    name: 'journal_search',
    description: 'Search private journal entries (only available when user explicitly enabled ai_access_journal).',
    requiredScope: 'journal',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        date: { type: 'string', description: 'Optional YYYY-MM-DD' },
      },
    },
    execute: async (rawArgs) => {
      const parsed = z
        .object({ query: z.string().max(120).optional(), date: ymd.optional() })
        .parse(rawArgs);
      const entries = await listJournalEntries({ q: parsed.query, date: parsed.date, limit: 10 });
      return {
        result: {
          entries: entries.map((e) => ({
            id: e.id,
            date: e.entry_date,
            title: e.title,
            mood: e.mood,
            excerpt: wrapUntrustedContent(`journal:${e.id}`, e.content_md.slice(0, 400), 400),
          })),
        },
        summary: `Searched ${entries.length} journal entries`,
      };
    },
  },
  {
    name: 'journal_get',
    description: 'Read a single private journal entry by UUID (only available when ai_access_journal is enabled).',
    requiredScope: 'journal',
    parameters: {
      type: 'object',
      properties: { id: { type: 'string' } },
      required: ['id'],
    },
    execute: async (rawArgs) => {
      const parsed = z.object({ id: z.string().uuid() }).parse(rawArgs);
      const entry = await getJournalEntry(parsed.id);
      if (!entry) return { result: { found: false }, summary: 'Journal entry not found' };
      return {
        result: {
          found: true,
          id: entry.id,
          date: entry.entry_date,
          title: entry.title,
          mood: entry.mood,
          content: wrapUntrustedContent(`journal:${entry.id}`, entry.content_md, 6000),
        },
        summary: `Read journal entry (${entry.entry_date})`,
      };
    },
  },

  // =========================================================================
  // WRITE PROPOSAL TOOLS (NEVER MUTATE DIRECTLY — CREATE PENDING PROPOSALS)
  // =========================================================================
  {
    name: 'propose_transaction',
    description:
      'Draft a pending Finance income or expense transaction for user preview & confirmation. NEVER claims the transaction is saved until the user clicks Confirm.',
    requiredScope: 'finance',
    parameters: {
      type: 'object',
      properties: {
        type: { type: 'string', enum: ['income', 'expense'] },
        amount: { type: 'string', description: 'Positive decimal amount string, e.g. "450.00"' },
        currency: { type: 'string', description: '3-letter ISO code, e.g. INR' },
        date: { type: 'string', description: 'YYYY-MM-DD local date' },
        description: { type: 'string' },
        accountName: { type: 'string' },
        categoryName: { type: 'string' },
        paymentMethod: {
          type: 'string',
          enum: ['cash', 'upi', 'debit_card', 'credit_card', 'net_banking', 'wallet', 'cheque', 'other'],
        },
        notes: { type: 'string' },
      },
      required: ['type', 'amount', 'date', 'description'],
    },
    execute: async (rawArgs, ctx) => {
      const parsed = proposeTransactionPayloadSchema.parse({
        ...rawArgs,
        currency: (rawArgs.currency as string | undefined) ?? ctx.defaultCurrency,
      });

      const [accounts, categories] = await Promise.all([
        listAccountsWithBalances(false),
        listCategories(false),
      ]);

      const resolved = resolveTransactionEntities({
        type: parsed.type,
        currency: parsed.currency,
        accountHint: parsed.accountName ?? null,
        categoryHint: parsed.categoryName ?? null,
        defaultAccountId: ctx.defaultAccountId,
        accounts: accounts.map((a) => ({
          id: a.id,
          name: a.name,
          currency: a.currency,
          type: a.type,
          is_active: a.isActive,
        })),
        categories: categories.map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
      });

      const payload = {
        ...parsed,
        accountId: resolved.accountId,
        accountName: resolved.accountName,
        currency: resolved.accountCurrency ?? parsed.currency,
        categoryId: resolved.categoryId,
        categoryName: resolved.categoryName,
      };

      const preview = {
        warnings: resolved.warnings,
        accountOptions: accounts.map((a) => ({ id: a.id, name: a.name, currency: a.currency })),
        categoryOptions: categories
          .filter((c) => c.kind === parsed.type)
          .map((c) => ({ id: c.id, name: c.name })),
      };

      const proposal = await createAiProposal({
        userId: ctx.userId,
        conversationId: ctx.conversationId,
        toolName: 'propose_transaction',
        payload,
        preview,
      });
      ctx.createdProposals.push(proposal);

      return {
        result: {
          proposalId: proposal.id,
          status: 'pending_confirmation',
          note: 'NOT SAVED YET. Instruct the user to review and click Confirm on the transaction preview card.',
          warnings: resolved.warnings,
        },
        summary: `Drafted ${parsed.type} proposal (${payload.currency} ${Number(parsed.amount).toFixed(2)} — ${parsed.description})`,
      };
    },
  },
  {
    name: 'propose_tasks',
    description:
      'Draft a checklist of up to 20 Planner tasks (e.g. a weekly or 7-day study plan) for user confirmation.',
    requiredScope: 'planner',
    parameters: {
      type: 'object',
      properties: {
        tasks: {
          type: 'array',
          maxItems: 20,
          items: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
              dueDate: { type: 'string' },
              scheduledDate: { type: 'string' },
              priority: { type: 'string', enum: ['none', 'low', 'medium', 'high', 'urgent'] },
              tags: { type: 'array', items: { type: 'string' } },
            },
            required: ['title'],
          },
        },
      },
      required: ['tasks'],
    },
    execute: async (rawArgs, ctx) => {
      const parsed = proposeTasksPayloadSchema.parse(rawArgs);
      const proposal = await createAiProposal({
        userId: ctx.userId,
        conversationId: ctx.conversationId,
        toolName: 'propose_tasks',
        payload: parsed,
        preview: { count: parsed.tasks.length },
      });
      ctx.createdProposals.push(proposal);

      return {
        result: {
          proposalId: proposal.id,
          status: 'pending_confirmation',
          count: parsed.tasks.length,
          note: 'NOT SAVED YET. Tell the user they can untick any tasks and click Confirm.',
        },
        summary: `Drafted ${parsed.tasks.length} tasks for confirmation`,
      };
    },
  },
  {
    name: 'propose_event',
    description: 'Draft a Calendar event for user confirmation.',
    requiredScope: 'planner',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        description: { type: 'string' },
        startAt: { type: 'string', description: 'ISO-8601 timestamp with timezone offset' },
        endAt: { type: 'string', description: 'ISO-8601 timestamp with timezone offset' },
        allDay: { type: 'boolean' },
        location: { type: 'string' },
      },
      required: ['title', 'startAt', 'endAt'],
    },
    execute: async (rawArgs, ctx) => {
      const parsed = proposeEventPayloadSchema.parse(rawArgs);
      const proposal = await createAiProposal({
        userId: ctx.userId,
        conversationId: ctx.conversationId,
        toolName: 'propose_event',
        payload: parsed,
        preview: { title: parsed.title, startAt: parsed.startAt, endAt: parsed.endAt },
      });
      ctx.createdProposals.push(proposal);

      return {
        result: {
          proposalId: proposal.id,
          status: 'pending_confirmation',
          note: 'NOT SAVED YET. Ask the user to review and confirm the event card.',
        },
        summary: `Drafted calendar event "${parsed.title}"`,
      };
    },
  },
  {
    name: 'propose_note',
    description: 'Draft a new Vault Markdown note for user confirmation.',
    requiredScope: 'notes',
    parameters: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        contentMd: { type: 'string' },
        folderName: { type: 'string' },
        tags: { type: 'array', items: { type: 'string' } },
        sourceDocumentId: { type: 'string' },
      },
      required: ['title', 'contentMd'],
    },
    execute: async (rawArgs, ctx) => {
      const parsed = proposeNotePayloadSchema.parse(rawArgs);
      let folderId = parsed.folderId ?? null;
      let folderName = parsed.folderName ?? null;
      if (!folderId && parsed.folderName) {
        const folders = await listNoteFolders();
        const match = folders.find(
          (f) => f.name.toLowerCase() === parsed.folderName!.toLowerCase(),
        );
        if (match) {
          folderId = match.id;
          folderName = match.name;
        }
      }
      const payload = { ...parsed, folderId, folderName };
      const proposal = await createAiProposal({
        userId: ctx.userId,
        conversationId: ctx.conversationId,
        toolName: 'propose_note',
        payload,
        preview: { title: parsed.title, length: parsed.contentMd.length },
      });
      ctx.createdProposals.push(proposal);

      return {
        result: {
          proposalId: proposal.id,
          status: 'pending_confirmation',
          note: 'NOT SAVED YET. Ask the user to review and confirm the note card.',
        },
        summary: `Drafted Vault note "${parsed.title}"`,
      };
    },
  },
  {
    name: 'propose_budget_adjustment',
    description: 'Propose updated category limits for an existing Finance budget (shows old -> new diff card).',
    requiredScope: 'finance',
    parameters: {
      type: 'object',
      properties: {
        budgetId: { type: 'string' },
        lines: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              categoryName: { type: 'string' },
              newLimit: { type: 'string' },
            },
            required: ['categoryName', 'newLimit'],
          },
        },
      },
      required: ['budgetId', 'lines'],
    },
    execute: async (rawArgs, ctx) => {
      const raw = z
        .object({
          budgetId: z.string().uuid(),
          lines: z
            .array(z.object({ categoryName: z.string().min(1), newLimit: z.string().min(1) }))
            .min(1)
            .max(20),
        })
        .parse(rawArgs);

      const [budgets, categories] = await Promise.all([
        listBudgetsWithStatus(),
        listCategories(false),
      ]);
      const budget = budgets.find((b) => b.id === raw.budgetId);
      if (!budget) {
        return { result: { error: 'Budget not found.' }, summary: 'Budget not found' };
      }

      const resolvedLines = [];
      for (const l of raw.lines) {
        const cat = categories.find(
          (c) => c.kind === 'expense' && c.name.toLowerCase() === l.categoryName.toLowerCase(),
        );
        if (!cat) continue;
        const existing = budget.lines.find((bl) => bl.categoryId === cat.id);
        resolvedLines.push({
          categoryId: cat.id,
          categoryName: cat.name,
          oldLimit: existing?.limitAmount ?? null,
          newLimit: l.newLimit,
        });
      }

      const parsed = proposeBudgetAdjustmentPayloadSchema.parse({
        budgetId: budget.id,
        budgetName: budget.name,
        currency: budget.currency,
        lines: resolvedLines,
      });

      const proposal = await createAiProposal({
        userId: ctx.userId,
        conversationId: ctx.conversationId,
        toolName: 'propose_budget_adjustment',
        payload: parsed,
        preview: { budgetName: budget.name, currency: budget.currency, lines: parsed.lines },
      });
      ctx.createdProposals.push(proposal);

      return {
        result: {
          proposalId: proposal.id,
          status: 'pending_confirmation',
          note: 'NOT SAVED YET. Ask the user to confirm the budget adjustment table.',
        },
        summary: `Drafted ${parsed.lines.length} budget adjustments for "${budget.name}"`,
      };
    },
  },
  {
    name: 'propose_habit_log',
    description: 'Draft a habit completion or intentional skip log for user confirmation.',
    requiredScope: 'growth',
    parameters: {
      type: 'object',
      properties: {
        habitName: { type: 'string' },
        logDate: { type: 'string', description: 'YYYY-MM-DD' },
        status: { type: 'string', enum: ['done', 'skipped'] },
        note: { type: 'string' },
      },
      required: ['habitName', 'logDate'],
    },
    execute: async (rawArgs, ctx) => {
      const raw = z
        .object({
          habitName: z.string().min(1).max(100),
          logDate: ymd,
          status: z.enum(['done', 'skipped']).default('done'),
          note: z.string().max(500).optional().default(''),
        })
        .parse(rawArgs);

      const supabase = await createSupabaseServerClient();
      const { data: habits } = await supabase
        .from('habits')
        .select('id, name')
        .is('archived_at', null);

      const match = (habits ?? []).find(
        (h) => h.name.toLowerCase() === raw.habitName.toLowerCase() ||
          h.name.toLowerCase().includes(raw.habitName.toLowerCase()),
      );

      if (!match) {
        return {
          result: { error: `No active habit matched "${raw.habitName}".` },
          summary: `Habit "${raw.habitName}" not found`,
        };
      }

      const parsed = proposeHabitLogPayloadSchema.parse({
        habitId: match.id,
        habitName: match.name,
        logDate: raw.logDate,
        status: raw.status,
        note: raw.note,
      });

      const proposal = await createAiProposal({
        userId: ctx.userId,
        conversationId: ctx.conversationId,
        toolName: 'propose_habit_log',
        payload: parsed,
        preview: parsed,
      });
      ctx.createdProposals.push(proposal);

      return {
        result: {
          proposalId: proposal.id,
          status: 'pending_confirmation',
          note: 'NOT SAVED YET. Ask the user to confirm the habit log card.',
        },
        summary: `Drafted habit log (${match.name} — ${parsed.status})`,
      };
    },
  },
];

export function toProviderToolDefs(tools: readonly RegisteredAiTool[]): AiToolSchemaDef[] {
  return tools.map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));
}
