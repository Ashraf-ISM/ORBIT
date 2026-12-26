'use server';

import Decimal from 'decimal.js';
import { revalidatePath } from 'next/cache';
import { defineAction } from '@/lib/actions/define-action';
import { consume, getEntitlements } from '@/lib/entitlements';
import { OrbitError } from '@/lib/errors';
import { isValidDecimalString } from '@/lib/money';
import {
  advanceRecurringDate,
  nextMonthRange,
} from '@/features/finance/domain/calculations';
import { mapCsvRows } from '@/features/finance/domain/csv';
import {
  addSavingsContributionSchema,
  archiveAccountSchema,
  archiveCategorySchema,
  bulkDeleteTransactionsSchema,
  bulkRecategorizeTransactionsSchema,
  closeLoanSchema,
  commitCsvImportSchema,
  completeSavingsGoalSchema,
  copyBudgetNextMonthSchema,
  createAccountSchema,
  createBudgetSchema,
  createCategorySchema,
  createLoanSchema,
  createRecurringRuleSchema,
  createSavingsGoalSchema,
  createTransactionSchema,
  createTransferSchema,
  deleteAccountSchema,
  deleteBudgetLineSchema,
  deleteBudgetSchema,
  deleteCategorySchema,
  deleteLoanPaymentSchema,
  deleteLoanSchema,
  deleteRecurringRuleSchema,
  deleteSavingsContributionSchema,
  deleteSavingsGoalSchema,
  deleteTransactionSchema,
  deleteTransferSchema,
  duplicateTransactionSchema,
  recordLoanPaymentSchema,
  recurringOccurrenceSchema,
  toggleRecurringRuleSchema,
  undoImportBatchSchema,
  updateAccountSchema,
  updateBudgetSchema,
  updateCategorySchema,
  updateLoanSchema,
  updateRecurringRuleSchema,
  updateSavingsGoalSchema,
  updateTransactionSchema,
  updateTransferSchema,
  upsertBudgetLineSchema,
} from '@/features/finance/schemas';

const FINANCE_BASE_PATHS = [
  '/finance',
  '/finance/accounts',
  '/finance/transactions',
  '/finance/budgets',
  '/finance/savings',
  '/finance/loans',
  '/finance/recurring',
  '/finance/analytics',
  '/dashboard',
  '/analytics',
];

function assertMinorUnits(amount: string, currency: string, fieldName: string) {
  if (!isValidDecimalString(amount, { currency })) {
    throw new OrbitError('VALIDATION', `Amount exceeds decimal precision for ${currency}.`, {
      [fieldName]: [`Exceeds allowed decimal places for ${currency}.`],
    });
  }
}

// ===========================================================================
// ACCOUNTS (FIN-01)
// ===========================================================================
export const createAccountAction = defineAction({
  name: 'finance.createAccount',
  schema: createAccountSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    // Enforce plan account cap (Free = 10, Plus/Pro = unlimited)
    const ent = await getEntitlements();
    const cap = ent.features['finance.accounts']?.limit ?? null;
    if (cap !== null) {
      const { count, error: countErr } = await ctx.supabase
        .from('finance_accounts')
        .select('id', { count: 'exact', head: true });
      if (countErr) throw countErr;
      if ((count ?? 0) >= cap) {
        throw new OrbitError(
          'QUOTA_EXCEEDED',
          `Your current plan supports up to ${cap} finance accounts. Archive unused accounts or upgrade to add more.`,
        );
      }
    }

    const { data, error } = await ctx.supabase
      .from('finance_accounts')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        type: input.type,
        currency: input.currency,
        opening_balance: input.openingBalance,
        opening_balance_date: input.openingBalanceDate,
        institution: input.institution || null,
        credit_limit: input.type === 'credit_card' ? (input.creditLimit ?? null) : null,
      })
      .select('id, name, currency')
      .single();

    if (error) throw error;
    return data;
  },
});

export const updateAccountAction = defineAction({
  name: 'finance.updateAccount',
  schema: updateAccountSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    assertMinorUnits(input.openingBalance, input.currency, 'openingBalance');

    const { data, error } = await ctx.supabase
      .from('finance_accounts')
      .update({
        name: input.name,
        type: input.type,
        currency: input.currency,
        opening_balance: input.openingBalance,
        opening_balance_date: input.openingBalanceDate,
        institution: input.institution || null,
        credit_limit: input.type === 'credit_card' ? (input.creditLimit ?? null) : null,
      })
      .eq('id', input.id)
      .select('id')
      .single();

    if (error) throw error;
    revalidatePath(`/finance/accounts/${input.id}`);
    return data;
  },
});

export const archiveAccountAction = defineAction({
  name: 'finance.archiveAccount',
  schema: archiveAccountSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('finance_accounts')
      .update({ is_active: input.isActive })
      .eq('id', input.id)
      .select('id, is_active')
      .single();
    if (error) throw error;
    revalidatePath(`/finance/accounts/${input.id}`);
    return data;
  },
});

export const deleteAccountAction = defineAction({
  name: 'finance.deleteAccount',
  schema: deleteAccountSchema,
  rateLimit: { bucket: 'finance.write', max: 30, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('finance_accounts').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

// ===========================================================================
// CATEGORIES (FIN-05)
// ===========================================================================
export const createCategoryAction = defineAction({
  name: 'finance.createCategory',
  schema: createCategorySchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance/categories', '/finance/transactions', '/finance/budgets'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('finance_categories')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        kind: input.kind,
        icon: input.icon,
        color: input.color,
        is_debt_repayment: input.kind === 'expense' ? input.isDebtRepayment : false,
        is_default: false,
      })
      .select('id, name')
      .single();
    if (error) throw error;
    return data;
  },
});

export const updateCategoryAction = defineAction({
  name: 'finance.updateCategory',
  schema: updateCategorySchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance/categories', '/finance/transactions', '/finance/budgets', '/finance/analytics'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('finance_categories')
      .update({
        name: input.name,
        icon: input.icon,
        color: input.color,
        is_debt_repayment: input.isDebtRepayment,
      })
      .eq('id', input.id)
      .select('id')
      .single();
    if (error) throw error;
    return data;
  },
});

export const archiveCategoryAction = defineAction({
  name: 'finance.archiveCategory',
  schema: archiveCategorySchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance/categories', '/finance/transactions', '/finance/budgets'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('finance_categories')
      .update({ archived_at: input.archive ? ctx.now.toISOString() : null })
      .eq('id', input.id)
      .select('id')
      .single();
    if (error) throw error;
    return data;
  },
});

export const deleteCategoryAction = defineAction({
  name: 'finance.deleteCategory',
  schema: deleteCategorySchema,
  rateLimit: { bucket: 'finance.write', max: 30, windowSec: 60 },
  revalidatePaths: ['/finance/categories', '/finance/transactions', '/finance/budgets'],
  handler: async ({ input, ctx }) => {
    const { data: cat, error: catErr } = await ctx.supabase
      .from('finance_categories')
      .select('id, is_default')
      .eq('id', input.id)
      .maybeSingle();
    if (catErr) throw catErr;
    if (!cat) throw new OrbitError('NOT_FOUND', 'Category not found.');
    if (cat.is_default) {
      throw new OrbitError('CONFLICT', 'Default categories cannot be deleted. Archive it instead.');
    }

    const [txCount, blCount, rrCount] = await Promise.all([
      ctx.supabase.from('transactions').select('id', { count: 'exact', head: true }).eq('category_id', input.id),
      ctx.supabase.from('budget_lines').select('id', { count: 'exact', head: true }).eq('category_id', input.id),
      ctx.supabase
        .from('recurring_transaction_rules')
        .select('id', { count: 'exact', head: true })
        .eq('category_id', input.id),
    ]);

    if ((txCount.count ?? 0) + (blCount.count ?? 0) + (rrCount.count ?? 0) > 0) {
      throw new OrbitError(
        'CONFLICT',
        'This category is already used by existing transactions, budgets, or recurring rules. Archive it instead.',
      );
    }

    const { error } = await ctx.supabase.from('finance_categories').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

// ===========================================================================
// TRANSACTIONS & BULK OPERATIONS (FIN-02, FIN-03, FIN-14)
// ===========================================================================
export const createTransactionAction = defineAction({
  name: 'finance.createTransaction',
  schema: createTransactionSchema,
  rateLimit: { bucket: 'finance.write', max: 120, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: acc, error: accErr } = await ctx.supabase
      .from('finance_accounts')
      .select('id, currency, opening_balance_date')
      .eq('id', input.accountId)
      .maybeSingle();

    if (accErr) throw accErr;
    if (!acc) throw new OrbitError('NOT_FOUND', 'Selected account not found.');

    const currency = acc.currency.trim();
    assertMinorUnits(input.amount, currency, 'amount');

    const { data, error } = await ctx.supabase
      .from('transactions')
      .insert({
        user_id: ctx.user.id,
        account_id: acc.id,
        category_id: input.categoryId ?? null,
        type: input.type,
        amount: input.amount,
        currency,
        transaction_date: input.transactionDate,
        payment_method: input.paymentMethod ?? null,
        description: input.description,
        notes: input.notes,
        tags: input.tags,
        source: 'manual',
        client_id: input.clientId ?? null,
      })
      .select('id')
      .single();

    if (error) throw error;
    revalidatePath(`/finance/accounts/${acc.id}`);
    return data;
  },
});

export const updateTransactionAction = defineAction({
  name: 'finance.updateTransaction',
  schema: updateTransactionSchema,
  rateLimit: { bucket: 'finance.write', max: 120, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: acc, error: accErr } = await ctx.supabase
      .from('finance_accounts')
      .select('id, currency')
      .eq('id', input.accountId)
      .maybeSingle();
    if (accErr) throw accErr;
    if (!acc) throw new OrbitError('NOT_FOUND', 'Selected account not found.');

    const currency = acc.currency.trim();
    assertMinorUnits(input.amount, currency, 'amount');

    const { data, error } = await ctx.supabase
      .from('transactions')
      .update({
        account_id: acc.id,
        category_id: input.categoryId ?? null,
        type: input.type,
        amount: input.amount,
        currency,
        transaction_date: input.transactionDate,
        payment_method: input.paymentMethod ?? null,
        description: input.description,
        notes: input.notes,
        tags: input.tags,
      })
      .eq('id', input.id)
      .select('id')
      .single();

    if (error) throw error;
    revalidatePath(`/finance/transactions/${input.id}`);
    revalidatePath(`/finance/accounts/${acc.id}`);
    return data;
  },
});

export const deleteTransactionAction = defineAction({
  name: 'finance.deleteTransaction',
  schema: deleteTransactionSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('transactions').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

export const duplicateTransactionAction = defineAction({
  name: 'finance.duplicateTransaction',
  schema: duplicateTransactionSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: orig, error: getErr } = await ctx.supabase
      .from('transactions')
      .select('*')
      .eq('id', input.id)
      .maybeSingle();
    if (getErr) throw getErr;
    if (!orig) throw new OrbitError('NOT_FOUND', 'Transaction not found.');

    const { data, error } = await ctx.supabase
      .from('transactions')
      .insert({
        user_id: ctx.user.id,
        account_id: orig.account_id,
        category_id: orig.category_id,
        type: orig.type,
        amount: new Decimal(String(orig.amount)).toFixed(4),
        currency: orig.currency.trim(),
        transaction_date: input.transactionDate,
        payment_method: orig.payment_method,
        description: orig.description,
        notes: orig.notes,
        tags: orig.tags ?? [],
        source: 'manual',
      })
      .select('id')
      .single();

    if (error) throw error;
    return data;
  },
});

export const bulkDeleteTransactionsAction = defineAction({
  name: 'finance.bulkDeleteTransactions',
  schema: bulkDeleteTransactionsSchema,
  rateLimit: { bucket: 'finance.bulk', max: 20, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase.rpc('bulk_delete_transactions', {
      p_ids: input.ids,
    });
    if (error) throw error;
    return { deletedCount: data ?? 0 };
  },
});

export const bulkRecategorizeTransactionsAction = defineAction({
  name: 'finance.bulkRecategorizeTransactions',
  schema: bulkRecategorizeTransactionsSchema,
  rateLimit: { bucket: 'finance.bulk', max: 20, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase.rpc('bulk_recategorize_transactions', {
      p_ids: input.ids,
      p_category_id: input.categoryId,
    });
    if (error) throw error;
    return { updatedCount: data ?? 0 };
  },
});

// ===========================================================================
// TRANSFERS (FIN-04)
// ===========================================================================
export const createTransferAction = defineAction({
  name: 'finance.createTransfer',
  schema: createTransferSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: accounts, error: accErr } = await ctx.supabase
      .from('finance_accounts')
      .select('id, currency')
      .in('id', [input.fromAccountId, input.toAccountId]);
    if (accErr) throw accErr;

    const fromAcc = accounts?.find((a) => a.id === input.fromAccountId);
    const toAcc = accounts?.find((a) => a.id === input.toAccountId);
    if (!fromAcc || !toAcc) {
      throw new OrbitError('NOT_FOUND', 'Both source and destination accounts must exist.');
    }

    const fromCurrency = fromAcc.currency.trim();
    const toCurrency = toAcc.currency.trim();
    const resolvedToAmount = fromCurrency === toCurrency ? input.fromAmount : input.toAmount;

    if (!resolvedToAmount) {
      throw new OrbitError(
        'VALIDATION',
        `Enter the exact destination amount received in ${toCurrency} for cross-currency transfers.`,
        { toAmount: [`Required when transferring from ${fromCurrency} to ${toCurrency}.`] },
      );
    }

    assertMinorUnits(input.fromAmount, fromCurrency, 'fromAmount');
    assertMinorUnits(resolvedToAmount, toCurrency, 'toAmount');

    const { data, error } = await ctx.supabase
      .from('account_transfers')
      .insert({
        user_id: ctx.user.id,
        from_account_id: fromAcc.id,
        from_currency: fromCurrency,
        from_amount: input.fromAmount,
        to_account_id: toAcc.id,
        to_currency: toCurrency,
        to_amount: resolvedToAmount,
        transfer_date: input.transferDate,
        description: input.description,
        notes: input.notes,
        client_id: input.clientId ?? null,
      })
      .select('id')
      .single();

    if (error) throw error;
    revalidatePath(`/finance/accounts/${fromAcc.id}`);
    revalidatePath(`/finance/accounts/${toAcc.id}`);
    return data;
  },
});

export const updateTransferAction = defineAction({
  name: 'finance.updateTransfer',
  schema: updateTransferSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: accounts, error: accErr } = await ctx.supabase
      .from('finance_accounts')
      .select('id, currency')
      .in('id', [input.fromAccountId, input.toAccountId]);
    if (accErr) throw accErr;

    const fromAcc = accounts?.find((a) => a.id === input.fromAccountId);
    const toAcc = accounts?.find((a) => a.id === input.toAccountId);
    if (!fromAcc || !toAcc) throw new OrbitError('NOT_FOUND', 'Account not found.');

    const fromCurrency = fromAcc.currency.trim();
    const toCurrency = toAcc.currency.trim();
    const resolvedToAmount = fromCurrency === toCurrency ? input.fromAmount : input.toAmount;
    if (!resolvedToAmount) {
      throw new OrbitError('VALIDATION', `Enter destination amount in ${toCurrency}.`);
    }

    const { data, error } = await ctx.supabase
      .from('account_transfers')
      .update({
        from_account_id: fromAcc.id,
        from_currency: fromCurrency,
        from_amount: input.fromAmount,
        to_account_id: toAcc.id,
        to_currency: toCurrency,
        to_amount: resolvedToAmount,
        transfer_date: input.transferDate,
        description: input.description,
        notes: input.notes,
      })
      .eq('id', input.id)
      .select('id')
      .single();

    if (error) throw error;
    return data;
  },
});

export const deleteTransferAction = defineAction({
  name: 'finance.deleteTransfer',
  schema: deleteTransferSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('account_transfers').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

// ===========================================================================
// RECURRING RULES (FIN-06)
// ===========================================================================
export const createRecurringRuleAction = defineAction({
  name: 'finance.createRecurringRule',
  schema: createRecurringRuleSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/recurring', '/dashboard'],
  handler: async ({ input, ctx }) => {
    const { data: acc, error: accErr } = await ctx.supabase
      .from('finance_accounts')
      .select('id, currency')
      .eq('id', input.accountId)
      .maybeSingle();
    if (accErr) throw accErr;
    if (!acc) throw new OrbitError('NOT_FOUND', 'Selected account not found.');

    const currency = acc.currency.trim();
    assertMinorUnits(input.amount, currency, 'amount');

    const { data, error } = await ctx.supabase
      .from('recurring_transaction_rules')
      .insert({
        user_id: ctx.user.id,
        account_id: acc.id,
        currency,
        category_id: input.categoryId ?? null,
        type: input.type,
        amount: input.amount,
        description: input.description,
        payment_method: input.paymentMethod ?? null,
        freq: input.freq,
        interval: input.interval,
        by_month_day: input.byMonthDay ?? null,
        start_date: input.startDate,
        end_date: input.endDate ?? null,
        next_occurrence_date: input.startDate,
        auto_post: input.autoPost,
        is_active: true,
      })
      .select('id')
      .single();

    if (error) throw error;
    return data;
  },
});

export const updateRecurringRuleAction = defineAction({
  name: 'finance.updateRecurringRule',
  schema: updateRecurringRuleSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/recurring', '/dashboard'],
  handler: async ({ input, ctx }) => {
    const { data: acc, error: accErr } = await ctx.supabase
      .from('finance_accounts')
      .select('id, currency')
      .eq('id', input.accountId)
      .maybeSingle();
    if (accErr) throw accErr;
    if (!acc) throw new OrbitError('NOT_FOUND', 'Selected account not found.');

    const currency = acc.currency.trim();
    assertMinorUnits(input.amount, currency, 'amount');

    const { data, error } = await ctx.supabase
      .from('recurring_transaction_rules')
      .update({
        account_id: acc.id,
        currency,
        category_id: input.categoryId ?? null,
        type: input.type,
        amount: input.amount,
        description: input.description,
        payment_method: input.paymentMethod ?? null,
        freq: input.freq,
        interval: input.interval,
        by_month_day: input.byMonthDay ?? null,
        next_occurrence_date: input.nextOccurrenceDate,
        end_date: input.endDate ?? null,
        auto_post: input.autoPost,
      })
      .eq('id', input.id)
      .select('id')
      .single();

    if (error) throw error;
    return data;
  },
});

export const toggleRecurringRuleAction = defineAction({
  name: 'finance.toggleRecurringRule',
  schema: toggleRecurringRuleSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/recurring', '/dashboard'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('recurring_transaction_rules')
      .update({ is_active: input.isActive })
      .eq('id', input.id)
      .select('id, is_active')
      .single();
    if (error) throw error;
    return data;
  },
});

export const deleteRecurringRuleAction = defineAction({
  name: 'finance.deleteRecurringRule',
  schema: deleteRecurringRuleSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/recurring', '/dashboard'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('recurring_transaction_rules')
      .delete()
      .eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

export const confirmDueOccurrenceAction = defineAction({
  name: 'finance.confirmDueOccurrence',
  schema: recurringOccurrenceSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data: rule, error: ruleErr } = await ctx.supabase
      .from('recurring_transaction_rules')
      .select('*')
      .eq('id', input.id)
      .maybeSingle();
    if (ruleErr) throw ruleErr;
    if (!rule) throw new OrbitError('NOT_FOUND', 'Recurring rule not found.');

    const occurrenceDate = rule.next_occurrence_date;
    const { error: txErr } = await ctx.supabase.from('transactions').insert({
      user_id: ctx.user.id,
      account_id: rule.account_id,
      category_id: rule.category_id,
      type: rule.type,
      amount: new Decimal(String(rule.amount)).toFixed(4),
      currency: rule.currency.trim(),
      transaction_date: occurrenceDate,
      payment_method: rule.payment_method,
      description: rule.description,
      source: 'recurring',
      recurring_rule_id: rule.id,
      occurrence_date: occurrenceDate,
    });
    // Ignore duplicate occurrence unique conflict (idempotent confirm)
    if (txErr && txErr.code !== '23505') throw txErr;

    const nextDate = advanceRecurringDate(
      rule.freq,
      rule.interval,
      rule.by_month_day,
      occurrenceDate,
    );
    const shouldDeactivate = Boolean(rule.end_date && nextDate > rule.end_date);

    const { error: updErr } = await ctx.supabase
      .from('recurring_transaction_rules')
      .update({
        next_occurrence_date: nextDate,
        is_active: shouldDeactivate ? false : rule.is_active,
      })
      .eq('id', rule.id);
    if (updErr) throw updErr;

    return { ruleId: rule.id, postedDate: occurrenceDate, nextOccurrenceDate: nextDate };
  },
});

export const skipDueOccurrenceAction = defineAction({
  name: 'finance.skipDueOccurrence',
  schema: recurringOccurrenceSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/recurring', '/dashboard'],
  handler: async ({ input, ctx }) => {
    const { data: rule, error: ruleErr } = await ctx.supabase
      .from('recurring_transaction_rules')
      .select('*')
      .eq('id', input.id)
      .maybeSingle();
    if (ruleErr) throw ruleErr;
    if (!rule) throw new OrbitError('NOT_FOUND', 'Recurring rule not found.');

    const nextDate = advanceRecurringDate(
      rule.freq,
      rule.interval,
      rule.by_month_day,
      rule.next_occurrence_date,
    );
    const shouldDeactivate = Boolean(rule.end_date && nextDate > rule.end_date);

    const { error: updErr } = await ctx.supabase
      .from('recurring_transaction_rules')
      .update({
        next_occurrence_date: nextDate,
        is_active: shouldDeactivate ? false : rule.is_active,
      })
      .eq('id', rule.id);
    if (updErr) throw updErr;

    return { ruleId: rule.id, nextOccurrenceDate: nextDate };
  },
});

// ===========================================================================
// BUDGETS (FIN-07)
// ===========================================================================
export const createBudgetAction = defineAction({
  name: 'finance.createBudget',
  schema: createBudgetSchema,
  rateLimit: { bucket: 'finance.write', max: 40, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/budgets', '/finance/analytics'],
  handler: async ({ input, ctx }) => {
    const { data: budget, error } = await ctx.supabase
      .from('budgets')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        period_type: input.periodType,
        start_date: input.startDate,
        end_date: input.endDate,
        currency: input.currency,
        warning_threshold_pct: input.warningThresholdPct,
        notes: input.notes,
      })
      .select('id')
      .single();

    if (error) throw error;

    if (input.lines.length > 0) {
      const { error: linesErr } = await ctx.supabase.from('budget_lines').insert(
        input.lines.map((l) => ({
          user_id: ctx.user.id,
          budget_id: budget.id,
          category_id: l.categoryId,
          limit_amount: l.limitAmount,
        })),
      );
      if (linesErr) throw linesErr;
    }

    return budget;
  },
});

export const updateBudgetAction = defineAction({
  name: 'finance.updateBudget',
  schema: updateBudgetSchema,
  rateLimit: { bucket: 'finance.write', max: 40, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/budgets', '/finance/analytics'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('budgets')
      .update({
        name: input.name,
        start_date: input.startDate,
        end_date: input.endDate,
        warning_threshold_pct: input.warningThresholdPct,
        notes: input.notes,
      })
      .eq('id', input.id)
      .select('id')
      .single();
    if (error) throw error;
    revalidatePath(`/finance/budgets/${input.id}`);
    return data;
  },
});

export const deleteBudgetAction = defineAction({
  name: 'finance.deleteBudget',
  schema: deleteBudgetSchema,
  rateLimit: { bucket: 'finance.write', max: 30, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/budgets', '/finance/analytics'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('budgets').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

export const copyBudgetNextMonthAction = defineAction({
  name: 'finance.copyBudgetNextMonth',
  schema: copyBudgetNextMonthSchema,
  rateLimit: { bucket: 'finance.write', max: 30, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/budgets'],
  handler: async ({ input, ctx }) => {
    const [budRes, linesRes] = await Promise.all([
      ctx.supabase.from('budgets').select('*').eq('id', input.budgetId).maybeSingle(),
      ctx.supabase
        .from('budget_lines')
        .select('category_id, limit_amount')
        .eq('budget_id', input.budgetId),
    ]);
    if (budRes.error) throw budRes.error;
    if (!budRes.data) throw new OrbitError('NOT_FOUND', 'Budget not found.');

    const src = budRes.data;
    const next = nextMonthRange(src.start_date);

    const { data: created, error: createErr } = await ctx.supabase
      .from('budgets')
      .insert({
        user_id: ctx.user.id,
        name: next.suggestedName,
        period_type: 'monthly',
        start_date: next.startDate,
        end_date: next.endDate,
        currency: src.currency.trim(),
        warning_threshold_pct: src.warning_threshold_pct,
        notes: src.notes,
      })
      .select('id')
      .single();

    if (createErr) throw createErr;

    const lines = linesRes.data ?? [];
    if (lines.length > 0) {
      const { error: copyErr } = await ctx.supabase.from('budget_lines').insert(
        lines.map((l) => ({
          user_id: ctx.user.id,
          budget_id: created.id,
          category_id: l.category_id,
          limit_amount: new Decimal(String(l.limit_amount)).toFixed(4),
        })),
      );
      if (copyErr) throw copyErr;
    }

    return created;
  },
});

export const upsertBudgetLineAction = defineAction({
  name: 'finance.upsertBudgetLine',
  schema: upsertBudgetLineSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/budgets'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('budget_lines')
      .upsert(
        {
          user_id: ctx.user.id,
          budget_id: input.budgetId,
          category_id: input.categoryId,
          limit_amount: input.limitAmount,
        },
        { onConflict: 'budget_id,category_id' },
      )
      .select('id')
      .single();
    if (error) throw error;
    revalidatePath(`/finance/budgets/${input.budgetId}`);
    return data;
  },
});

export const deleteBudgetLineAction = defineAction({
  name: 'finance.deleteBudgetLine',
  schema: deleteBudgetLineSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/budgets'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('budget_lines').delete().eq('id', input.lineId);
    if (error) throw error;
    revalidatePath(`/finance/budgets/${input.budgetId}`);
    return { id: input.lineId };
  },
});

// ===========================================================================
// SAVINGS GOALS (FIN-08)
// ===========================================================================
export const createSavingsGoalAction = defineAction({
  name: 'finance.createSavingsGoal',
  schema: createSavingsGoalSchema,
  rateLimit: { bucket: 'finance.write', max: 40, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/savings', '/dashboard'],
  handler: async ({ input, ctx }) => {
    assertMinorUnits(input.targetAmount, input.currency, 'targetAmount');

    const { data, error } = await ctx.supabase
      .from('savings_goals')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        target_amount: input.targetAmount,
        currency: input.currency,
        target_date: input.targetDate ?? null,
        linked_account_id: input.linkedAccountId ?? null,
        notes: input.notes,
      })
      .select('id')
      .single();
    if (error) throw error;
    return data;
  },
});

export const updateSavingsGoalAction = defineAction({
  name: 'finance.updateSavingsGoal',
  schema: updateSavingsGoalSchema,
  rateLimit: { bucket: 'finance.write', max: 40, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/savings'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('savings_goals')
      .update({
        name: input.name,
        target_amount: input.targetAmount,
        target_date: input.targetDate ?? null,
        linked_account_id: input.linkedAccountId ?? null,
        notes: input.notes,
      })
      .eq('id', input.id)
      .select('id')
      .single();
    if (error) throw error;
    revalidatePath(`/finance/savings/${input.id}`);
    return data;
  },
});

export const completeSavingsGoalAction = defineAction({
  name: 'finance.completeSavingsGoal',
  schema: completeSavingsGoalSchema,
  rateLimit: { bucket: 'finance.write', max: 40, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/savings', '/dashboard'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('savings_goals')
      .update({
        status: input.status,
        completed_at: input.status === 'completed' ? ctx.now.toISOString() : null,
      })
      .eq('id', input.id)
      .select('id, status')
      .single();
    if (error) throw error;
    revalidatePath(`/finance/savings/${input.id}`);
    return data;
  },
});

export const deleteSavingsGoalAction = defineAction({
  name: 'finance.deleteSavingsGoal',
  schema: deleteSavingsGoalSchema,
  rateLimit: { bucket: 'finance.write', max: 30, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/savings', '/dashboard'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('savings_goals').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

export const addSavingsContributionAction = defineAction({
  name: 'finance.addSavingsContribution',
  schema: addSavingsContributionSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/savings', '/dashboard'],
  handler: async ({ input, ctx }) => {
    const { data: goal, error: gErr } = await ctx.supabase
      .from('savings_goals')
      .select('id, currency')
      .eq('id', input.goalId)
      .maybeSingle();
    if (gErr) throw gErr;
    if (!goal) throw new OrbitError('NOT_FOUND', 'Savings goal not found.');

    const currency = goal.currency.trim();
    assertMinorUnits(input.amount, currency, 'amount');
    const signedAmount =
      input.direction === 'withdraw'
        ? new Decimal(input.amount).negated().toFixed(4)
        : input.amount;

    const { data, error } = await ctx.supabase
      .from('savings_contributions')
      .insert({
        user_id: ctx.user.id,
        goal_id: goal.id,
        currency,
        amount: signedAmount,
        contribution_date: input.contributionDate,
        note: input.note,
      })
      .select('id')
      .single();
    if (error) throw error;
    revalidatePath(`/finance/savings/${goal.id}`);
    return data;
  },
});

export const deleteSavingsContributionAction = defineAction({
  name: 'finance.deleteSavingsContribution',
  schema: deleteSavingsContributionSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: ['/finance', '/finance/savings'],
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase
      .from('savings_contributions')
      .delete()
      .eq('id', input.id);
    if (error) throw error;
    revalidatePath(`/finance/savings/${input.goalId}`);
    return { id: input.id };
  },
});

// ===========================================================================
// LOANS & LIABILITIES (FIN-09)
// ===========================================================================
export const createLoanAction = defineAction({
  name: 'finance.createLoan',
  schema: createLoanSchema,
  rateLimit: { bucket: 'finance.write', max: 40, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    assertMinorUnits(input.principalAmount, input.currency, 'principalAmount');
    assertMinorUnits(input.openingOutstanding, input.currency, 'openingOutstanding');

    const { data, error } = await ctx.supabase
      .from('loans')
      .insert({
        user_id: ctx.user.id,
        name: input.name,
        lender: input.lender,
        currency: input.currency,
        principal_amount: input.principalAmount,
        opening_outstanding: input.openingOutstanding,
        tracking_start_date: input.trackingStartDate,
        interest_rate_annual_pct: input.interestRateAnnualPct,
        emi_amount: input.emiAmount ?? null,
        start_date: input.startDate,
        tenure_months: input.tenureMonths,
        next_due_date: input.nextDueDate ?? null,
        notes: input.notes,
      })
      .select('id')
      .single();
    if (error) throw error;
    return data;
  },
});

export const updateLoanAction = defineAction({
  name: 'finance.updateLoan',
  schema: updateLoanSchema,
  rateLimit: { bucket: 'finance.write', max: 40, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('loans')
      .update({
        name: input.name,
        lender: input.lender,
        interest_rate_annual_pct: input.interestRateAnnualPct,
        emi_amount: input.emiAmount ?? null,
        tenure_months: input.tenureMonths,
        next_due_date: input.nextDueDate ?? null,
        notes: input.notes,
      })
      .eq('id', input.id)
      .select('id')
      .single();
    if (error) throw error;
    revalidatePath(`/finance/loans/${input.id}`);
    return data;
  },
});

export const closeLoanAction = defineAction({
  name: 'finance.closeLoan',
  schema: closeLoanSchema,
  rateLimit: { bucket: 'finance.write', max: 40, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase
      .from('loans')
      .update({ status: input.status })
      .eq('id', input.id)
      .select('id, status')
      .single();
    if (error) throw error;
    revalidatePath(`/finance/loans/${input.id}`);
    return data;
  },
});

export const deleteLoanAction = defineAction({
  name: 'finance.deleteLoan',
  schema: deleteLoanSchema,
  rateLimit: { bucket: 'finance.write', max: 30, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('loans').delete().eq('id', input.id);
    if (error) throw error;
    return { id: input.id };
  },
});

export const recordLoanPaymentAction = defineAction({
  name: 'finance.recordLoanPayment',
  schema: recordLoanPaymentSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const total = new Decimal(input.principalComponent)
      .plus(input.interestComponent)
      .plus(input.feesComponent)
      .toFixed(4);

    const { data, error } = await ctx.supabase.rpc('record_loan_payment', {
      p_loan_id: input.loanId,
      p_payment_date: input.paymentDate,
      p_amount: total,
      p_principal: input.principalComponent,
      p_interest: input.interestComponent,
      p_fees: input.feesComponent,
      p_note: input.note,
      p_next_due_date: input.nextDueDate ?? null,
      p_tx_account_id: input.createLinkedTransaction ? (input.txAccountId ?? null) : null,
      p_tx_category_id: input.createLinkedTransaction ? (input.txCategoryId ?? null) : null,
    });
    if (error) throw error;
    revalidatePath(`/finance/loans/${input.loanId}`);
    return { paymentId: data };
  },
});

export const deleteLoanPaymentAction = defineAction({
  name: 'finance.deleteLoanPayment',
  schema: deleteLoanPaymentSchema,
  rateLimit: { bucket: 'finance.write', max: 60, windowSec: 60 },
  revalidatePaths: FINANCE_BASE_PATHS,
  handler: async ({ input, ctx }) => {
    const { error } = await ctx.supabase.from('loan_payments').delete().eq('id', input.id);
    if (error) throw error;
    revalidatePath(`/finance/loans/${input.loanId}`);
    return { id: input.id };
  },
});

// ===========================================================================
// CSV IMPORT COMMIT & UNDO (FIN-12, ADR-08)
// ===========================================================================
export const commitCsvImportAction = defineAction({
  name: 'finance.commitCsvImport',
  schema: commitCsvImportSchema,
  rateLimit: { bucket: 'finance.import_commit', max: 10, windowSec: 60 },
  revalidatePaths: [...FINANCE_BASE_PATHS, '/finance/import'],
  handler: async ({ input, ctx }) => {
    const { data: preview, error: prevErr } = await ctx.supabase
      .from('import_previews')
      .select('*')
      .eq('id', input.previewId)
      .maybeSingle();

    if (prevErr) throw prevErr;
    if (!preview) {
      throw new OrbitError('NOT_FOUND', 'Import preview not found or already committed.');
    }
    if (new Date(preview.expires_at).getTime() < ctx.now.getTime()) {
      await ctx.supabase.from('import_previews').delete().eq('id', preview.id);
      throw new OrbitError('VALIDATION', 'Import preview expired (30 min limit). Please re-upload your CSV.');
    }

    const [accRes, catRes, existingFpRes] = await Promise.all([
      ctx.supabase
        .from('finance_accounts')
        .select('id, currency, opening_balance_date')
        .eq('id', input.accountId)
        .maybeSingle(),
      ctx.supabase
        .from('finance_categories')
        .select('id, name, kind')
        .is('archived_at', null),
      ctx.supabase
        .from('transactions')
        .select('import_fingerprint')
        .eq('account_id', input.accountId)
        .not('import_fingerprint', 'is', null)
        .limit(10000),
    ]);

    if (accRes.error) throw accRes.error;
    if (!accRes.data) throw new OrbitError('NOT_FOUND', 'Target account not found.');

    const acc = accRes.data;
    const currency = acc.currency.trim();
    const existingSet = new Set(
      (existingFpRes.data ?? [])
        .map((r) => r.import_fingerprint)
        .filter((fp): fp is string => typeof fp === 'string'),
    );

    const rawRows = Array.isArray(preview.rows) ? (preview.rows as string[][]) : [];
    const mapped = mapCsvRows({
      rows: rawRows,
      mapping: {
        mode: input.mode,
        dateColumn: input.dateColumn,
        descriptionColumn: input.descriptionColumn,
        amountColumn: input.amountColumn,
        typeColumn: input.typeColumn,
        withdrawalColumn: input.withdrawalColumn,
        depositColumn: input.depositColumn,
        categoryColumn: input.categoryColumn,
        notesColumn: input.notesColumn,
        dateFormat: input.dateFormat,
        defaultType: input.defaultType,
      },
      accountId: acc.id,
      accountCurrency: currency,
      accountOpeningBalanceDate: acc.opening_balance_date,
      existingFingerprints: existingSet,
    });

    const rowsToInsert = input.skipDuplicates
      ? mapped.validRows.filter((r) => !r.isDuplicate)
      : mapped.validRows;

    if (rowsToInsert.length === 0) {
      await ctx.supabase.from('import_previews').delete().eq('id', preview.id);
      return {
        batchId: null,
        importedCount: 0,
        skippedCount: mapped.duplicateCount,
        errorCount: mapped.errors.length,
      };
    }

    // Atomically enforce monthly CSV import row quota (ADR-13)
    await consume('finance.csv_import', rowsToInsert.length);

    const catByKindAndName = new Map<string, string>();
    for (const c of catRes.data ?? []) {
      catByKindAndName.set(`${c.kind}:${c.name.trim().toLowerCase()}`, c.id);
    }

    const { data: batch, error: batchErr } = await ctx.supabase
      .from('import_batches')
      .insert({
        user_id: ctx.user.id,
        file_name: preview.file_name,
        row_count: rawRows.length,
        imported_count: rowsToInsert.length,
        skipped_count: mapped.duplicateCount + mapped.errors.length,
        status: 'committed',
      })
      .select('id')
      .single();
    if (batchErr) throw batchErr;

    const CHUNK = 200;
    let actuallyInserted = 0;
    for (let i = 0; i < rowsToInsert.length; i += CHUNK) {
      const slice = rowsToInsert.slice(i, i + CHUNK);
      const payload = slice.map((r) => {
        const matchedCat = r.categoryName
          ? catByKindAndName.get(`${r.type}:${r.categoryName.toLowerCase()}`) ?? null
          : null;
        const fallbackCat =
          r.type === 'expense'
            ? (input.defaultExpenseCategoryId ?? null)
            : (input.defaultIncomeCategoryId ?? null);
        return {
          user_id: ctx.user.id,
          account_id: acc.id,
          category_id: matchedCat ?? fallbackCat,
          type: r.type,
          amount: r.amount,
          currency,
          transaction_date: r.transactionDate,
          description: r.description,
          notes: r.notes,
          source: 'import' as const,
          import_batch_id: batch.id,
          import_fingerprint: input.skipDuplicates ? r.fingerprint : null,
        };
      });

      const { data: inserted, error: insErr } = await ctx.supabase
        .from('transactions')
        .insert(payload)
        .select('id');
      if (insErr) throw insErr;
      actuallyInserted += inserted?.length ?? 0;
    }

    if (actuallyInserted !== rowsToInsert.length) {
      await ctx.supabase
        .from('import_batches')
        .update({ imported_count: actuallyInserted })
        .eq('id', batch.id);
    }

    await ctx.supabase.from('import_previews').delete().eq('id', preview.id);

    return {
      batchId: batch.id,
      importedCount: actuallyInserted,
      skippedCount: mapped.duplicateCount,
      errorCount: mapped.errors.length,
    };
  },
});

export const undoImportBatchAction = defineAction({
  name: 'finance.undoImportBatch',
  schema: undoImportBatchSchema,
  rateLimit: { bucket: 'finance.import_commit', max: 10, windowSec: 60 },
  revalidatePaths: [...FINANCE_BASE_PATHS, '/finance/import'],
  handler: async ({ input, ctx }) => {
    const { data, error } = await ctx.supabase.rpc('delete_import_batch', {
      p_batch_id: input.batchId,
    });
    if (error) throw error;
    return { deletedCount: data ?? 0 };
  },
});
