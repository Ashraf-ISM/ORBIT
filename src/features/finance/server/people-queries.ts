import 'server-only';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { toDecimalString } from '@/features/finance/domain/calculations';
import type { MonthlyTxInput } from '@/features/finance/domain/monthly-report';
import type { PeopleMoneyEntryInput } from '@/features/finance/domain/people';
import type {
  PaymentMethod,
  PeopleMoneyKind,
  PeopleMoneyPurpose,
  PersonRelationship,
} from '@/types/database';

export interface PersonItem {
  id: string;
  name: string;
  relationship: PersonRelationship;
  relationLabel: string;
  notes: string;
  isArchived: boolean;
  createdAt: string;
}

export interface PeopleMoneyEntryItem extends PeopleMoneyEntryInput {
  personName: string;
  description: string;
  paymentMethod: PaymentMethod | null;
  dueDate: string | null;
  accountId: string | null;
  accountName: string | null;
  transactionId: string | null;
  createdAt: string;
}

/** Lists all people for the signed-in user (RLS enforced). */
export async function listPeople(includeArchived = true): Promise<PersonItem[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('finance_people')
    .select('*')
    .order('is_archived', { ascending: true })
    .order('name', { ascending: true });
  if (!includeArchived) query = query.eq('is_archived', false);

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    relationship: p.relationship,
    relationLabel: p.relation_label,
    notes: p.notes,
    isArchived: p.is_archived,
    createdAt: p.created_at,
  }));
}

/**
 * Lists people-money entries (newest first). Bounded to 5,000 rows for lifetime balances —
 * far above realistic personal volume; the UI surfaces a notice if the cap is reached.
 */
export async function listPeopleMoneyEntries(filters: {
  personId?: string;
  from?: string;
  to?: string;
  limit?: number;
} = {}): Promise<{ items: PeopleMoneyEntryItem[]; truncated: boolean }> {
  const supabase = await createSupabaseServerClient();
  const limit = Math.min(Math.max(filters.limit ?? 5000, 1), 5000);

  let query = supabase
    .from('people_money_entries')
    .select('*')
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit + 1);

  if (filters.personId) query = query.eq('person_id', filters.personId);
  if (filters.from) query = query.gte('entry_date', filters.from);
  if (filters.to) query = query.lte('entry_date', filters.to);

  const [entriesRes, peopleRes, accountsRes] = await Promise.all([
    query,
    supabase.from('finance_people').select('id, name'),
    supabase.from('finance_accounts').select('id, name'),
  ]);
  if (entriesRes.error) throw entriesRes.error;

  const personMap = new Map((peopleRes.data ?? []).map((p) => [p.id, p.name]));
  const accountMap = new Map((accountsRes.data ?? []).map((a) => [a.id, a.name]));
  const raw = entriesRes.data ?? [];
  const truncated = raw.length > limit;

  const items = raw.slice(0, limit).map((e) => ({
    id: e.id,
    personId: e.person_id,
    personName: personMap.get(e.person_id) ?? 'Person',
    kind: e.kind as PeopleMoneyKind,
    amount: toDecimalString(e.amount),
    currency: e.currency.trim(),
    entryDate: e.entry_date,
    purpose: e.purpose as PeopleMoneyPurpose,
    description: e.description,
    paymentMethod: e.payment_method,
    dueDate: e.due_date,
    accountId: e.account_id,
    accountName: e.account_id ? (accountMap.get(e.account_id) ?? null) : null,
    transactionId: e.transaction_id,
    createdAt: e.created_at,
  }));

  return { items, truncated };
}

/**
 * Fetches every transaction within a date window (inclusive) with account & category names,
 * for the Monthly Expense Report. Capped at 5,000 rows per month.
 */
export async function listTransactionsForRange(
  from: string,
  to: string,
): Promise<{ items: MonthlyTxInput[]; truncated: boolean }> {
  const supabase = await createSupabaseServerClient();
  const cap = 5000;

  const [txRes, accRes, catRes] = await Promise.all([
    supabase
      .from('transactions')
      .select('id, type, amount, currency, transaction_date, category_id, account_id, payment_method, description')
      .gte('transaction_date', from)
      .lte('transaction_date', to)
      .order('transaction_date', { ascending: true })
      .limit(cap + 1),
    supabase.from('finance_accounts').select('id, name'),
    supabase.from('finance_categories').select('id, name'),
  ]);
  if (txRes.error) throw txRes.error;

  const accMap = new Map((accRes.data ?? []).map((a) => [a.id, a.name]));
  const catMap = new Map((catRes.data ?? []).map((c) => [c.id, c.name]));
  const raw = txRes.data ?? [];

  return {
    truncated: raw.length > cap,
    items: raw.slice(0, cap).map((t) => ({
      id: t.id,
      type: t.type,
      amount: toDecimalString(t.amount),
      currency: t.currency.trim(),
      transactionDate: t.transaction_date,
      categoryName: t.category_id ? (catMap.get(t.category_id) ?? 'Uncategorized') : 'Uncategorized',
      paymentMethod: t.payment_method,
      description: t.description,
      accountName: accMap.get(t.account_id) ?? 'Account',
    })),
  };
}
