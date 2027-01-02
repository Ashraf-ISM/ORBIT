import Decimal from 'decimal.js';
import { z } from 'zod';
import { isValidLocalDate } from '@/lib/dates';
import { isValidCurrencyCode, isValidDecimalString, normalizeDecimal } from '@/lib/money';

export const ACCOUNT_TYPES = [
  'savings',
  'current',
  'cash',
  'wallet',
  'credit_card',
  'other',
] as const;

export const CASHFLOW_KINDS = ['expense', 'income'] as const;

export const PAYMENT_METHODS = [
  'upi',
  'debit_card',
  'credit_card',
  'net_banking',
  'cash',
  'wallet',
  'cheque',
  'other',
] as const;

export const RECURRENCE_FREQS = ['daily', 'weekly', 'monthly', 'yearly'] as const;

export const CHART_COLORS = [
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'chart-6',
] as const;

export const COMMON_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY'] as const;

const uuidSchema = z.string().uuid('Invalid identifier.');

export const localDateSchema = z
  .string()
  .trim()
  .refine((v) => isValidLocalDate(v), 'Enter a valid date (YYYY-MM-DD).');

export const currencySchema = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .refine((v) => isValidCurrencyCode(v), 'Use a 3-letter ISO currency code (e.g. INR, USD).');

export const positiveMoneySchema = z
  .string()
  .trim()
  .refine((v) => isValidDecimalString(v, { positiveOnly: true }), 'Enter a positive amount (up to 4 decimals).')
  .transform((v) => normalizeDecimal(v, 4));

export const nonNegMoneySchema = z
  .string()
  .trim()
  .refine(
    (v) => isValidDecimalString(v) && new Decimal(v).gte(0),
    'Enter a non-negative amount (up to 4 decimals).',
  )
  .transform((v) => normalizeDecimal(v, 4));

export const signedMoneySchema = z
  .string()
  .trim()
  .refine((v) => isValidDecimalString(v), 'Enter a valid monetary amount (up to 4 decimals).')
  .transform((v) => normalizeDecimal(v, 4));

export const tagsSchema = z
  .array(
    z
      .string()
      .trim()
      .min(1)
      .max(32)
      .transform((t) => t.toLowerCase()),
  )
  .max(15, 'Maximum 15 tags allowed.')
  .transform((arr) => [...new Set(arr)]);

// ---------------------------------------------------------------------------
// Accounts (FIN-01)
// ---------------------------------------------------------------------------
export const createAccountSchema = z
  .object({
    name: z.string().trim().min(1, 'Account name is required.').max(80),
    type: z.enum(ACCOUNT_TYPES),
    currency: currencySchema.default('INR'),
    openingBalance: signedMoneySchema.default('0.0000'),
    openingBalanceDate: localDateSchema,
    institution: z.string().trim().max(80).optional().nullable(),
    creditLimit: positiveMoneySchema.optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (!isValidDecimalString(val.openingBalance, { currency: val.currency })) {
      ctx.addIssue({
        code: 'custom',
        path: ['openingBalance'],
        message: `Amount exceeds decimal precision for ${val.currency}.`,
      });
    }
    if (val.creditLimit && val.type !== 'credit_card') {
      ctx.addIssue({
        code: 'custom',
        path: ['creditLimit'],
        message: 'Credit limit is only supported for credit card accounts.',
      });
    }
  });

export const updateAccountSchema = z
  .object({
    id: uuidSchema,
    name: z.string().trim().min(1, 'Account name is required.').max(80),
    type: z.enum(ACCOUNT_TYPES),
    currency: currencySchema,
    openingBalance: signedMoneySchema,
    openingBalanceDate: localDateSchema,
    institution: z.string().trim().max(80).optional().nullable(),
    creditLimit: positiveMoneySchema.optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.creditLimit && val.type !== 'credit_card') {
      ctx.addIssue({
        code: 'custom',
        path: ['creditLimit'],
        message: 'Credit limit is only supported for credit card accounts.',
      });
    }
  });

export const archiveAccountSchema = z.object({
  id: uuidSchema,
  isActive: z.boolean(),
});

export const deleteAccountSchema = z.object({
  id: uuidSchema,
});

// ---------------------------------------------------------------------------
// Categories (FIN-05)
// ---------------------------------------------------------------------------
export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Category name is required.').max(40),
  kind: z.enum(CASHFLOW_KINDS),
  icon: z.string().trim().min(1).max(40).default('tag'),
  color: z.enum(CHART_COLORS).default('chart-1'),
  isDebtRepayment: z.boolean().default(false),
});

export const updateCategorySchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, 'Category name is required.').max(40),
  icon: z.string().trim().min(1).max(40).default('tag'),
  color: z.enum(CHART_COLORS).default('chart-1'),
  isDebtRepayment: z.boolean().default(false),
});

export const archiveCategorySchema = z.object({
  id: uuidSchema,
  archive: z.boolean(),
});

export const deleteCategorySchema = z.object({
  id: uuidSchema,
});

// ---------------------------------------------------------------------------
// Transactions & Bulk Operations (FIN-02, FIN-03, FIN-14)
// ---------------------------------------------------------------------------
export const createTransactionSchema = z.object({
  accountId: uuidSchema,
  categoryId: uuidSchema.optional().nullable(),
  type: z.enum(CASHFLOW_KINDS),
  amount: positiveMoneySchema,
  transactionDate: localDateSchema,
  paymentMethod: z.enum(PAYMENT_METHODS).optional().nullable(),
  description: z.string().trim().max(200).default(''),
  notes: z.string().trim().max(2000).default(''),
  tags: tagsSchema.default([]),
  clientId: uuidSchema.optional().nullable(),
});

export const updateTransactionSchema = z.object({
  id: uuidSchema,
  accountId: uuidSchema,
  categoryId: uuidSchema.optional().nullable(),
  type: z.enum(CASHFLOW_KINDS),
  amount: positiveMoneySchema,
  transactionDate: localDateSchema,
  paymentMethod: z.enum(PAYMENT_METHODS).optional().nullable(),
  description: z.string().trim().max(200).default(''),
  notes: z.string().trim().max(2000).default(''),
  tags: tagsSchema.default([]),
});

export const deleteTransactionSchema = z.object({
  id: uuidSchema,
});

export const duplicateTransactionSchema = z.object({
  id: uuidSchema,
  transactionDate: localDateSchema,
});

export const bulkDeleteTransactionsSchema = z.object({
  ids: z.array(uuidSchema).min(1, 'Select at least one transaction.').max(500, 'Maximum 500 transactions per batch.'),
});

export const bulkRecategorizeTransactionsSchema = z.object({
  ids: z.array(uuidSchema).min(1, 'Select at least one transaction.').max(500, 'Maximum 500 transactions per batch.'),
  categoryId: uuidSchema.nullable(),
});

// ---------------------------------------------------------------------------
// Transfers (FIN-04)
// ---------------------------------------------------------------------------
export const createTransferSchema = z
  .object({
    fromAccountId: uuidSchema,
    toAccountId: uuidSchema,
    fromAmount: positiveMoneySchema,
    toAmount: positiveMoneySchema.optional().nullable(),
    transferDate: localDateSchema,
    description: z.string().trim().max(200).default(''),
    notes: z.string().trim().max(2000).default(''),
    clientId: uuidSchema.optional().nullable(),
  })
  .refine((v) => v.fromAccountId !== v.toAccountId, {
    path: ['toAccountId'],
    message: 'Destination account must differ from source account.',
  });

export const updateTransferSchema = z
  .object({
    id: uuidSchema,
    fromAccountId: uuidSchema,
    toAccountId: uuidSchema,
    fromAmount: positiveMoneySchema,
    toAmount: positiveMoneySchema.optional().nullable(),
    transferDate: localDateSchema,
    description: z.string().trim().max(200).default(''),
    notes: z.string().trim().max(2000).default(''),
  })
  .refine((v) => v.fromAccountId !== v.toAccountId, {
    path: ['toAccountId'],
    message: 'Destination account must differ from source account.',
  });

export const deleteTransferSchema = z.object({
  id: uuidSchema,
});

// ---------------------------------------------------------------------------
// Recurring Transaction Rules (FIN-06)
// ---------------------------------------------------------------------------
export const createRecurringRuleSchema = z
  .object({
    accountId: uuidSchema,
    categoryId: uuidSchema.optional().nullable(),
    type: z.enum(CASHFLOW_KINDS),
    amount: positiveMoneySchema,
    description: z.string().trim().min(1, 'Description is required.').max(200),
    paymentMethod: z.enum(PAYMENT_METHODS).optional().nullable(),
    freq: z.enum(RECURRENCE_FREQS).default('monthly'),
    interval: z.number().int().min(1).max(365).default(1),
    byMonthDay: z.number().int().min(1).max(31).optional().nullable(),
    startDate: localDateSchema,
    endDate: localDateSchema.optional().nullable(),
    autoPost: z.boolean().default(false),
  })
  .refine((v) => !v.endDate || v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'End date cannot precede start date.',
  });

export const updateRecurringRuleSchema = z
  .object({
    id: uuidSchema,
    accountId: uuidSchema,
    categoryId: uuidSchema.optional().nullable(),
    type: z.enum(CASHFLOW_KINDS),
    amount: positiveMoneySchema,
    description: z.string().trim().min(1, 'Description is required.').max(200),
    paymentMethod: z.enum(PAYMENT_METHODS).optional().nullable(),
    freq: z.enum(RECURRENCE_FREQS),
    interval: z.number().int().min(1).max(365),
    byMonthDay: z.number().int().min(1).max(31).optional().nullable(),
    nextOccurrenceDate: localDateSchema,
    endDate: localDateSchema.optional().nullable(),
    autoPost: z.boolean(),
  });

export const toggleRecurringRuleSchema = z.object({
  id: uuidSchema,
  isActive: z.boolean(),
});

export const deleteRecurringRuleSchema = z.object({
  id: uuidSchema,
});

export const recurringOccurrenceSchema = z.object({
  id: uuidSchema,
});

// ---------------------------------------------------------------------------
// Budgets (FIN-07)
// ---------------------------------------------------------------------------
export const createBudgetSchema = z
  .object({
    name: z.string().trim().min(1, 'Budget name is required.').max(80),
    periodType: z.enum(['monthly', 'custom']).default('monthly'),
    startDate: localDateSchema,
    endDate: localDateSchema,
    currency: currencySchema.default('INR'),
    warningThresholdPct: z.number().int().min(1).max(100).default(80),
    notes: z.string().trim().max(2000).default(''),
    lines: z
      .array(
        z.object({
          categoryId: uuidSchema,
          limitAmount: positiveMoneySchema,
        }),
      )
      .max(60)
      .default([]),
  })
  .refine((v) => v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'End date must be on or after start date.',
  });

export const updateBudgetSchema = z
  .object({
    id: uuidSchema,
    name: z.string().trim().min(1, 'Budget name is required.').max(80),
    startDate: localDateSchema,
    endDate: localDateSchema,
    warningThresholdPct: z.number().int().min(1).max(100),
    notes: z.string().trim().max(2000).default(''),
  })
  .refine((v) => v.endDate >= v.startDate, {
    path: ['endDate'],
    message: 'End date must be on or after start date.',
  });

export const deleteBudgetSchema = z.object({
  id: uuidSchema,
});

export const copyBudgetNextMonthSchema = z.object({
  budgetId: uuidSchema,
});

export const upsertBudgetLineSchema = z.object({
  budgetId: uuidSchema,
  categoryId: uuidSchema,
  limitAmount: positiveMoneySchema,
});

export const deleteBudgetLineSchema = z.object({
  lineId: uuidSchema,
  budgetId: uuidSchema,
});

// ---------------------------------------------------------------------------
// Savings Goals (FIN-08)
// ---------------------------------------------------------------------------
export const createSavingsGoalSchema = z.object({
  name: z.string().trim().min(1, 'Goal name is required.').max(80),
  targetAmount: positiveMoneySchema,
  currency: currencySchema.default('INR'),
  targetDate: localDateSchema.optional().nullable(),
  linkedAccountId: uuidSchema.optional().nullable(),
  notes: z.string().trim().max(2000).default(''),
});

export const updateSavingsGoalSchema = z.object({
  id: uuidSchema,
  name: z.string().trim().min(1, 'Goal name is required.').max(80),
  targetAmount: positiveMoneySchema,
  targetDate: localDateSchema.optional().nullable(),
  linkedAccountId: uuidSchema.optional().nullable(),
  notes: z.string().trim().max(2000).default(''),
});

export const completeSavingsGoalSchema = z.object({
  id: uuidSchema,
  status: z.enum(['active', 'completed', 'archived']),
});

export const deleteSavingsGoalSchema = z.object({
  id: uuidSchema,
});

export const addSavingsContributionSchema = z.object({
  goalId: uuidSchema,
  direction: z.enum(['deposit', 'withdraw']).default('deposit'),
  amount: positiveMoneySchema,
  contributionDate: localDateSchema,
  note: z.string().trim().max(500).default(''),
});

export const deleteSavingsContributionSchema = z.object({
  id: uuidSchema,
  goalId: uuidSchema,
});

// ---------------------------------------------------------------------------
// Loans & Liabilities (FIN-09)
// ---------------------------------------------------------------------------
export const createLoanSchema = z
  .object({
    name: z.string().trim().min(1, 'Loan name is required.').max(80),
    lender: z.string().trim().min(1, 'Lender is required.').max(80),
    currency: currencySchema.default('INR'),
    principalAmount: positiveMoneySchema,
    openingOutstanding: nonNegMoneySchema,
    trackingStartDate: localDateSchema,
    interestRateAnnualPct: nonNegMoneySchema.default('0.0000'),
    emiAmount: positiveMoneySchema.optional().nullable(),
    startDate: localDateSchema,
    tenureMonths: z.number().int().min(1).max(600),
    nextDueDate: localDateSchema.optional().nullable(),
    notes: z.string().trim().max(2000).default(''),
  })
  .superRefine((v, ctx) => {
    if (new Decimal(v.openingOutstanding).gt(v.principalAmount)) {
      ctx.addIssue({
        code: 'custom',
        path: ['openingOutstanding'],
        message: 'Opening outstanding balance cannot exceed original principal.',
      });
    }
    if (new Decimal(v.interestRateAnnualPct).gt(100)) {
      ctx.addIssue({
        code: 'custom',
        path: ['interestRateAnnualPct'],
        message: 'Annual interest rate cannot exceed 100%.',
      });
    }
  });

export const updateLoanSchema = z
  .object({
    id: uuidSchema,
    name: z.string().trim().min(1, 'Loan name is required.').max(80),
    lender: z.string().trim().min(1, 'Lender is required.').max(80),
    interestRateAnnualPct: nonNegMoneySchema,
    emiAmount: positiveMoneySchema.optional().nullable(),
    tenureMonths: z.number().int().min(1).max(600),
    nextDueDate: localDateSchema.optional().nullable(),
    notes: z.string().trim().max(2000).default(''),
  })
  .refine((v) => new Decimal(v.interestRateAnnualPct).lte(100), {
    path: ['interestRateAnnualPct'],
    message: 'Annual interest rate cannot exceed 100%.',
  });

export const closeLoanSchema = z.object({
  id: uuidSchema,
  status: z.enum(['active', 'closed']),
});

export const deleteLoanSchema = z.object({
  id: uuidSchema,
});

export const recordLoanPaymentSchema = z
  .object({
    loanId: uuidSchema,
    paymentDate: localDateSchema,
    principalComponent: nonNegMoneySchema,
    interestComponent: nonNegMoneySchema,
    feesComponent: nonNegMoneySchema.default('0.0000'),
    note: z.string().trim().max(500).default(''),
    nextDueDate: localDateSchema.optional().nullable(),
    createLinkedTransaction: z.boolean().default(false),
    txAccountId: uuidSchema.optional().nullable(),
    txCategoryId: uuidSchema.optional().nullable(),
  })
  .superRefine((v, ctx) => {
    const total = new Decimal(v.principalComponent)
      .plus(v.interestComponent)
      .plus(v.feesComponent);
    if (total.lte(0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['principalComponent'],
        message: 'Total payment (principal + interest + fees) must be positive.',
      });
    }
    if (v.createLinkedTransaction && !v.txAccountId) {
      ctx.addIssue({
        code: 'custom',
        path: ['txAccountId'],
        message: 'Select a same-currency account to record the linked expense transaction.',
      });
    }
  });

export const deleteLoanPaymentSchema = z.object({
  id: uuidSchema,
  loanId: uuidSchema,
});

// ---------------------------------------------------------------------------
// CSV Import (FIN-12)
// ---------------------------------------------------------------------------
export const commitCsvImportSchema = z.object({
  previewId: uuidSchema,
  accountId: uuidSchema,
  mode: z.enum(['single_amount', 'debit_credit']),
  dateColumn: z.number().int().min(0),
  descriptionColumn: z.number().int().min(0),
  amountColumn: z.number().int().min(0).optional().nullable(),
  typeColumn: z.number().int().min(0).optional().nullable(),
  withdrawalColumn: z.number().int().min(0).optional().nullable(),
  depositColumn: z.number().int().min(0).optional().nullable(),
  categoryColumn: z.number().int().min(0).optional().nullable(),
  notesColumn: z.number().int().min(0).optional().nullable(),
  dateFormat: z.enum(['auto', 'YYYY-MM-DD', 'DD/MM/YYYY', 'DD-MM-YYYY', 'MM/DD/YYYY']).default('auto'),
  defaultType: z.enum(CASHFLOW_KINDS).default('expense'),
  defaultExpenseCategoryId: uuidSchema.optional().nullable(),
  defaultIncomeCategoryId: uuidSchema.optional().nullable(),
  skipDuplicates: z.boolean().default(true),
});

export const undoImportBatchSchema = z.object({
  batchId: uuidSchema,
});

// ---------------------------------------------------------------------------
// People & Family Money (0015)
// ---------------------------------------------------------------------------
export const PERSON_RELATIONSHIP_VALUES = [
  'family',
  'friend',
  'colleague',
  'landlord',
  'other',
] as const;

export const PEOPLE_MONEY_KIND_VALUES = [
  'given',
  'received',
  'lent',
  'borrowed',
  'repaid_to_me',
  'repaid_by_me',
] as const;

export const PEOPLE_MONEY_PURPOSE_VALUES = [
  'household',
  'groceries',
  'rent',
  'education',
  'medical',
  'allowance',
  'festival_gift',
  'emergency',
  'travel',
  'business',
  'bills',
  'other',
] as const;

export const createPersonSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(80, 'Keep the name under 80 characters.'),
  relationship: z.enum(PERSON_RELATIONSHIP_VALUES).default('family'),
  relationLabel: z.string().trim().max(40, 'Keep the label under 40 characters.').default(''),
  notes: z.string().trim().max(500).default(''),
});

export const updatePersonSchema = createPersonSchema.extend({
  id: uuidSchema,
  isArchived: z.boolean().default(false),
});

export const deletePersonSchema = z.object({
  id: uuidSchema,
});

export const createPeopleMoneyEntrySchema = z
  .object({
    personId: uuidSchema,
    kind: z.enum(PEOPLE_MONEY_KIND_VALUES),
    amount: positiveMoneySchema,
    currency: currencySchema.default('INR'),
    entryDate: localDateSchema,
    purpose: z.enum(PEOPLE_MONEY_PURPOSE_VALUES).default('other'),
    description: z.string().trim().max(200, 'Keep the note under 200 characters.').default(''),
    paymentMethod: z.enum(PAYMENT_METHODS).optional().nullable(),
    dueDate: localDateSchema.optional().nullable(),
    recordInLedger: z.boolean().default(false),
    accountId: uuidSchema.optional().nullable(),
    categoryId: uuidSchema.optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (!isValidDecimalString(val.amount, { currency: val.currency })) {
      ctx.addIssue({
        code: 'custom',
        path: ['amount'],
        message: `Amount exceeds decimal precision for ${val.currency}.`,
      });
    }
    if (val.dueDate && val.kind !== 'lent' && val.kind !== 'borrowed') {
      ctx.addIssue({
        code: 'custom',
        path: ['dueDate'],
        message: 'A return date only applies to money lent or borrowed.',
      });
    }
    if (val.dueDate && val.dueDate < val.entryDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['dueDate'],
        message: 'Return date cannot be before the entry date.',
      });
    }
    if (val.recordInLedger) {
      if (val.kind !== 'given' && val.kind !== 'received') {
        ctx.addIssue({
          code: 'custom',
          path: ['recordInLedger'],
          message: 'Only money given or received can be recorded as expense/income.',
        });
      }
      if (!val.accountId) {
        ctx.addIssue({
          code: 'custom',
          path: ['accountId'],
          message: 'Choose the account the money moved from/to.',
        });
      }
    }
  });

export const deletePeopleMoneyEntrySchema = z.object({
  id: uuidSchema,
  alsoDeleteLedgerTransaction: z.boolean().default(true),
});
