import Decimal from 'decimal.js';
import type { DecimalString } from '@/lib/money';
import type {
  PaymentMethod,
  PeopleMoneyKind,
  PeopleMoneyPurpose,
  PersonRelationship,
} from '@/types/database';

/**
 * Pure People & Family Money domain (0015). All monetary arithmetic uses Decimal (D-003);
 * amounts are always positive and direction is derived from `kind` (D-005).
 * Balances are grouped strictly per currency (D-007 — never sum mixed currencies).
 */

export const PEOPLE_MONEY_KINDS = [
  'given',
  'received',
  'lent',
  'borrowed',
  'repaid_to_me',
  'repaid_by_me',
] as const satisfies readonly PeopleMoneyKind[];

export const PEOPLE_MONEY_PURPOSES = [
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
] as const satisfies readonly PeopleMoneyPurpose[];

export const PERSON_RELATIONSHIPS = [
  'family',
  'friend',
  'colleague',
  'landlord',
  'other',
] as const satisfies readonly PersonRelationship[];

export interface PeopleKindMeta {
  label: string;
  shortLabel: string;
  description: string;
  /** Cash direction from YOUR point of view. */
  flow: 'out' | 'in';
  /** Whether this kind may be mirrored into the account ledger as income/expense. */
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

export const PERSON_RELATIONSHIP_LABELS: Record<PersonRelationship, string> = {
  family: 'Family',
  friend: 'Friend',
  colleague: 'Colleague',
  landlord: 'Landlord',
  other: 'Other',
};

export interface PeopleMoneyEntryInput {
  id: string;
  personId: string;
  kind: PeopleMoneyKind;
  amount: DecimalString;
  currency: string;
  entryDate: string; // YYYY-MM-DD
  purpose: PeopleMoneyPurpose;
  description?: string;
  paymentMethod?: PaymentMethod | null;
  dueDate?: string | null;
}

export interface PersonCurrencyBalance {
  currency: string;
  given: DecimalString;
  received: DecimalString;
  lent: DecimalString;
  borrowed: DecimalString;
  repaidToMe: DecimalString;
  repaidByMe: DecimalString;
  /** Outstanding amount this person still owes you (never negative). */
  theyOweYou: DecimalString;
  /** Outstanding amount you still owe this person (never negative). */
  youOweThem: DecimalString;
  /** theyOweYou - youOweThem (positive => net receivable). */
  netReceivable: DecimalString;
  totalOut: DecimalString;
  totalIn: DecimalString;
  entryCount: number;
  lastEntryDate: string | null;
  overdueLoanCount: number;
}

interface MutableBucket {
  given: Decimal;
  received: Decimal;
  lent: Decimal;
  borrowed: Decimal;
  repaidToMe: Decimal;
  repaidByMe: Decimal;
  count: number;
  last: string | null;
  overdue: number;
}

function emptyBucket(): MutableBucket {
  return {
    given: new Decimal(0),
    received: new Decimal(0),
    lent: new Decimal(0),
    borrowed: new Decimal(0),
    repaidToMe: new Decimal(0),
    repaidByMe: new Decimal(0),
    count: 0,
    last: null,
    overdue: 0,
  };
}

function addToBucket(bucket: MutableBucket, entry: PeopleMoneyEntryInput, todayLocal?: string) {
  const amt = new Decimal(entry.amount);
  switch (entry.kind) {
    case 'given':
      bucket.given = bucket.given.plus(amt);
      break;
    case 'received':
      bucket.received = bucket.received.plus(amt);
      break;
    case 'lent':
      bucket.lent = bucket.lent.plus(amt);
      break;
    case 'borrowed':
      bucket.borrowed = bucket.borrowed.plus(amt);
      break;
    case 'repaid_to_me':
      bucket.repaidToMe = bucket.repaidToMe.plus(amt);
      break;
    case 'repaid_by_me':
      bucket.repaidByMe = bucket.repaidByMe.plus(amt);
      break;
  }
  bucket.count += 1;
  if (!bucket.last || entry.entryDate > bucket.last) bucket.last = entry.entryDate;
  if (
    todayLocal &&
    (entry.kind === 'lent' || entry.kind === 'borrowed') &&
    entry.dueDate &&
    entry.dueDate < todayLocal
  ) {
    bucket.overdue += 1;
  }
}

function finalizeBucket(currency: string, b: MutableBucket): PersonCurrencyBalance {
  const theyOwe = Decimal.max(b.lent.minus(b.repaidToMe), 0);
  const youOwe = Decimal.max(b.borrowed.minus(b.repaidByMe), 0);
  // Overdue only counts while the corresponding side still has an outstanding balance.
  const overdue = theyOwe.gt(0) || youOwe.gt(0) ? b.overdue : 0;
  return {
    currency,
    given: b.given.toFixed(4),
    received: b.received.toFixed(4),
    lent: b.lent.toFixed(4),
    borrowed: b.borrowed.toFixed(4),
    repaidToMe: b.repaidToMe.toFixed(4),
    repaidByMe: b.repaidByMe.toFixed(4),
    theyOweYou: theyOwe.toFixed(4),
    youOweThem: youOwe.toFixed(4),
    netReceivable: theyOwe.minus(youOwe).toFixed(4),
    totalOut: b.given.plus(b.lent).plus(b.repaidByMe).toFixed(4),
    totalIn: b.received.plus(b.borrowed).plus(b.repaidToMe).toFixed(4),
    entryCount: b.count,
    lastEntryDate: b.last,
    overdueLoanCount: overdue,
  };
}

/**
 * Computes lifetime balances per person, per currency.
 * Returns Map<personId, PersonCurrencyBalance[]> (currencies sorted alphabetically).
 */
export function computePersonBalances(
  entries: readonly PeopleMoneyEntryInput[],
  todayLocal?: string,
): Map<string, PersonCurrencyBalance[]> {
  const byPerson = new Map<string, Map<string, MutableBucket>>();
  for (const e of entries) {
    const currency = e.currency.trim().toUpperCase();
    const perCurrency = byPerson.get(e.personId) ?? new Map<string, MutableBucket>();
    const bucket = perCurrency.get(currency) ?? emptyBucket();
    addToBucket(bucket, e, todayLocal);
    perCurrency.set(currency, bucket);
    byPerson.set(e.personId, perCurrency);
  }

  const out = new Map<string, PersonCurrencyBalance[]>();
  for (const [personId, perCurrency] of byPerson) {
    const list = [...perCurrency.keys()]
      .sort()
      .map((curr) => finalizeBucket(curr, perCurrency.get(curr)!));
    out.set(personId, list);
  }
  return out;
}

export interface PeopleOverallTotals {
  currency: string;
  totalGiven: DecimalString;
  totalReceived: DecimalString;
  totalTheyOweYou: DecimalString;
  totalYouOweThem: DecimalString;
}

/** Aggregates outstanding receivables/payables across all people for one currency. */
export function computeOverallTotals(
  balances: Map<string, PersonCurrencyBalance[]>,
  currency: string,
): PeopleOverallTotals {
  const target = currency.trim().toUpperCase();
  let given = new Decimal(0);
  let received = new Decimal(0);
  let owedToYou = new Decimal(0);
  let youOwe = new Decimal(0);
  for (const list of balances.values()) {
    const b = list.find((x) => x.currency === target);
    if (!b) continue;
    given = given.plus(b.given);
    received = received.plus(b.received);
    owedToYou = owedToYou.plus(b.theyOweYou);
    youOwe = youOwe.plus(b.youOweThem);
  }
  return {
    currency: target,
    totalGiven: given.toFixed(4),
    totalReceived: received.toFixed(4),
    totalTheyOweYou: owedToYou.toFixed(4),
    totalYouOweThem: youOwe.toFixed(4),
  };
}

export interface BreakdownRow<K extends string = string> {
  key: K;
  amount: DecimalString;
  count: number;
  pct: number;
}

export interface PeopleMonthSummary {
  currency: string;
  month: string; // YYYY-MM
  totalOut: DecimalString;
  totalIn: DecimalString;
  givenTotal: DecimalString;
  lentTotal: DecimalString;
  entryCount: number;
  byKind: BreakdownRow<PeopleMoneyKind>[];
  /** Money that left your pocket (given + lent + repaid_by_me) grouped by purpose. */
  outByPurpose: BreakdownRow<PeopleMoneyPurpose>[];
  /** Money that left your pocket grouped by person. */
  outByPerson: BreakdownRow[];
}

function toBreakdown<K extends string>(map: Map<K, { amt: Decimal; count: number }>, total: Decimal) {
  return [...map.entries()]
    .map(([key, v]) => ({
      key,
      amount: v.amt.toFixed(4),
      count: v.count,
      pct: total.gt(0) ? Math.round(v.amt.div(total).times(100).toNumber()) : 0,
    }))
    .sort((a, b) => new Decimal(b.amount).comparedTo(new Decimal(a.amount)));
}

/** Summarizes people-money activity within a calendar month (YYYY-MM) for one currency. */
export function summarizePeopleMonth(
  entries: readonly PeopleMoneyEntryInput[],
  month: string,
  currency: string,
): PeopleMonthSummary {
  const target = currency.trim().toUpperCase();
  const inMonth = entries.filter(
    (e) => e.entryDate.startsWith(`${month}-`) && e.currency.trim().toUpperCase() === target,
  );

  let out = new Decimal(0);
  let inflow = new Decimal(0);
  let given = new Decimal(0);
  let lent = new Decimal(0);
  const byKind = new Map<PeopleMoneyKind, { amt: Decimal; count: number }>();
  const byPurpose = new Map<PeopleMoneyPurpose, { amt: Decimal; count: number }>();
  const byPerson = new Map<string, { amt: Decimal; count: number }>();

  for (const e of inMonth) {
    const amt = new Decimal(e.amount);
    const k = byKind.get(e.kind) ?? { amt: new Decimal(0), count: 0 };
    byKind.set(e.kind, { amt: k.amt.plus(amt), count: k.count + 1 });

    if (PEOPLE_KIND_META[e.kind].flow === 'out') {
      out = out.plus(amt);
      const p = byPurpose.get(e.purpose) ?? { amt: new Decimal(0), count: 0 };
      byPurpose.set(e.purpose, { amt: p.amt.plus(amt), count: p.count + 1 });
      const per = byPerson.get(e.personId) ?? { amt: new Decimal(0), count: 0 };
      byPerson.set(e.personId, { amt: per.amt.plus(amt), count: per.count + 1 });
    } else {
      inflow = inflow.plus(amt);
    }
    if (e.kind === 'given') given = given.plus(amt);
    if (e.kind === 'lent') lent = lent.plus(amt);
  }

  const kindTotal = out.plus(inflow);
  return {
    currency: target,
    month,
    totalOut: out.toFixed(4),
    totalIn: inflow.toFixed(4),
    givenTotal: given.toFixed(4),
    lentTotal: lent.toFixed(4),
    entryCount: inMonth.length,
    byKind: toBreakdown(byKind, kindTotal),
    outByPurpose: toBreakdown(byPurpose, out),
    outByPerson: toBreakdown(byPerson, out),
  };
}
