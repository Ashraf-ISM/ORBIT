import type {
  AccountType,
  PaymentMethod,
  PeopleMoneyKind,
  PeopleMoneyPurpose,
  PersonRelationship,
  RecurrenceFreq,
  TransactionSource,
} from '@/types/database';

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  savings: 'Savings Account',
  current: 'Current / Checking',
  cash: 'Cash',
  wallet: 'Digital Wallet',
  credit_card: 'Credit Card',
  other: 'Other',
};

export const ACCOUNT_TYPE_LIST = Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[];
export const ACCOUNT_TYPES = ACCOUNT_TYPE_LIST;

export const COMMON_CURRENCY_LIST = [
  'INR',
  'USD',
  'EUR',
  'GBP',
  'AED',
  'SGD',
  'AUD',
  'CAD',
  'JPY',
] as const;
export const COMMON_CURRENCIES = COMMON_CURRENCY_LIST;

export const CHART_COLORS = [
  'chart-1',
  'chart-2',
  'chart-3',
  'chart-4',
  'chart-5',
  'chart-6',
] as const;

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

export const PAYMENT_METHOD_LIST = Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[];
export const PAYMENT_METHODS = PAYMENT_METHOD_LIST;

export const RECURRENCE_FREQ_LABELS: Record<RecurrenceFreq, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
};

export const RECURRENCE_FREQS = Object.keys(RECURRENCE_FREQ_LABELS) as RecurrenceFreq[];

export const TRANSACTION_SOURCE_LABELS: Record<TransactionSource, string> = {
  manual: 'Manual',
  import: 'CSV Import',
  recurring: 'Recurring',
  ai: 'ORBIT AI',
};

export interface PeopleKindMeta {
  label: string;
  shortLabel: string;
  description: string;
  flow: 'out' | 'in';
  ledgerPostable: boolean;
}

export const PEOPLE_KIND_META: Record<PeopleMoneyKind, PeopleKindMeta> = {
  given: {
    label: 'Gave / Sent',
    shortLabel: 'Given',
    description: 'Money you gave or sent with no expectation of getting it back (e.g. sent home).',
    flow: 'out',
    ledgerPostable: true,
  },
  received: {
    label: 'Received',
    shortLabel: 'Received',
    description: 'Money you received as support or a gift.',
    flow: 'in',
    ledgerPostable: true,
  },
  lent: {
    label: 'Lent (they owe me)',
    shortLabel: 'Lent',
    description: 'Money you lent and expect to get back.',
    flow: 'out',
    ledgerPostable: false,
  },
  borrowed: {
    label: 'Borrowed (I owe)',
    shortLabel: 'Borrowed',
    description: 'Money you borrowed and need to return.',
    flow: 'in',
    ledgerPostable: false,
  },
  repaid_to_me: {
    label: 'They repaid me',
    shortLabel: 'Repaid to me',
    description: 'A repayment you received against money you lent.',
    flow: 'in',
    ledgerPostable: false,
  },
  repaid_by_me: {
    label: 'I repaid them',
    shortLabel: 'Repaid by me',
    description: 'A repayment you made against money you borrowed.',
    flow: 'out',
    ledgerPostable: false,
  },
};

export const PEOPLE_MONEY_KINDS = Object.keys(PEOPLE_KIND_META) as PeopleMoneyKind[];

export const PEOPLE_PURPOSE_LABELS: Record<PeopleMoneyPurpose, string> = {
  household: 'Household / Home',
  groceries: 'Groceries',
  rent: 'Rent',
  education: 'Education / Fees',
  medical: 'Medical',
  allowance: 'Pocket money / Allowance',
  festival_gift: 'Festival / Gift',
  emergency: 'Emergency',
  travel: 'Travel',
  business: 'Business',
  bills: 'Bills & Recharge',
  other: 'Other',
};

export const PEOPLE_MONEY_PURPOSES = Object.keys(PEOPLE_PURPOSE_LABELS) as PeopleMoneyPurpose[];

export const PERSON_RELATIONSHIP_LABELS: Record<PersonRelationship, string> = {
  family: 'Family',
  friend: 'Friend',
  colleague: 'Colleague',
  landlord: 'Landlord',
  other: 'Other',
};

export const PERSON_RELATIONSHIPS = Object.keys(PERSON_RELATIONSHIP_LABELS) as PersonRelationship[];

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
