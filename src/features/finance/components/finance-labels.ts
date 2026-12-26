import type { AccountType, PaymentMethod, RecurrenceFreq, TransactionSource } from '@/types/database';

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  savings: 'Savings Account',
  current: 'Current / Checking',
  cash: 'Cash',
  wallet: 'Digital Wallet',
  credit_card: 'Credit Card',
  other: 'Other',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  upi: 'UPI',
  debit_card: 'Debit Card',
  credit_card: 'Credit Card',
  net_banking: 'Net Banking',
  cash: 'Cash',
  wallet: 'Digital Wallet',
  cheque: 'Cheque',
  other: 'Other',
};

export const RECURRENCE_FREQ_LABELS: Record<RecurrenceFreq, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};

export const TRANSACTION_SOURCE_LABELS: Record<TransactionSource, string> = {
  manual: 'Manual',
  import: 'CSV Import',
  recurring: 'Recurring',
  ai: 'ORBIT AI',
};

export function chartColorVar(token: string): string {
  switch (token) {
    case 'chart-1':
      return 'var(--chart-1)';
    case 'chart-2':
      return 'var(--chart-2)';
    case 'chart-3':
      return 'var(--chart-3)';
    case 'chart-4':
      return 'var(--chart-4)';
    case 'chart-5':
      return 'var(--chart-5)';
    case 'chart-6':
      return 'var(--chart-6)';
    default:
      return 'var(--chart-1)';
  }
}
