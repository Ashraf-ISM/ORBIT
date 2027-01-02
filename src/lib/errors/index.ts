export type ErrorCode =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'CONSENT_REQUIRED'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'FORBIDDEN'
  | 'PLAN_REQUIRED'
  | 'QUOTA_EXCEEDED'
  | 'RATE_LIMITED'
  | 'AI_UNAVAILABLE'
  | 'CONFIG_ERROR'
  | 'INTERNAL';

export interface ActionError {
  code: ErrorCode;
  message: string;
  fieldErrors?: Record<string, string[]>;
  requestId: string;
}

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ActionError };

export class OrbitError extends Error {
  readonly code: ErrorCode;
  readonly fieldErrors?: Record<string, string[]>;

  constructor(code: ErrorCode, message: string, fieldErrors?: Record<string, string[]>) {
    super(message);
    this.name = 'OrbitError';
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

interface PostgresLikeError {
  code?: string;
  message?: string;
}

export function mapDatabaseError(err: unknown): OrbitError {
  if (err instanceof OrbitError) return err;

  const pg = err as PostgresLikeError | null;
  const code = pg?.code;
  const message = pg?.message ?? '';

  if (code === '28000') {
    return new OrbitError('UNAUTHENTICATED', 'Please sign in to continue.');
  }
  if (code === '23505') {
    return new OrbitError('CONFLICT', 'A matching record already exists.');
  }
  if (code === '23503') {
    if (message.includes('transactions_account_fk') || message.includes('account_transfers')) {
      return new OrbitError(
        'CONFLICT',
        'This account is referenced by existing transactions or transfers. Archive it instead of deleting.',
      );
    }
    if (message.includes('transactions_category_fk')) {
      return new OrbitError(
        'VALIDATION',
        'The selected category does not match the entry type (expense vs income).',
        { categoryId: ['Pick an expense category for money given, income category for money received.'] },
      );
    }
    return new OrbitError('NOT_FOUND', 'The referenced item could not be found.');
  }
  if (code === '23514' || code === '22P02') {
    if (message.includes('transaction_before_account_opening_date')) {
      return new OrbitError(
        'VALIDATION',
        'Transaction date cannot be earlier than the account opening balance date.',
      );
    }
    if (message.includes('transfer_before_account_opening_date')) {
      return new OrbitError(
        'VALIDATION',
        'Transfer date cannot be earlier than either account’s opening balance date.',
      );
    }
    if (message.includes('opening_balance_date_after_existing_entries')) {
      return new OrbitError(
        'VALIDATION',
        'Opening balance date cannot move past existing transactions or transfers on this account.',
      );
    }
    if (message.includes('account_currency_immutable_when_referenced')) {
      return new OrbitError(
        'VALIDATION',
        'Account currency cannot be changed after transactions, transfers, rules, or linked goals exist.',
      );
    }
    if (message.includes('category_kind_immutable_when_referenced')) {
      return new OrbitError(
        'VALIDATION',
        'Category type cannot be changed once referenced by transactions, budgets, or recurring rules.',
      );
    }
    if (message.includes('savings_balance_cannot_be_negative')) {
      return new OrbitError(
        'VALIDATION',
        'Withdrawal exceeds the current saved balance on this goal.',
      );
    }
    if (message.includes('loan_principal_exceeds_outstanding')) {
      return new OrbitError(
        'VALIDATION',
        'Principal repayment cannot exceed the loan’s remaining outstanding balance.',
      );
    }
    if (message.includes('import_batch_undo_window_expired')) {
      return new OrbitError(
        'VALIDATION',
        'The 24-hour undo window for this import batch has expired.',
      );
    }
    if (message.includes('import_batch_already_undone')) {
      return new OrbitError('CONFLICT', 'This import batch has already been undone.');
    }
    if (message.includes('people_ledger_kind_not_postable')) {
      return new OrbitError(
        'VALIDATION',
        'Only money given or received can be recorded as an expense or income.',
        { recordInLedger: ['Loans and repayments are not income or expense.'] },
      );
    }
    if (message.includes('people_ledger_account_required')) {
      return new OrbitError('VALIDATION', 'Choose the account the money moved from or to.', {
        accountId: ['Account is required when recording in the ledger.'],
      });
    }
    if (message.includes('people_money_due_after_entry')) {
      return new OrbitError('VALIDATION', 'Return date cannot be before the entry date.', {
        dueDate: ['Return date must be on or after the entry date.'],
      });
    }
    return new OrbitError('VALIDATION', 'Please check the values you entered.');
  }
  if (code === '42501') {
    return new OrbitError('FORBIDDEN', 'You do not have permission to perform this action.');
  }
  if (code === 'P0001') {
    if (message.includes('quota_exceeded')) {
      return new OrbitError('QUOTA_EXCEEDED', 'You have reached the usage limit for your current plan.');
    }
    if (message.includes('plan_required')) {
      return new OrbitError('PLAN_REQUIRED', 'This feature requires an upgraded plan.');
    }
  }
  if (code === 'P0002') {
    return new OrbitError('NOT_FOUND', 'Record not found.');
  }

  return new OrbitError('INTERNAL', 'Something went wrong. Please try again.');
}
