import Decimal from 'decimal.js';

/**
 * Decimal monetary string matching PostgreSQL NUMERIC(19,4) (D-003).
 * Never use JavaScript `number` for financial arithmetic.
 */
export type DecimalString = string;

export interface MoneyValue {
  amount: DecimalString;
  currency: string;
}

const DECIMAL_PATTERN = /^-?\d+(\.\d{1,4})?$/;
const POSITIVE_DECIMAL_PATTERN = /^\d+(\.\d{1,4})?$/;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

const CURRENCY_MINOR_UNITS: Record<string, number> = {
  JPY: 0,
  KRW: 0,
  VND: 0,
  KWD: 3,
  BHD: 3,
  OMR: 3,
};

export function getCurrencyMinorUnits(currency: string): number {
  const upper = currency.toUpperCase();
  return CURRENCY_MINOR_UNITS[upper] ?? 2;
}

export function isValidCurrencyCode(currency: string): boolean {
  return CURRENCY_PATTERN.test(currency);
}

export function isValidDecimalString(value: string, options?: { positiveOnly?: boolean; currency?: string }): boolean {
  const trimmed = value.trim();
  const re = options?.positiveOnly ? POSITIVE_DECIMAL_PATTERN : DECIMAL_PATTERN;
  if (!re.test(trimmed)) return false;

  const dec = new Decimal(trimmed);
  if (options?.positiveOnly && dec.lte(0)) return false;

  if (options?.currency) {
    // Count only SIGNIFICANT fractional digits: storage-normalized NUMERIC(19,4) strings such as
    // "5000.0000" or "450.5000" are valid INR amounts; "450.5050" (3 significant dp) is not.
    const maxScale = getCurrencyMinorUnits(options.currency);
    const [, frac = ''] = trimmed.split('.');
    const significantFrac = frac.replace(/0+$/, '');
    if (significantFrac.length > maxScale) return false;
  }

  return true;
}

export function normalizeDecimal(value: DecimalString, dp = 4): DecimalString {
  if (!DECIMAL_PATTERN.test(value.trim())) {
    throw new Error(`Invalid decimal string: "${value}"`);
  }
  return new Decimal(value.trim()).toDecimalPlaces(dp, Decimal.ROUND_HALF_EVEN).toFixed(dp);
}

export function addMoney(a: MoneyValue, b: MoneyValue): MoneyValue {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch (D-007): cannot add ${a.currency} and ${b.currency}`);
  }
  return {
    amount: new Decimal(a.amount).plus(b.amount).toFixed(4),
    currency: a.currency,
  };
}

export function subtractMoney(a: MoneyValue, b: MoneyValue): MoneyValue {
  if (a.currency !== b.currency) {
    throw new Error(`Currency mismatch (D-007): cannot subtract ${b.currency} from ${a.currency}`);
  }
  return {
    amount: new Decimal(a.amount).minus(b.amount).toFixed(4),
    currency: a.currency,
  };
}

/**
 * Formats a MoneyValue using Intl.NumberFormat directly on a decimal string (no float conversion).
 * Uses `en-IN` lakh/crore grouping for INR and standard 3-digit grouping (`en-US`) for non-INR
 * currencies unless caller explicitly forces a locale.
 */
export function formatMoney(
  value: MoneyValue,
  options?: { locale?: string; showPlusSign?: boolean },
): string {
  const currency = value.currency.toUpperCase();
  const minorUnits = getCurrencyMinorUnits(currency);
  const rounded = new Decimal(value.amount).toDecimalPlaces(minorUnits, Decimal.ROUND_HALF_EVEN);
  const effectiveLocale =
    options?.locale ?? (currency === 'INR' ? 'en-IN' : 'en-US');

  const nf = new Intl.NumberFormat(effectiveLocale, {
    style: 'currency',
    currency,
    minimumFractionDigits: minorUnits,
    maximumFractionDigits: minorUnits,
    signDisplay: options?.showPlusSign ? 'exceptZero' : 'auto',
  });

  // ES2023 Intl.NumberFormat.format accepts decimal strings directly without precision loss.
  return nf.format(rounded.toFixed(minorUnits) as unknown as number);
}
