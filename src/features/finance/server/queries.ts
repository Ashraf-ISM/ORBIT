import 'server-only';
import Decimal from 'decimal.js';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import type { DecimalString } from '@/lib/money';
import type {
  AccountType,
  CashflowKind,
  Database,
  PaymentMethod,
  RecurrenceFreq,
  TransactionSource,
} from '@/types/database';
import {
  addDaysLocal,
  computeLiquidPositionByCurrency,
  computeNetWorthByCurrency,
  toDecimalString,
  type PeriodSummaryRow,
} from '@/features/finance/domain/calculations';

export type AccountRow = Database['public']['Views']['account_balances']['Row'];
export type CategoryRow = Database['public']['Tables']['finance_categories']['Row'];
export type RecurringRuleRow = Database['public']['Tables']['recurring_transaction_rules']['Row'];
export type ImportBatchRow = Database['public']['Tables']['import_batches']['Row'];

export interface AccountWithBalance {
  id: string;
  name: string;
  type: AccountType;
  currency: string;
  openingBalance: DecimalString;
  openingBalanceDate: string;
  institution: string | null;
  creditLimit: DecimalString | null;
  isActive: boolean;
  sortKey: string;
  currentBalance: DecimalString;
}

export interface TransactionItem {
  id: string;
  accountId: string;
  accountName: string;
  categoryId: string | null;
  categoryName: string;
  categoryColor: string;
  type: CashflowKind;
  amount: DecimalString;
  currency: string;
  transactionDate: string;
  paymentMethod: PaymentMethod | null;
  description: string;
  notes: string;
  tags: string[];
  source: TransactionSource;
  recurringRuleId: string | null;
  importBatchId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TransferItem {
  id: string;
  fromAccountId: string;
  fromAccountName: string;
  fromCurrency: string;
  fromAmount: DecimalString;
  toAccountId: string;
  toAccountName: string;
  toCurrency: string;
  toAmount: DecimalString;
  transferDate: string;
  description: string;
  notes: string;
  createdAt: string;
}

export interface AccountLedgerEntry {
  kind: 'transaction' | 'transfer_in' | 'transfer_out';
  id: string;
  date: string;
  createdAt: string;
  description: string;
  subtitle: string;
  amount: DecimalString;
  currency: string;
  signedDirection: 'in' | 'out';
  categoryName?: string;
  href?: string;
}

export interface BudgetLineStatusItem {
  lineId: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  limitAmount: DecimalString;
  spentAmount: DecimalString;
  remainingAmount: DecimalString;
  utilizationPct: number;
  state: 'ok' | 'warning' | 'over';
  excludedOtherCurrencyCount: number;
}

export interface BudgetWithStatus {
  id: string;
  name: string;
  periodType: 'monthly' | 'custom';
  startDate: string;
  endDate: string;
  currency: string;
  warningThresholdPct: number;
  notes: string;
  lines: BudgetLineStatusItem[];
  totalLimit: DecimalString;
  totalSpent: DecimalString;
  totalRemaining: DecimalString;
  overallUtilizationPct: number;
  excludedOtherCurrencyCount: number;
}

export interface SavingsGoalStatusItem {
  id: string;
  name: string;
  currency: string;
  targetAmount: DecimalString;
  currentAmount: DecimalString;
  progressPct: number;
  targetDate: string | null;
  linkedAccountId: string | null;
  linkedAccountName: string | null;
  status: 'active' | 'completed' | 'archived';
  completedAt: string | null;
  notes: string;
  contributionCount: number;
}

export interface LoanStatusItem {
  id: string;
  name: string;
  lender: string;
  currency: string;
  principalAmount: DecimalString;
  openingOutstanding: DecimalString;
  outstandingAmount: DecimalString;
  principalRepaid: DecimalString;
  interestPaid: DecimalString;
  progressPct: number;
  interestRateAnnualPct: DecimalString;
  emiAmount: DecimalString | null;
  startDate: string;
  trackingStartDate: string;
  tenureMonths: number;
  nextDueDate: string | null;
  status: 'active' | 'closed';
  notes: string;
  paymentCount: number;
}

export interface UpcomingPaymentItem {
  kind: 'recurring' | 'loan';
  id: string;
  title: string;
  subtitle: string;
  dueDate: string;
  isOverdue: boolean;
  amount: DecimalString | null;
  currency: string;
  href: string;
}

export interface TransactionFilters {
  from?: string;
  to?: string;
  accountId?: string;
  categoryId?: string;
  type?: CashflowKind;
  q?: string;
  tag?: string;
  cursor?: string;
  limit?: number;
}

function mapAccount(row: AccountRow): AccountWithBalance {
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency.trim(),
    openingBalance: toDecimalString(row.opening_balance),
    openingBalanceDate: row.opening_balance_date,
    institution: row.institution,
    creditLimit: row.credit_limit ? toDecimalString(row.credit_limit) : null,
    isActive: row.is_active,
    sortKey: row.sort_key,
    currentBalance: toDecimalString(row.current_balance),
  };
}

export async function listAccountsWithBalances(
  includeArchived = true,
): Promise<AccountWithBalance[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('account_balances')
    .select('*')
    .order('is_active', { ascending: false })
    .order('sort_key', { ascending: true })
    .order('name', { ascending: true });

  if (!includeArchived) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map(mapAccount);
}

export async function listCategories(includeArchived = true): Promise<CategoryRow[]> {
  const supabase = await createSupabaseServerClient();
  let query = supabase
    .from('finance_categories')
    .select('*')
    .order('kind', { ascending: true })
    .order('is_default', { ascending: false })
    .order('name', { ascending: true });

  if (!includeArchived) {
    query = query.is('archived_at', null);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function getAccountDetailWithLedger(accountId: string): Promise<{
  account: AccountWithBalance;
  ledger: AccountLedgerEntry[];
  hasReferences: boolean;
} | null> {
  const supabase = await createSupabaseServerClient();
  const { data: accRow, error: accErr } = await supabase
    .from('account_balances')
    .select('*')
    .eq('id', accountId)
    .maybeSingle();

  if (accErr) throw accErr;
  if (!accRow) return null;

  const [txRes, trRes, accountsRes, categoriesRes] = await Promise.all([
    supabase
      .from('transactions')
      .select('id, type, amount, currency, transaction_date, description, category_id, created_at')
      .eq('account_id', accountId)
      .order('transaction_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('account_transfers')
      .select('*')
      .or(`from_account_id.eq.${accountId},to_account_id.eq.${accountId}`)
      .order('transfer_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200),
    supabase.from('finance_accounts').select('id, name'),
    supabase.from('finance_categories').select('id, name'),
  ]);

  if (txRes.error) throw txRes.error;
  if (trRes.error) throw trRes.error;

  const accountMap = new Map((accountsRes.data ?? []).map((a) => [a.id, a.name]));
  const catMap = new Map((categoriesRes.data ?? []).map((c) => [c.id, c.name]));

  const entries: AccountLedgerEntry[] = [];

  for (const tx of txRes.data ?? []) {
    const catName = tx.category_id ? (catMap.get(tx.category_id) ?? 'Uncategorized') : 'Uncategorized';
    entries.push({
      kind: 'transaction',
      id: tx.id,
      date: tx.transaction_date,
      createdAt: tx.created_at,
      description: tx.description || catName,
      subtitle: `${tx.type === 'income' ? 'Income' : 'Expense'} · ${catName}`,
      amount: toDecimalString(tx.amount),
      currency: tx.currency.trim(),
      signedDirection: tx.type === 'income' ? 'in' : 'out',
      categoryName: catName,
      href: `/finance/transactions/${tx.id}`,
    });
  }

  for (const tr of trRes.data ?? []) {
    const isIncoming = tr.to_account_id === accountId;
    const otherId = isIncoming ? tr.from_account_id : tr.to_account_id;
    const otherName = accountMap.get(otherId) ?? 'Account';
    entries.push({
      kind: isIncoming ? 'transfer_in' : 'transfer_out',
      id: tr.id,
      date: tr.transfer_date,
      createdAt: tr.created_at,
      description: tr.description || (isIncoming ? `Transfer from ${otherName}` : `Transfer to ${otherName}`),
      subtitle: isIncoming ? `Transfer in from ${otherName}` : `Transfer out to ${otherName}`,
      amount: toDecimalString(isIncoming ? tr.to_amount : tr.from_amount),
      currency: (isIncoming ? tr.to_currency : tr.from_currency).trim(),
      signedDirection: isIncoming ? 'in' : 'out',
    });
  }

  entries.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.createdAt < b.createdAt ? 1 : -1;
  });

  return {
    account: mapAccount(accRow),
    ledger: entries,
    hasReferences: entries.length > 0,
  };
}

function encodeCursor(date: string, id: string): string {
  return Buffer.from(`${date}|${id}`, 'utf8').toString('base64url');
}

function decodeCursor(cursor: string | undefined): { date: string; id: string } | null {
  if (!cursor) return null;
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const [date, id] = raw.split('|');
    if (!date || !id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    return { date, id };
  } catch {
    return null;
  }
}

export async function listTransactions(filters: TransactionFilters = {}): Promise<{
  items: TransactionItem[];
  nextCursor: string | null;
  totalsByCurrency: Record<string, { income: DecimalString; expense: DecimalString; net: DecimalString; count: number }>;
}> {
  const supabase = await createSupabaseServerClient();
  const limit = Math.min(Math.max(filters.limit ?? 50, 1), 100);
  const parsedCursor = decodeCursor(filters.cursor);

  const buildFiltered = <T,>(q: T): T => q;
  void buildFiltered;

  // Main page query
  let query = supabase
    .from('transactions')
    .select('*')
    .order('transaction_date', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1);

  // Totals query (matching exact filter set, lightweight columns only)
  let totalsQuery = supabase
    .from('transactions')
    .select('currency, type, amount')
    .limit(5000);

  if (filters.from) {
    query = query.gte('transaction_date', filters.from);
    totalsQuery = totalsQuery.gte('transaction_date', filters.from);
  }
  if (filters.to) {
    query = query.lte('transaction_date', filters.to);
    totalsQuery = totalsQuery.lte('transaction_date', filters.to);
  }
  if (filters.accountId) {
    query = query.eq('account_id', filters.accountId);
    totalsQuery = totalsQuery.eq('account_id', filters.accountId);
  }
  if (filters.categoryId === 'uncategorized') {
    query = query.is('category_id', null);
    totalsQuery = totalsQuery.is('category_id', null);
  } else if (filters.categoryId) {
    query = query.eq('category_id', filters.categoryId);
    totalsQuery = totalsQuery.eq('category_id', filters.categoryId);
  }
  if (filters.type) {
    query = query.eq('type', filters.type);
    totalsQuery = totalsQuery.eq('type', filters.type);
  }
  if (filters.tag) {
    const cleanTag = filters.tag.trim().toLowerCase();
    query = query.contains('tags', [cleanTag]);
    totalsQuery = totalsQuery.contains('tags', [cleanTag]);
  }
  if (filters.q && filters.q.trim().length > 0) {
    const safeLike = `%${filters.q.trim().replace(/[%_\\]/g, '\\$&')}%`;
    query = query.or(`description.ilike.${safeLike},notes.ilike.${safeLike}`);
    totalsQuery = totalsQuery.or(`description.ilike.${safeLike},notes.ilike.${safeLike}`);
  }
  if (parsedCursor) {
    query = query.or(
      `transaction_date.lt.${parsedCursor.date},and(transaction_date.eq.${parsedCursor.date},id.lt.${parsedCursor.id})`,
    );
  }

  const [pageRes, totalsRes, accRes, catRes] = await Promise.all([
    query,
    totalsQuery,
    supabase.from('finance_accounts').select('id, name'),
    supabase.from('finance_categories').select('id, name, color'),
  ]);

  if (pageRes.error) throw pageRes.error;
  if (totalsRes.error) throw totalsRes.error;

  const accountMap = new Map((accRes.data ?? []).map((a) => [a.id, a.name]));
  const catMap = new Map(
    (catRes.data ?? []).map((c) => [c.id, { name: c.name, color: c.color }]),
  );

  const rawRows = pageRes.data ?? [];
  const hasMore = rawRows.length > limit;
  const sliced = hasMore ? rawRows.slice(0, limit) : rawRows;
  const lastRow = sliced[sliced.length - 1];
  const nextCursor = hasMore && lastRow ? encodeCursor(lastRow.transaction_date, lastRow.id) : null;

  const items: TransactionItem[] = sliced.map((r) => {
    const cat = r.category_id ? catMap.get(r.category_id) : undefined;
    return {
      id: r.id,
      accountId: r.account_id,
      accountName: accountMap.get(r.account_id) ?? 'Account',
      categoryId: r.category_id,
      categoryName: cat?.name ?? 'Uncategorized',
      categoryColor: cat?.color ?? 'chart-5',
      type: r.type,
      amount: toDecimalString(r.amount),
      currency: r.currency.trim(),
      transactionDate: r.transaction_date,
      paymentMethod: r.payment_method,
      description: r.description,
      notes: r.notes,
      tags: r.tags ?? [],
      source: r.source,
      recurringRuleId: r.recurring_rule_id,
      importBatchId: r.import_batch_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  });

  const accTotals = new Map<string, { income: Decimal; expense: Decimal; count: number }>();
  for (const row of totalsRes.data ?? []) {
    const curr = row.currency.trim();
    const bucket = accTotals.get(curr) ?? {
      income: new Decimal(0),
      expense: new Decimal(0),
      count: 0,
    };
    if (row.type === 'income') {
      bucket.income = bucket.income.plus(String(row.amount));
    } else {
      bucket.expense = bucket.expense.plus(String(row.amount));
    }
    bucket.count += 1;
    accTotals.set(curr, bucket);
  }

  const totalsByCurrency: Record<
    string,
    { income: DecimalString; expense: DecimalString; net: DecimalString; count: number }
  > = {};
  for (const curr of [...accTotals.keys()].sort()) {
    const b = accTotals.get(curr)!;
    totalsByCurrency[curr] = {
      income: b.income.toFixed(4),
      expense: b.expense.toFixed(4),
      net: b.income.minus(b.expense).toFixed(4),
      count: b.count,
    };
  }

  return { items, nextCursor, totalsByCurrency };
}

export async function getTransactionDetail(id: string): Promise<{
  transaction: TransactionItem;
  auditLogs: Database['public']['Tables']['audit_logs']['Row'][];
} | null> {
  const supabase = await createSupabaseServerClient();
  const [txRes, auditRes, accRes, catRes] = await Promise.all([
    supabase.from('transactions').select('*').eq('id', id).maybeSingle(),
    supabase
      .from('audit_logs')
      .select('*')
      .eq('entity_table', 'transactions')
      .eq('entity_id', id)
      .order('created_at', { ascending: false })
      .limit(25),
    supabase.from('finance_accounts').select('id, name'),
    supabase.from('finance_categories').select('id, name, color'),
  ]);

  if (txRes.error) throw txRes.error;
  if (!txRes.data) return null;

  const r = txRes.data;
  const accountMap = new Map((accRes.data ?? []).map((a) => [a.id, a.name]));
  const catMap = new Map((catRes.data ?? []).map((c) => [c.id, { name: c.name, color: c.color }]));
  const cat = r.category_id ? catMap.get(r.category_id) : undefined;

  return {
    transaction: {
      id: r.id,
      accountId: r.account_id,
      accountName: accountMap.get(r.account_id) ?? 'Account',
      categoryId: r.category_id,
      categoryName: cat?.name ?? 'Uncategorized',
      categoryColor: cat?.color ?? 'chart-5',
      type: r.type,
      amount: toDecimalString(r.amount),
      currency: r.currency.trim(),
      transactionDate: r.transaction_date,
      paymentMethod: r.payment_method,
      description: r.description,
      notes: r.notes,
      tags: r.tags ?? [],
      source: r.source,
      recurringRuleId: r.recurring_rule_id,
      importBatchId: r.import_batch_id,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    },
    auditLogs: auditRes.data ?? [],
  };
}

export async function listTransfers(limit = 50): Promise<TransferItem[]> {
  const supabase = await createSupabaseServerClient();
  const [trRes, accRes] = await Promise.all([
    supabase
      .from('account_transfers')
      .select('*')
      .order('transfer_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(limit),
    supabase.from('finance_accounts').select('id, name'),
  ]);

  if (trRes.error) throw trRes.error;
  const accMap = new Map((accRes.data ?? []).map((a) => [a.id, a.name]));

  return (trRes.data ?? []).map((r) => ({
    id: r.id,
    fromAccountId: r.from_account_id,
    fromAccountName: accMap.get(r.from_account_id) ?? 'Account',
    fromCurrency: r.from_currency.trim(),
    fromAmount: toDecimalString(r.from_amount),
    toAccountId: r.to_account_id,
    toAccountName: accMap.get(r.to_account_id) ?? 'Account',
    toCurrency: r.to_currency.trim(),
    toAmount: toDecimalString(r.to_amount),
    transferDate: r.transfer_date,
    description: r.description,
    notes: r.notes,
    createdAt: r.created_at,
  }));
}

export async function listRecurringRules(): Promise<
  Array<{
    id: string;
    accountId: string;
    accountName: string;
    currency: string;
    categoryId: string | null;
    categoryName: string;
    type: CashflowKind;
    amount: DecimalString;
    description: string;
    paymentMethod: PaymentMethod | null;
    freq: RecurrenceFreq;
    interval: number;
    byMonthDay: number | null;
    startDate: string;
    endDate: string | null;
    nextOccurrenceDate: string;
    autoPost: boolean;
    isActive: boolean;
  }>
> {
  const supabase = await createSupabaseServerClient();
  const [rulesRes, accRes, catRes] = await Promise.all([
    supabase
      .from('recurring_transaction_rules')
      .select('*')
      .order('is_active', { ascending: false })
      .order('next_occurrence_date', { ascending: true }),
    supabase.from('finance_accounts').select('id, name'),
    supabase.from('finance_categories').select('id, name'),
  ]);

  if (rulesRes.error) throw rulesRes.error;
  const accMap = new Map((accRes.data ?? []).map((a) => [a.id, a.name]));
  const catMap = new Map((catRes.data ?? []).map((c) => [c.id, c.name]));

  return (rulesRes.data ?? []).map((r) => ({
    id: r.id,
    accountId: r.account_id,
    accountName: accMap.get(r.account_id) ?? 'Account',
    currency: r.currency.trim(),
    categoryId: r.category_id,
    categoryName: r.category_id ? (catMap.get(r.category_id) ?? 'Uncategorized') : 'Uncategorized',
    type: r.type,
    amount: toDecimalString(r.amount),
    description: r.description,
    paymentMethod: r.payment_method,
    freq: r.freq,
    interval: r.interval,
    byMonthDay: r.by_month_day,
    startDate: r.start_date,
    endDate: r.end_date,
    nextOccurrenceDate: r.next_occurrence_date,
    autoPost: r.auto_post,
    isActive: r.is_active,
  }));
}

async function hydrateBudget(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  row: Database['public']['Tables']['budgets']['Row'],
): Promise<BudgetWithStatus> {
  const { data, error } = await supabase.rpc('budget_status', { p_budget_id: row.id });
  if (error) throw error;

  const lines: BudgetLineStatusItem[] = (data ?? []).map((l) => ({
    lineId: l.line_id,
    categoryId: l.category_id,
    categoryName: l.category_name,
    categoryColor: l.category_color,
    limitAmount: toDecimalString(l.limit_amount),
    spentAmount: toDecimalString(l.spent_amount),
    remainingAmount: toDecimalString(l.remaining_amount),
    utilizationPct: Number(l.utilization_pct),
    state: l.state,
    excludedOtherCurrencyCount: Number(l.excluded_other_currency_count ?? 0),
  }));

  let totalLimit = new Decimal(0);
  let totalSpent = new Decimal(0);
  for (const l of lines) {
    totalLimit = totalLimit.plus(l.limitAmount);
    totalSpent = totalSpent.plus(l.spentAmount);
  }
  const totalRemaining = totalLimit.minus(totalSpent);
  const overallUtilizationPct = totalLimit.gt(0)
    ? Number(totalSpent.div(totalLimit).times(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2))
    : 0;

  return {
    id: row.id,
    name: row.name,
    periodType: row.period_type,
    startDate: row.start_date,
    endDate: row.end_date,
    currency: row.currency.trim(),
    warningThresholdPct: row.warning_threshold_pct,
    notes: row.notes,
    lines,
    totalLimit: totalLimit.toFixed(4),
    totalSpent: totalSpent.toFixed(4),
    totalRemaining: totalRemaining.toFixed(4),
    overallUtilizationPct,
    excludedOtherCurrencyCount: lines[0]?.excludedOtherCurrencyCount ?? 0,
  };
}

export async function listBudgetsWithStatus(): Promise<BudgetWithStatus[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('budgets')
    .select('*')
    .order('start_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(24);

  if (error) throw error;
  return Promise.all((data ?? []).map((b) => hydrateBudget(supabase, b)));
}

export async function getBudgetDetail(budgetId: string): Promise<BudgetWithStatus | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('budgets')
    .select('*')
    .eq('id', budgetId)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return hydrateBudget(supabase, data);
}

export async function listSavingsGoals(): Promise<SavingsGoalStatusItem[]> {
  const supabase = await createSupabaseServerClient();
  const [goalsRes, accRes] = await Promise.all([
    supabase.rpc('savings_goal_status'),
    supabase.from('finance_accounts').select('id, name'),
  ]);
  if (goalsRes.error) throw goalsRes.error;
  const accMap = new Map((accRes.data ?? []).map((a) => [a.id, a.name]));

  return (goalsRes.data ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    currency: g.currency.trim(),
    targetAmount: toDecimalString(g.target_amount),
    currentAmount: toDecimalString(g.current_amount),
    progressPct: Number(g.progress_pct),
    targetDate: g.target_date,
    linkedAccountId: g.linked_account_id,
    linkedAccountName: g.linked_account_id ? (accMap.get(g.linked_account_id) ?? null) : null,
    status: g.status,
    completedAt: g.completed_at,
    notes: g.notes,
    contributionCount: Number(g.contribution_count ?? 0),
  }));
}

export async function getSavingsGoalDetail(goalId: string): Promise<{
  goal: SavingsGoalStatusItem;
  contributions: Array<{
    id: string;
    amount: DecimalString;
    currency: string;
    contributionDate: string;
    note: string;
    createdAt: string;
  }>;
} | null> {
  const supabase = await createSupabaseServerClient();
  const [goals, contribRes] = await Promise.all([
    listSavingsGoals(),
    supabase
      .from('savings_contributions')
      .select('*')
      .eq('goal_id', goalId)
      .order('contribution_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  const goal = goals.find((g) => g.id === goalId);
  if (!goal) return null;
  if (contribRes.error) throw contribRes.error;

  return {
    goal,
    contributions: (contribRes.data ?? []).map((c) => ({
      id: c.id,
      amount: toDecimalString(c.amount),
      currency: c.currency.trim(),
      contributionDate: c.contribution_date,
      note: c.note,
      createdAt: c.created_at,
    })),
  };
}

export async function listLoans(): Promise<LoanStatusItem[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('loan_status');
  if (error) throw error;

  return (data ?? []).map((l) => ({
    id: l.id,
    name: l.name,
    lender: l.lender,
    currency: l.currency.trim(),
    principalAmount: toDecimalString(l.principal_amount),
    openingOutstanding: toDecimalString(l.opening_outstanding),
    outstandingAmount: toDecimalString(l.outstanding_amount),
    principalRepaid: toDecimalString(l.principal_repaid),
    interestPaid: toDecimalString(l.interest_paid),
    progressPct: Number(l.progress_pct),
    interestRateAnnualPct: toDecimalString(l.interest_rate_annual_pct, 2),
    emiAmount: l.emi_amount ? toDecimalString(l.emi_amount) : null,
    startDate: l.start_date,
    trackingStartDate: l.tracking_start_date,
    tenureMonths: l.tenure_months,
    nextDueDate: l.next_due_date,
    status: l.status,
    notes: l.notes,
    paymentCount: Number(l.payment_count ?? 0),
  }));
}

export async function getLoanDetail(loanId: string): Promise<{
  loan: LoanStatusItem;
  payments: Array<{
    id: string;
    paymentDate: string;
    amount: DecimalString;
    currency: string;
    principalComponent: DecimalString;
    interestComponent: DecimalString;
    feesComponent: DecimalString;
    transactionId: string | null;
    note: string;
    createdAt: string;
  }>;
} | null> {
  const supabase = await createSupabaseServerClient();
  const [loans, payRes] = await Promise.all([
    listLoans(),
    supabase
      .from('loan_payments')
      .select('*')
      .eq('loan_id', loanId)
      .order('payment_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  const loan = loans.find((l) => l.id === loanId);
  if (!loan) return null;
  if (payRes.error) throw payRes.error;

  return {
    loan,
    payments: (payRes.data ?? []).map((p) => ({
      id: p.id,
      paymentDate: p.payment_date,
      amount: toDecimalString(p.amount),
      currency: p.currency.trim(),
      principalComponent: toDecimalString(p.principal_component),
      interestComponent: toDecimalString(p.interest_component),
      feesComponent: toDecimalString(p.fees_component),
      transactionId: p.transaction_id,
      note: p.note,
      createdAt: p.created_at,
    })),
  };
}

export async function getUpcomingPayments(
  todayLocal: string,
  days = 7,
): Promise<UpcomingPaymentItem[]> {
  const supabase = await createSupabaseServerClient();
  const horizon = addDaysLocal(todayLocal, days);

  const [rulesRes, loansRes] = await Promise.all([
    supabase
      .from('recurring_transaction_rules')
      .select('id, description, amount, currency, next_occurrence_date, auto_post')
      .eq('is_active', true)
      .eq('type', 'expense')
      .lte('next_occurrence_date', horizon)
      .order('next_occurrence_date', { ascending: true })
      .limit(20),
    supabase
      .from('loans')
      .select('id, name, lender, emi_amount, currency, next_due_date')
      .eq('status', 'active')
      .not('next_due_date', 'is', null)
      .lte('next_due_date', horizon)
      .order('next_due_date', { ascending: true })
      .limit(20),
  ]);

  const items: UpcomingPaymentItem[] = [];
  for (const r of rulesRes.data ?? []) {
    items.push({
      kind: 'recurring',
      id: r.id,
      title: r.description || 'Recurring expense',
      subtitle: r.auto_post ? 'Auto-posted bill' : 'Manual confirmation',
      dueDate: r.next_occurrence_date,
      isOverdue: r.next_occurrence_date < todayLocal,
      amount: toDecimalString(r.amount),
      currency: r.currency.trim(),
      href: '/finance/recurring',
    });
  }

  for (const l of loansRes.data ?? []) {
    if (!l.next_due_date) continue;
    items.push({
      kind: 'loan',
      id: l.id,
      title: `${l.name} EMI`,
      subtitle: l.lender,
      dueDate: l.next_due_date,
      isOverdue: l.next_due_date < todayLocal,
      amount: l.emi_amount ? toDecimalString(l.emi_amount) : null,
      currency: l.currency.trim(),
      href: `/finance/loans/${l.id}`,
    });
  }

  items.sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0));
  return items;
}

export async function getFinancePeriodSummary(
  from: string,
  to: string,
): Promise<PeriodSummaryRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('finance_period_summary', {
    p_from: from,
    p_to: to,
  });
  if (error) throw error;

  return (data ?? []).map((r) => ({
    currency: r.currency.trim(),
    income: toDecimalString(r.income),
    expense: toDecimalString(r.expense),
    expenseExclDebt: toDecimalString(r.expense_excl_debt),
    netCashflow: toDecimalString(r.net_cashflow),
    savingsRatePct: r.savings_rate_pct === null ? null : Number(r.savings_rate_pct),
  }));
}

export interface MonthlyCashflowTrendItem {
  monthStart: string;
  currency: string;
  income: DecimalString;
  expense: DecimalString;
  netCashflow: DecimalString;
}

export async function getFinanceMonthlyTrend(months = 6): Promise<MonthlyCashflowTrendItem[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc('finance_monthly_trend', { p_months: months });
  if (error) throw error;
  return (data ?? []).map((r) => ({
    monthStart: r.month_start,
    currency: r.currency.trim(),
    income: toDecimalString(r.income),
    expense: toDecimalString(r.expense),
    netCashflow: toDecimalString(r.net_cashflow),
  }));
}

export interface CategoryBreakdownItem {
  currency: string;
  categoryId: string | null;
  categoryName: string;
  categoryColor: string;
  isDebtRepayment: boolean;
  totalAmount: DecimalString;
  txCount: number;
}

export async function getFinanceOverview(todayLocal: string) {
  const supabase = await createSupabaseServerClient();
  const [yearStr, monthStr] = todayLocal.split('-');
  const year = Number(yearStr ?? 2026);
  const month = Number(monthStr ?? 1);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthStart = `${year}-${String(month).padStart(2, '0')}-01`;
  const monthEnd = `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

  const [
    accounts,
    loans,
    monthlySummary,
    savingsGoals,
    upcomingPayments,
    recentTx,
    budgets,
    expenseBreakdownRes,
    monthlyTrend,
  ] = await Promise.all([
    listAccountsWithBalances(true),
    listLoans(),
    getFinancePeriodSummary(monthStart, monthEnd),
    listSavingsGoals(),
    getUpcomingPayments(todayLocal, 7),
    listTransactions({ limit: 8 }),
    listBudgetsWithStatus(),
    supabase.rpc('finance_category_breakdown', {
      p_from: monthStart,
      p_to: monthEnd,
      p_kind: 'expense',
    }),
    getFinanceMonthlyTrend(6),
  ]);

  if (expenseBreakdownRes.error) throw expenseBreakdownRes.error;

  const expenseBreakdown: CategoryBreakdownItem[] = (expenseBreakdownRes.data ?? []).map((r) => ({
    currency: r.currency.trim(),
    categoryId: r.category_id,
    categoryName: r.category_name,
    categoryColor: r.category_color,
    isDebtRepayment: r.is_debt_repayment,
    totalAmount: toDecimalString(r.total_amount),
    txCount: Number(r.tx_count),
  }));

  const liquidByCurrency = computeLiquidPositionByCurrency(
    accounts.map((a) => ({
      currency: a.currency,
      isActive: a.isActive,
      currentBalance: a.currentBalance,
    })),
  );

  const netWorthByCurrency = computeNetWorthByCurrency(
    accounts.map((a) => ({
      currency: a.currency,
      isActive: a.isActive,
      currentBalance: a.currentBalance,
    })),
    loans.map((l) => ({
      currency: l.currency,
      status: l.status,
      outstandingAmount: l.outstandingAmount,
    })),
  );

  const activeBudgets = budgets.filter((b) => b.startDate <= todayLocal && b.endDate >= todayLocal);

  return {
    monthStart,
    monthEnd,
    accounts,
    activeAccounts: accounts.filter((a) => a.isActive),
    loans,
    activeLoans: loans.filter((l) => l.status === 'active'),
    liquidByCurrency,
    netWorthByCurrency,
    monthlySummary,
    savingsGoals: savingsGoals.filter((g) => g.status === 'active'),
    upcomingPayments,
    recentTransactions: recentTx.items,
    activeBudgets,
    expenseBreakdown,
    monthlyTrend,
  };
}

export async function getFinanceAnalytics(from: string, to: string, months = 12) {
  const supabase = await createSupabaseServerClient();
  const [
    summary,
    expenseBreakdownRes,
    incomeBreakdownRes,
    monthlyTrendRes,
    accounts,
    loans,
    budgets,
    savingsGoals,
  ] = await Promise.all([
    getFinancePeriodSummary(from, to),
    supabase.rpc('finance_category_breakdown', { p_from: from, p_to: to, p_kind: 'expense' }),
    supabase.rpc('finance_category_breakdown', { p_from: from, p_to: to, p_kind: 'income' }),
    supabase.rpc('finance_monthly_trend', { p_months: months }),
    listAccountsWithBalances(false),
    listLoans(),
    listBudgetsWithStatus(),
    listSavingsGoals(),
  ]);

  if (expenseBreakdownRes.error) throw expenseBreakdownRes.error;
  if (incomeBreakdownRes.error) throw incomeBreakdownRes.error;
  if (monthlyTrendRes.error) throw monthlyTrendRes.error;

  return {
    from,
    to,
    summary,
    expenseBreakdown: (expenseBreakdownRes.data ?? []).map((r) => ({
      currency: r.currency.trim(),
      categoryId: r.category_id,
      categoryName: r.category_name,
      categoryColor: r.category_color,
      isDebtRepayment: r.is_debt_repayment,
      totalAmount: toDecimalString(r.total_amount),
      txCount: Number(r.tx_count),
    })),
    incomeBreakdown: (incomeBreakdownRes.data ?? []).map((r) => ({
      currency: r.currency.trim(),
      categoryId: r.category_id,
      categoryName: r.category_name,
      categoryColor: r.category_color,
      isDebtRepayment: r.is_debt_repayment,
      totalAmount: toDecimalString(r.total_amount),
      txCount: Number(r.tx_count),
    })),
    monthlyTrend: (monthlyTrendRes.data ?? []).map((r) => ({
      monthStart: r.month_start,
      currency: r.currency.trim(),
      income: toDecimalString(r.income),
      expense: toDecimalString(r.expense),
      netCashflow: toDecimalString(r.net_cashflow),
    })),
    accounts,
    loans,
    budgets,
    savingsGoals,
  };
}

export async function listImportBatches(): Promise<ImportBatchRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('import_batches')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(20);
  if (error) throw error;
  return data ?? [];
}
