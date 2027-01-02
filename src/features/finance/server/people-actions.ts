'use server';

import { defineAction } from '@/lib/actions/define-action';
import { OrbitError } from '@/lib/errors';
import {
  createPeopleMoneyEntrySchema,
  createPersonSchema,
  deletePeopleMoneyEntrySchema,
  deletePersonSchema,
  updatePersonSchema,
} from '@/features/finance/schemas';

const PEOPLE_PATHS = [
  '/finance',
  '/finance/people',
  '/finance/monthly',
  '/finance/transactions',
  '/finance/accounts',
  '/finance/analytics',
  '/dashboard',
];

// ===========================================================================
// PEOPLE (0015)
// ===========================================================================
export const createPersonAction = defineAction({
  name: 'finance.people.create',
  schema: createPersonSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: PEOPLE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('finance_people')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        relationship: input.relationship,
        relation_label: input.relationLabel,
        notes: input.notes,
      })
      .select('id, name')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new OrbitError('CONFLICT', `"${input.name}" already exists in your people list.`, {
          name: ['A person with this name already exists.'],
        });
      }
      throw error;
    }
    return data;
  },
});

export const updatePersonAction = defineAction({
  name: 'finance.people.update',
  schema: updatePersonSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: PEOPLE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('finance_people')
      .update({
        name: input.name,
        relationship: input.relationship,
        relation_label: input.relationLabel,
        notes: input.notes,
        is_archived: input.isArchived,
      })
      .eq('id', input.id)
      .select('id, name')
      .maybeSingle();

    if (error) {
      if (error.code === '23505') {
        throw new OrbitError('CONFLICT', 'Another person already uses this name.', {
          name: ['A person with this name already exists.'],
        });
      }
      throw error;
    }
    if (!data) throw new OrbitError('NOT_FOUND', 'Person not found.');
    return data;
  },
});

export const deletePersonAction = defineAction({
  name: 'finance.people.delete',
  schema: deletePersonSchema,
  rateLimit: { bucket: 'finance.write', max: 30, windowSec: 60 },
  revalidatePaths: PEOPLE_PATHS,
  handler: async ({ input, ctx }) => {
    // Entries cascade; any expense/income already posted to account ledgers is intentionally kept
    // so historical account balances remain correct.
    const { data, error } = await ctx.supabase
      .from('finance_people')
      .delete()
      .eq('id', input.id)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new OrbitError('NOT_FOUND', 'Person not found.');
    return { id: data.id };
  },
});

// ===========================================================================
// PEOPLE MONEY ENTRIES (0015)
// ===========================================================================
export const createPeopleMoneyEntryAction = defineAction({
  name: 'finance.people.createEntry',
  schema: createPeopleMoneyEntrySchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: PEOPLE_PATHS,
  handler: async ({ input, ctx }) => {
    // Resolve the account's currency server-side so the ledger row always matches (D-007).
    let currency = input.currency;
    if (input.accountId) {
      const { data: acc, error: accErr } = await ctx.supabase
        .from('finance_accounts')
        .select('currency, is_active')
        .eq('id', input.accountId)
        .maybeSingle();
      if (accErr) throw accErr;
      if (!acc) {
        throw new OrbitError('NOT_FOUND', 'Selected account was not found.', {
          accountId: ['Account not found.'],
        });
      }
      if (!acc.is_active) {
        throw new OrbitError('VALIDATION', 'Archived accounts cannot receive new entries.', {
          accountId: ['This account is archived.'],
        });
      }
      currency = acc.currency.trim();
    }

    const { data, error } = await ctx.supabase.rpc('create_people_money_entry', {
      p_person_id: input.personId,
      p_kind: input.kind,
      p_amount: input.amount,
      p_currency: currency,
      p_entry_date: input.entryDate,
      p_purpose: input.purpose,
      p_description: input.description,
      p_payment_method: input.paymentMethod ?? null,
      p_due_date: input.dueDate ?? null,
      p_account_id: input.accountId ?? null,
      p_category_id: input.recordInLedger ? (input.categoryId ?? null) : null,
      p_record_in_ledger: input.recordInLedger,
    });

    if (error) throw error;
    return { id: data as string, postedToLedger: input.recordInLedger };
  },
});

export const deletePeopleMoneyEntryAction = defineAction({
  name: 'finance.people.deleteEntry',
  schema: deletePeopleMoneyEntrySchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: PEOPLE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: entry, error: readErr } = await ctx.supabase
      .from('people_money_entries')
      .select('id, transaction_id')
      .eq('id', input.id)
      .maybeSingle();
    if (readErr) throw readErr;
    if (!entry) throw new OrbitError('NOT_FOUND', 'Entry not found.');

    const { error: delErr } = await ctx.supabase
      .from('people_money_entries')
      .delete()
      .eq('id', entry.id);
    if (delErr) throw delErr;

    let ledgerDeleted = false;
    if (input.alsoDeleteLedgerTransaction && entry.transaction_id) {
      const { error: txErr } = await ctx.supabase
        .from('transactions')
        .delete()
        .eq('id', entry.transaction_id);
      if (txErr) throw txErr;
      ledgerDeleted = true;
    }

    return { id: entry.id, ledgerDeleted };
  },
});
