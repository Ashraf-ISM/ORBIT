import 'server-only';
import { revalidatePath } from 'next/cache';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { mapDatabaseError, OrbitError } from '@/lib/errors';
import {
  proposeBudgetAdjustmentPayloadSchema,
  proposeEventPayloadSchema,
  proposeHabitLogPayloadSchema,
  proposeNotePayloadSchema,
  proposeTasksPayloadSchema,
  proposeTransactionPayloadSchema,
} from '@/features/ai/schemas';
import type { AiProposalToolName, Database, Json } from '@/types/database';

export type AiProposalRow = Database['public']['Tables']['ai_action_proposals']['Row'];

export interface ConfirmProposalResult {
  proposalId: string;
  toolName: AiProposalToolName;
  resultTable: string;
  resultId: string | null;
  href: string;
  summary: string;
  idempotentReplay: boolean;
}

/**
 * Persists a validated pending AI write proposal (15-minute TTL) under the user's RLS client.
 * Never mutates target domain tables until the user explicitly confirms.
 */
export async function createAiProposal(params: {
  userId: string;
  conversationId?: string | null;
  toolName: AiProposalToolName;
  payload: Record<string, unknown>;
  preview: Record<string, unknown>;
}): Promise<AiProposalRow> {
  const supabase = await createSupabaseServerClient();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const { data, error } = await supabase
    .from('ai_action_proposals')
    .insert({
      user_id: params.userId,
      conversation_id: params.conversationId ?? null,
      tool_name: params.toolName,
      payload: params.payload as Json,
      preview: params.preview as Json,
      status: 'pending',
      expires_at: expiresAt,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw error ? mapDatabaseError(error) : new OrbitError('INTERNAL', 'Could not save AI proposal.');
  }
  return data;
}

function defaultHrefForResult(toolName: AiProposalToolName, resultId: string | null): string {
  switch (toolName) {
    case 'propose_transaction':
      return resultId ? `/finance/transactions/${resultId}` : '/finance/transactions';
    case 'propose_tasks':
      return '/planner/tasks';
    case 'propose_event':
      return '/planner/calendar';
    case 'propose_note':
      return resultId ? `/vault/notes/${resultId}` : '/vault/notes';
    case 'propose_budget_adjustment':
      return resultId ? `/finance/budgets/${resultId}` : '/finance/budgets';
    case 'propose_habit_log':
      return '/growth/habits';
  }
}

/**
 * Atomically claims, validates (merging any user edits), executes through normal
 * RLS-scoped business logic, and finalizes an AI proposal (ADR-10 BLK-08).
 */
export async function confirmAiProposalService(params: {
  userId: string;
  timezone: string;
  proposalId: string;
  overrides?: Record<string, unknown>;
}): Promise<ConfirmProposalResult> {
  const supabase = await createSupabaseServerClient();

  const { data: claimRows, error: claimErr } = await supabase.rpc('claim_ai_proposal', {
    p_proposal_id: params.proposalId,
  });
  if (claimErr) throw mapDatabaseError(claimErr);

  const claim = Array.isArray(claimRows) ? claimRows[0] : null;
  if (!claim || claim.claim_state === 'not_found') {
    throw new OrbitError('NOT_FOUND', 'Action proposal not found.');
  }

  const toolName = claim.tool_name as AiProposalToolName;

  if (claim.claim_state === 'already_confirmed') {
    return {
      proposalId: params.proposalId,
      toolName,
      resultTable: claim.result_table ?? 'ai_action_proposals',
      resultId: claim.result_id,
      href: defaultHrefForResult(toolName, claim.result_id),
      summary: 'Already confirmed and saved.',
      idempotentReplay: true,
    };
  }

  if (claim.claim_state === 'already_executing') {
    throw new OrbitError('CONFLICT', 'This proposal is already being confirmed. Please wait a moment.');
  }

  if (claim.claim_state === 'expired') {
    throw new OrbitError(
      'CONFLICT',
      'This action proposal expired after 15 minutes. Ask ORBIT AI to draft a fresh one.',
    );
  }

  if (claim.claim_state !== 'claimed') {
    throw new OrbitError('CONFLICT', `Proposal cannot be confirmed because its status is ${claim.claim_state}.`);
  }

  const basePayload =
    claim.payload && typeof claim.payload === 'object' && !Array.isArray(claim.payload)
      ? (claim.payload as Record<string, unknown>)
      : {};
  const merged = { ...basePayload, ...(params.overrides ?? {}) };

  try {
    let resultTable = '';
    let resultId: string | null = null;
    let summary = 'Confirmed and saved.';

    switch (toolName) {
      case 'propose_transaction': {
        const parsed = proposeTransactionPayloadSchema.safeParse(merged);
        if (!parsed.success) {
          throw new OrbitError('VALIDATION', parsed.error.issues[0]?.message ?? 'Invalid transaction details.');
        }
        const tx = parsed.data;
        if (!tx.accountId) {
          throw new OrbitError('VALIDATION', 'Please select a Finance account before confirming.');
        }

        const { data: acct, error: acctErr } = await supabase
          .from('finance_accounts')
          .select('id, currency, is_active')
          .eq('id', tx.accountId)
          .maybeSingle();
        if (acctErr) throw mapDatabaseError(acctErr);
        if (!acct) throw new OrbitError('NOT_FOUND', 'Selected finance account not found.');

        // Idempotent insert via client_id = proposalId (ADR-10 BLK-08)
        const { data: existingByClient } = await supabase
          .from('transactions')
          .select('id')
          .eq('client_id', params.proposalId)
          .maybeSingle();

        if (existingByClient) {
          resultId = existingByClient.id;
        } else {
          const { data: inserted, error: insErr } = await supabase
            .from('transactions')
            .insert({
              user_id: params.userId,
              account_id: acct.id,
              category_id: tx.categoryId ?? null,
              type: tx.type,
              amount: tx.amount,
              currency: acct.currency,
              transaction_date: tx.date,
              payment_method: tx.paymentMethod ?? null,
              description: tx.description,
              notes: tx.notes,
              tags: [],
              source: 'ai',
              client_id: params.proposalId,
            })
            .select('id')
            .single();
          if (insErr || !inserted) {
            throw insErr ? mapDatabaseError(insErr) : new OrbitError('INTERNAL', 'Could not save transaction.');
          }
          resultId = inserted.id;
        }

        resultTable = 'transactions';
        summary = `${tx.type === 'income' ? 'Income' : 'Expense'} saved (${acct.currency} ${Number(tx.amount).toFixed(2)} — ${tx.description}).`;
        revalidatePath('/finance');
        revalidatePath('/finance/transactions');
        revalidatePath('/finance/accounts');
        revalidatePath('/finance/budgets');
        revalidatePath('/dashboard');
        revalidatePath('/analytics');
        break;
      }

      case 'propose_tasks': {
        const parsed = proposeTasksPayloadSchema.safeParse(merged);
        if (!parsed.success) {
          throw new OrbitError('VALIDATION', parsed.error.issues[0]?.message ?? 'Invalid task list.');
        }
        const selectedTasks = parsed.data.tasks.filter((t) => t.selected !== false);
        if (selectedTasks.length === 0) {
          throw new OrbitError('VALIDATION', 'Select at least one task to create.');
        }

        const nowMs = Date.now();
        const rows = selectedTasks.map((t, idx) => ({
          user_id: params.userId,
          title: t.title,
          description: t.description,
          due_date: t.dueDate ?? null,
          scheduled_date: t.scheduledDate ?? null,
          priority: t.priority,
          status: 'todo' as const,
          tags: t.tags,
          sort_key: `ai-${nowMs}-${String(idx).padStart(3, '0')}`,
        }));

        const { data: inserted, error: insErr } = await supabase
          .from('tasks')
          .insert(rows)
          .select('id');
        if (insErr || !inserted) {
          throw insErr ? mapDatabaseError(insErr) : new OrbitError('INTERNAL', 'Could not create tasks.');
        }

        resultTable = 'tasks';
        resultId = inserted[0]?.id ?? null;
        summary = `Created ${inserted.length} ${inserted.length === 1 ? 'task' : 'tasks'} in Planner.`;
        revalidatePath('/planner');
        revalidatePath('/planner/tasks');
        revalidatePath('/planner/upcoming');
        revalidatePath('/planner/board');
        revalidatePath('/dashboard');
        break;
      }

      case 'propose_event': {
        const parsed = proposeEventPayloadSchema.safeParse(merged);
        if (!parsed.success) {
          throw new OrbitError('VALIDATION', parsed.error.issues[0]?.message ?? 'Invalid event details.');
        }
        const ev = parsed.data;
        if (new Date(ev.endAt).getTime() <= new Date(ev.startAt).getTime()) {
          throw new OrbitError('VALIDATION', 'Event end time must be after start time.');
        }

        const { data: inserted, error: insErr } = await supabase
          .from('calendar_events')
          .insert({
            user_id: params.userId,
            title: ev.title,
            description: ev.description,
            start_at: ev.allDay ? null : ev.startAt,
            end_at: ev.allDay ? null : ev.endAt,
            start_date: ev.allDay ? ev.startAt.slice(0, 10) : null,
            end_date: ev.allDay ? ev.endAt.slice(0, 10) : null,
            all_day: ev.allDay,
            timezone: params.timezone || 'Asia/Kolkata',
            location: ev.location ?? '',
          })
          .select('id')
          .single();
        if (insErr || !inserted) {
          throw insErr ? mapDatabaseError(insErr) : new OrbitError('INTERNAL', 'Could not create event.');
        }

        resultTable = 'calendar_events';
        resultId = inserted.id;
        summary = `Calendar event "${ev.title}" created.`;
        revalidatePath('/planner');
        revalidatePath('/planner/calendar');
        revalidatePath('/dashboard');
        break;
      }

      case 'propose_note': {
        const parsed = proposeNotePayloadSchema.safeParse(merged);
        if (!parsed.success) {
          throw new OrbitError('VALIDATION', parsed.error.issues[0]?.message ?? 'Invalid note details.');
        }
        const note = parsed.data;
        const { data: inserted, error: insErr } = await supabase
          .from('notes')
          .insert({
            user_id: params.userId,
            title: note.title,
            content_md: note.contentMd,
            folder_id: note.folderId ?? null,
            tags: note.tags,
            source_document_id: note.sourceDocumentId ?? null,
          })
          .select('id')
          .single();
        if (insErr || !inserted) {
          throw insErr ? mapDatabaseError(insErr) : new OrbitError('INTERNAL', 'Could not create note.');
        }

        resultTable = 'notes';
        resultId = inserted.id;
        summary = `Vault note "${note.title}" created.`;
        revalidatePath('/vault/notes');
        revalidatePath('/dashboard');
        break;
      }

      case 'propose_budget_adjustment': {
        const parsed = proposeBudgetAdjustmentPayloadSchema.safeParse(merged);
        if (!parsed.success) {
          throw new OrbitError('VALIDATION', parsed.error.issues[0]?.message ?? 'Invalid budget adjustment.');
        }
        const adj = parsed.data;
        for (const line of adj.lines) {
          const { error: upErr } = await supabase.from('budget_lines').upsert(
            {
              user_id: params.userId,
              budget_id: adj.budgetId,
              category_id: line.categoryId,
              limit_amount: line.newLimit,
            },
            { onConflict: 'budget_id,category_id' },
          );
          if (upErr) throw mapDatabaseError(upErr);
        }

        resultTable = 'budgets';
        resultId = adj.budgetId;
        summary = `Updated ${adj.lines.length} budget ${adj.lines.length === 1 ? 'limit' : 'limits'}.`;
        revalidatePath('/finance/budgets');
        revalidatePath(`/finance/budgets/${adj.budgetId}`);
        revalidatePath('/finance');
        break;
      }

      case 'propose_habit_log': {
        const parsed = proposeHabitLogPayloadSchema.safeParse(merged);
        if (!parsed.success) {
          throw new OrbitError('VALIDATION', parsed.error.issues[0]?.message ?? 'Invalid habit log.');
        }
        const hl = parsed.data;
        const { data: upserted, error: upErr } = await supabase
          .from('habit_logs')
          .upsert(
            {
              user_id: params.userId,
              habit_id: hl.habitId,
              log_date: hl.logDate,
              status: hl.status,
              count: hl.status === 'skipped' ? 0 : 1,
              note: hl.note,
            },
            { onConflict: 'habit_id,log_date' },
          )
          .select('id')
          .single();
        if (upErr || !upserted) {
          throw upErr ? mapDatabaseError(upErr) : new OrbitError('INTERNAL', 'Could not save habit log.');
        }

        resultTable = 'habit_logs';
        resultId = upserted.id;
        summary = `Logged "${hl.habitName}" as ${hl.status} for ${hl.logDate}.`;
        revalidatePath('/growth/habits');
        revalidatePath('/dashboard');
        break;
      }
    }

    await supabase.rpc('finalize_ai_proposal', {
      p_proposal_id: params.proposalId,
      p_status: 'confirmed',
      p_result_table: resultTable,
      p_result_id: resultId,
      p_error_code: null,
    });

    revalidatePath('/ai');
    return {
      proposalId: params.proposalId,
      toolName,
      resultTable,
      resultId,
      href: defaultHrefForResult(toolName, resultId),
      summary,
      idempotentReplay: false,
    };
  } catch (err) {
    const mapped = mapDatabaseError(err);
    await supabase.rpc('finalize_ai_proposal', {
      p_proposal_id: params.proposalId,
      p_status: 'failed',
      p_result_table: null,
      p_result_id: null,
      p_error_code: mapped.code,
    });
    revalidatePath('/ai');
    throw mapped;
  }
}

export async function rejectAiProposalService(proposalId: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('reject_ai_proposal', {
    p_proposal_id: proposalId,
  });
  if (error) throw mapDatabaseError(error);
  revalidatePath('/ai');
  return Boolean(data);
}
