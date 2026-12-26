import Decimal from 'decimal.js';
import { addDaysYmd } from '@/features/growth/domain/habits';
import type { CashflowKind, PaymentMethod } from '@/types/database';

/**
 * Pure natural-language transaction parser, relative date resolver, and
 * user-account/category entity matcher (AI-03, 10-ai-architecture.md §6 & §12).
 *
 * Uses Decimal arithmetic exclusively (zero floating-point math, D-003).
 */

export interface ParsedNlTransaction {
  type: CashflowKind;
  amount: string; // NUMERIC(19,4) DecimalString
  currency: string;
  date: string; // YYYY-MM-DD
  description: string;
  paymentMethod: PaymentMethod | null;
  categoryHint: string | null;
  accountHint: string | null;
  confidence: 'high' | 'medium' | 'low';
}

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0,
  sun: 0,
  monday: 1,
  mon: 1,
  tuesday: 2,
  tue: 2,
  tues: 2,
  wednesday: 3,
  wed: 3,
  thursday: 4,
  thu: 4,
  thurs: 4,
  friday: 5,
  fri: 5,
  saturday: 6,
  sat: 6,
};

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isValidYmd(y: number, m: number, d: number): boolean {
  if (y < 1970 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Resolves explicit or relative English / Hindi-English (Hinglish) dates
 * against the user's injected local today (`YYYY-MM-DD`).
 */
export function resolveRelativeDate(
  text: string,
  todayLocal: string,
): { date: string; matchedText: string | null } {
  const lower = text.toLowerCase();

  // 1. Explicit ISO YYYY-MM-DD
  const isoMatch = /\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/.exec(text);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidYmd(y, m, d)) {
      return { date: `${y}-${pad2(m)}-${pad2(d)}`, matchedText: isoMatch[0] };
    }
  }

  // 2. Indian DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /\b(0?[1-9]|[12]\d|3[01])[/-](0?[1-9]|1[0-2])[/-](20\d{2})\b/.exec(text);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (isValidYmd(y, m, d)) {
      return { date: `${y}-${pad2(m)}-${pad2(d)}`, matchedText: dmyMatch[0] };
    }
  }

  // 3. "15 mar" / "mar 15" / "15th march"
  const dayMonthMatch =
    /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i.exec(
      text,
    );
  if (dayMonthMatch) {
    const d = Number(dayMonthMatch[1]);
    const m = MONTH_MAP[dayMonthMatch[2]!.toLowerCase()] ?? 0;
    const y = Number(todayLocal.slice(0, 4));
    if (isValidYmd(y, m, d)) {
      return { date: `${y}-${pad2(m)}-${pad2(d)}`, matchedText: dayMonthMatch[0] };
    }
  }

  const monthDayMatch =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i.exec(
      text,
    );
  if (monthDayMatch) {
    const m = MONTH_MAP[monthDayMatch[1]!.toLowerCase()] ?? 0;
    const d = Number(monthDayMatch[2]);
    const y = Number(todayLocal.slice(0, 4));
    if (isValidYmd(y, m, d)) {
      return { date: `${y}-${pad2(m)}-${pad2(d)}`, matchedText: monthDayMatch[0] };
    }
  }

  // 4. Relative Hindi/English phrases
  const parsoMatch = /\b(day before yesterday|parso|parson)\b/i.exec(lower);
  if (parsoMatch) {
    return { date: addDaysYmd(todayLocal, -2), matchedText: parsoMatch[0] };
  }

  const daysAgoMatch = /\b(\d{1,2})\s+days?\s+ago\b/i.exec(lower);
  if (daysAgoMatch) {
    const n = Number(daysAgoMatch[1]);
    if (n >= 1 && n <= 90) {
      return { date: addDaysYmd(todayLocal, -n), matchedText: daysAgoMatch[0] };
    }
  }

  const yesterdayMatch = /\b(yesterday|yday|kal)\b/i.exec(lower);
  if (yesterdayMatch) {
    return { date: addDaysYmd(todayLocal, -1), matchedText: yesterdayMatch[0] };
  }

  const todayMatch = /\b(today|aaj|tonight|this morning|this evening)\b/i.exec(lower);
  if (todayMatch) {
    return { date: todayLocal, matchedText: todayMatch[0] };
  }

  const lastDowMatch =
    /\blast\s+(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/i.exec(
      lower,
    );
  if (lastDowMatch) {
    const targetDow = WEEKDAY_MAP[lastDowMatch[1]!.toLowerCase()];
    if (targetDow !== undefined) {
      const [y, m, d] = todayLocal.split('-').map(Number);
      const currentDow = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)).getUTCDay();
      let diff = (currentDow - targetDow + 7) % 7;
      if (diff === 0) diff = 7;
      return { date: addDaysYmd(todayLocal, -diff), matchedText: lastDowMatch[0] };
    }
  }

  return { date: todayLocal, matchedText: null };
}

const INCOME_KEYWORDS =
  /\b(salary|credited|received|income|freelance|bonus|dividend|interest earned|refund|cashback|stipend|payout|got paid|earned|client payment|mila|mili|aaya|aayi)\b/i;

const EXPENSE_OVERRIDE_KEYWORDS =
  /\b(paid|spent|bought|expense|cost|bill|charged|debited|ordered|kharch|kharcha|diya|diye|recharge|emi|rent)\b/i;

const PAYMENT_METHOD_RULES: ReadonlyArray<{ pattern: RegExp; method: PaymentMethod }> = [
  { pattern: /\b(upi|gpay|google pay|phonepe|paytm|bhim|cred upi)\b/i, method: 'upi' },
  { pattern: /\b(credit card|cc|amex|visa credit|mastercard credit)\b/i, method: 'credit_card' },
  { pattern: /\b(debit card|dc|atm card)\b/i, method: 'debit_card' },
  { pattern: /\b(card|swiped)\b/i, method: 'credit_card' },
  { pattern: /\b(cash|nakad)\b/i, method: 'cash' },
  { pattern: /\b(neft|imps|rtgs|net ?banking|bank transfer|wire)\b/i, method: 'net_banking' },
  { pattern: /\b(wallet|amazon pay|mobikwik|fastag)\b/i, method: 'wallet' },
  { pattern: /\b(cheque|check)\b/i, method: 'cheque' },
];

const CATEGORY_HINT_RULES: ReadonlyArray<{
  pattern: RegExp;
  category: string;
  kind: CashflowKind;
}> = [
  // Income hints
  { pattern: /\b(salary|payroll|paycheck|stipend)\b/i, category: 'Salary', kind: 'income' },
  {
    pattern: /\b(freelance|client|consulting|project fee|gig|invoice)\b/i,
    category: 'Freelance',
    kind: 'income',
  },
  {
    pattern: /\b(dividend|interest|mutual fund|stock profit|returns)\b/i,
    category: 'Investment',
    kind: 'income',
  },
  // Expense hints
  {
    pattern:
      /\b(food|grocer(?:y|ies)|swiggy|zomato|dinner|lunch|breakfast|coffee|chai|tea|snack|snacks|pizza|burger|restaurant|cafe|sabzi|kirana|blinkit|zepto|instamart|bigbasket|milk|bread|fruit|fruits|biryani|meal|tiffin|bakery|ice ?cream)\b/i,
    category: 'Food',
    kind: 'expense',
  },
  {
    pattern:
      /\b(petrol|diesel|fuel|uber|ola|rapido|auto|cab|taxi|metro|train|bus|flight|irctc|toll|parking|commute|rickshaw|fastag|ticket)\b/i,
    category: 'Transport',
    kind: 'expense',
  },
  {
    pattern: /\b(rent|house rent|pg rent|flat rent|maintenance|brokerage)\b/i,
    category: 'Rent',
    kind: 'expense',
  },
  {
    pattern:
      /\b(electric(?:ity)?|bijli|water bill|gas bill|cylinder|wifi|broadband|jio|airtel|vi |recharge|mobile bill|internet|dth|utility|utilities)\b/i,
    category: 'Utilities',
    kind: 'expense',
  },
  {
    pattern:
      /\b(amazon|flipkart|myntra|ajio|shopping|clothes|shoes|shirt|jeans|headphones|laptop|gadget|electronics|earbuds|watch|ikea|decathlon)\b/i,
    category: 'Shopping',
    kind: 'expense',
  },
  {
    pattern:
      /\b(doctor|hospital|clinic|medicine|medicines|pharmacy|dawai|apollo|1mg|pharmeasy|lab test|dentist|checkup|health|gym|supplement)\b/i,
    category: 'Healthcare',
    kind: 'expense',
  },
  {
    pattern:
      /\b(course|udemy|coursera|book|books|tuition|exam|fee|fees|college|certification|workshop|stationery|notebook)\b/i,
    category: 'Education',
    kind: 'expense',
  },
  {
    pattern:
      /\b(movie|movies|netflix|spotify|prime|hotstar|youtube|concert|game|gaming|bookmyshow|pvr|inox|outing|party|bowling|subscription)\b/i,
    category: 'Entertainment',
    kind: 'expense',
  },
  {
    pattern: /\b(emi|loan|repayment|installment)\b/i,
    category: 'Loan & EMI',
    kind: 'expense',
  },
];

function extractAmountAndCurrency(
  rawText: string,
  defaultCurrency: string,
): { amount: string; currency: string; matchedSpan: string } | null {
  // Remove explicit date spans first so numbers in dates (e.g. 2026-12-26 or 15/03/2026 or 15 Mar or "3 days ago") aren't misread as amounts.
  const scrubbed = rawText
    .replace(/\b20\d{2}-\d{2}-\d{2}\b/g, ' ')
    .replace(/\b\d{1,2}[/-]\d{1,2}[/-]20\d{2}\b/g, ' ')
    .replace(
      /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/gi,
      ' ',
    )
    .replace(
      /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?\b/gi,
      ' ',
    )
    .replace(/\b\d{1,2}\s+days?\s+ago\b/gi, ' ');

  // Match optional leading currency, numeric amount with commas/decimals, optional k/lakh suffix, optional trailing currency/slash-dash
  const patterns: readonly RegExp[] = [
    /(₹|rs\.?|inr|\$|usd|€|eur|£|gbp)\s*(\d[\d,]*(?:\.\d{1,4})?)\s*(k|thousand|lakh|lakhs|lac|l)?\s*(?:\/-)?/i,
    /\b(\d[\d,]*(?:\.\d{1,4})?)\s*(k|thousand|lakh|lakhs|lac|l)?\s*(?:\/-)?\s*(₹|rs\.?|inr|rupees?|bucks|usd|\$|eur|€|gbp|£)\b/i,
    /\b(\d[\d,]*(?:\.\d{1,4})?)\s*(k|thousand|lakh|lakhs|lac|l)\b/i,
    /\b(\d[\d,]*(?:\.\d{1,4})?)\s*\/-/,
    /\b(\d[\d,]*(?:\.\d{1,4})?)\b/,
  ];

  const mapCurrency = (token?: string): string => {
    if (!token) return defaultCurrency;
    const t = token.toLowerCase().replace(/\./g, '').trim();
    if (t === '₹' || t === 'rs' || t === 'inr' || t.startsWith('rupee')) return 'INR';
    if (t === '$' || t === 'usd') return 'USD';
    if (t === '€' || t === 'eur') return 'EUR';
    if (t === '£' || t === 'gbp') return 'GBP';
    return defaultCurrency;
  };

  for (let i = 0; i < patterns.length; i += 1) {
    const m = patterns[i]!.exec(scrubbed);
    if (!m) continue;

    let currencyToken: string | undefined;
    let numStr: string;
    let suffix: string | undefined;

    if (i === 0) {
      currencyToken = m[1];
      numStr = m[2]!;
      suffix = m[3];
    } else if (i === 1) {
      numStr = m[1]!;
      suffix = m[2];
      currencyToken = m[3];
    } else if (i === 2) {
      numStr = m[1]!;
      suffix = m[2];
    } else {
      numStr = m[1]!;
    }

    const cleanedNum = numStr.replace(/,/g, '');
    if (!/^\d+(?:\.\d{1,4})?$/.test(cleanedNum)) continue;

    let dec = new Decimal(cleanedNum);
    if (suffix) {
      const s = suffix.toLowerCase();
      if (s === 'k' || s === 'thousand') dec = dec.mul(1000);
      else if (s === 'l' || s === 'lac' || s === 'lakh' || s === 'lakhs') dec = dec.mul(100000);
    }

    if (dec.lte(0) || dec.gt('99999999999999')) continue;

    return {
      amount: dec.toFixed(4),
      currency: mapCurrency(currencyToken),
      matchedSpan: m[0],
    };
  }

  return null;
}

/**
 * Parses a natural-language transaction string (English or Indian Hinglish)
 * into a validated structured draft using pure deterministic Decimal math.
 */
export function parseNaturalLanguageTransaction(
  text: string,
  todayLocal: string,
  defaultCurrency = 'INR',
): ParsedNlTransaction | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const amountInfo = extractAmountAndCurrency(trimmed, defaultCurrency);
  if (!amountInfo) return null;

  const { date, matchedText: dateSpan } = resolveRelativeDate(trimmed, todayLocal);

  // Determine income vs expense
  const hasIncome = INCOME_KEYWORDS.test(trimmed);
  const hasExpenseOverride = EXPENSE_OVERRIDE_KEYWORDS.test(trimmed);
  const type: CashflowKind =
    hasIncome && !/\b(refunded to|paid salary|paid freelance)\b/i.test(trimmed)
      ? hasExpenseOverride && /\b(paid|spent|bought|bill|emi|rent)\b/i.test(trimmed)
        ? 'expense'
        : 'income'
      : 'expense';

  // Payment method
  let paymentMethod: PaymentMethod | null = null;
  for (const rule of PAYMENT_METHOD_RULES) {
    if (rule.pattern.test(trimmed)) {
      paymentMethod = rule.method;
      break;
    }
  }

  // Category hint (matching inferred type first)
  let categoryHint: string | null = null;
  for (const rule of CATEGORY_HINT_RULES) {
    if (rule.kind === type && rule.pattern.test(trimmed)) {
      categoryHint = rule.category;
      break;
    }
  }

  // Account hint ("from HDFC", "on SBI card", "in Cash wallet", "to Axis")
  let accountHint: string | null = null;
  const acctMatch =
    /\b(?:from|using|via|to|into|on)\s+([A-Za-z][A-Za-z0-9\s-]{1,24}?)(?=\s+(?:for|on|at|today|yesterday|kal|aaj|parso|account|card|wallet|bank)\b|$|[.,])/i.exec(
      trimmed,
    );
  if (acctMatch) {
    const candidate = acctMatch[1]!.trim();
    if (!/^(upi|cash|card|gpay|phonepe|paytm|netbanking|neft|imps|me|my)$/i.test(candidate)) {
      accountHint = candidate;
    }
  }

  // Build concise clean description by stripping boilerplate verbs, amount span, and date span
  let desc = trimmed;
  desc = desc.replace(amountInfo.matchedSpan, ' ');
  if (dateSpan) {
    desc = desc.replace(new RegExp(dateSpan.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ');
  }
  desc = desc
    .replace(
      /\b(add|log|record|create|enter|new|an?|the|expense|income|transaction|of|for|on|at|in|via|using|from|to|spent|paid|bought|received|got|credited|debited|ka|ki|ke|pe|mein|se|rs\.?|inr|rupees?)\b/gi,
      ' ',
    )
    .replace(/[₹$€£/-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (desc.length < 2) {
    desc = categoryHint ?? (type === 'income' ? 'Income entry' : 'Expense entry');
  } else {
    desc = desc.charAt(0).toUpperCase() + desc.slice(1);
    if (desc.length > 160) desc = desc.slice(0, 160).trim();
  }

  const confidence: 'high' | 'medium' | 'low' =
    categoryHint && desc.length >= 3 ? 'high' : desc.length >= 3 ? 'medium' : 'low';

  return {
    type,
    amount: amountInfo.amount,
    currency: amountInfo.currency,
    date,
    description: desc,
    paymentMethod,
    categoryHint,
    accountHint,
    confidence,
  };
}

export interface AccountLookupCandidate {
  id: string;
  name: string;
  currency: string;
  type: string;
  is_active: boolean;
}

export interface CategoryLookupCandidate {
  id: string;
  name: string;
  kind: CashflowKind;
}

export interface ResolvedTransactionEntities {
  accountId: string | null;
  accountName: string | null;
  accountCurrency: string | null;
  categoryId: string | null;
  categoryName: string | null;
  warnings: string[];
}

export function resolveTransactionEntities(params: {
  type: CashflowKind;
  currency: string;
  accountHint: string | null;
  categoryHint: string | null;
  defaultAccountId: string | null;
  accounts: readonly AccountLookupCandidate[];
  categories: readonly CategoryLookupCandidate[];
}): ResolvedTransactionEntities {
  const warnings: string[] = [];
  const activeAccounts = params.accounts.filter((a) => a.is_active);

  // Resolve account
  let chosenAccount: AccountLookupCandidate | null = null;
  if (params.accountHint) {
    const q = params.accountHint.toLowerCase();
    const matches = activeAccounts.filter((a) => a.name.toLowerCase().includes(q));
    if (matches.length === 1) {
      chosenAccount = matches[0]!;
    } else if (matches.length > 1) {
      chosenAccount = matches[0]!;
      warnings.push(
        `Multiple accounts matched "${params.accountHint}" (${matches.map((m) => m.name).join(', ')}); please verify the selected account.`,
      );
    } else {
      warnings.push(`No active account matched "${params.accountHint}"; defaulted to your primary account.`);
    }
  }

  if (!chosenAccount && params.defaultAccountId) {
    chosenAccount = activeAccounts.find((a) => a.id === params.defaultAccountId) ?? null;
  }
  if (!chosenAccount) {
    chosenAccount =
      activeAccounts.find((a) => a.currency === params.currency) ?? activeAccounts[0] ?? null;
  }

  if (!chosenAccount) {
    warnings.push('No active Finance account found. Create an account in Finance → Accounts first.');
  } else if (chosenAccount.currency !== params.currency) {
    warnings.push(
      `Account "${chosenAccount.name}" uses ${chosenAccount.currency}, while your prompt specified ${params.currency}. Confirm the currency before saving.`,
    );
  }

  // Resolve category (strictly matching kind)
  let chosenCategory: CategoryLookupCandidate | null = null;
  const kindCategories = params.categories.filter((c) => c.kind === params.type);
  if (params.categoryHint) {
    const q = params.categoryHint.toLowerCase();
    chosenCategory =
      kindCategories.find((c) => c.name.toLowerCase() === q) ??
      kindCategories.find((c) => c.name.toLowerCase().includes(q)) ??
      kindCategories.find((c) => q.includes(c.name.toLowerCase())) ??
      null;
  }

  return {
    accountId: chosenAccount?.id ?? null,
    accountName: chosenAccount?.name ?? null,
    accountCurrency: chosenAccount?.currency ?? null,
    categoryId: chosenCategory?.id ?? null,
    categoryName: chosenCategory?.name ?? null,
    warnings,
  };
}
