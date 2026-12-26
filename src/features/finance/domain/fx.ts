import Decimal from 'decimal.js';

/**
 * Pure documented FX conversion engine (resolving KI-06 / Master Spec §3).
 * Invariant: NEVER converts or sums across currencies without an explicit,
 * user-documented rate stored in `public.fx_rates`. Zero floating-point math.
 */

export interface FxRateEntry {
  baseCurrency: string;
  quoteCurrency: string;
  rate: string;
  effectiveDate: string;
  sourceNote: string;
}

export interface ResolvedFxRate {
  rate: string;
  direction: 'identity' | 'direct' | 'inverse';
  effectiveDate: string | null;
  sourceNote: string;
}

export interface ConsolidatedCurrencyBreakdown {
  currency: string;
  originalAmount: string;
  convertedAmount: string | null;
  appliedRate: ResolvedFxRate | null;
}

export interface ConsolidatedTotalResult {
  targetCurrency: string;
  convertedTotal: string;
  allCurrenciesConverted: boolean;
  missingCurrencies: string[];
  breakdown: ConsolidatedCurrencyBreakdown[];
}

export function resolveFxRate(
  fromCurrency: string,
  toCurrency: string,
  rates: readonly FxRateEntry[],
): ResolvedFxRate | null {
  const from = fromCurrency.trim().toUpperCase();
  const to = toCurrency.trim().toUpperCase();
  if (!from || !to) return null;

  if (from === to) {
    return {
      rate: '1.000000',
      direction: 'identity',
      effectiveDate: null,
      sourceNote: 'Native currency',
    };
  }

  const direct = rates.find(
    (r) => r.baseCurrency.toUpperCase() === from && r.quoteCurrency.toUpperCase() === to,
  );
  if (direct) {
    const parsed = new Decimal(direct.rate);
    if (parsed.isFinite() && parsed.gt(0)) {
      return {
        rate: parsed.toFixed(6),
        direction: 'direct',
        effectiveDate: direct.effectiveDate,
        sourceNote: direct.sourceNote,
      };
    }
  }

  const inverse = rates.find(
    (r) => r.baseCurrency.toUpperCase() === to && r.quoteCurrency.toUpperCase() === from,
  );
  if (inverse) {
    const parsed = new Decimal(inverse.rate);
    if (parsed.isFinite() && parsed.gt(0)) {
      return {
        rate: new Decimal(1).div(parsed).toFixed(6),
        direction: 'inverse',
        effectiveDate: inverse.effectiveDate,
        sourceNote: `Inverse of ${to}→${from} (${inverse.sourceNote})`,
      };
    }
  }

  return null;
}

export function convertAmountWithFx(
  amount: string,
  fromCurrency: string,
  toCurrency: string,
  rates: readonly FxRateEntry[],
): { converted: string; appliedRate: ResolvedFxRate } | null {
  const resolved = resolveFxRate(fromCurrency, toCurrency, rates);
  if (!resolved) return null;
  const converted = new Decimal(amount)
    .mul(new Decimal(resolved.rate))
    .toDecimalPlaces(4, Decimal.ROUND_HALF_EVEN)
    .toFixed(4);
  return { converted, appliedRate: resolved };
}

export function computeConsolidatedTotals(
  totalsByCurrency: readonly { currency: string; amount: string }[],
  targetCurrency: string,
  rates: readonly FxRateEntry[],
): ConsolidatedTotalResult {
  const target = targetCurrency.trim().toUpperCase();
  let sum = new Decimal(0);
  const missingCurrencies: string[] = [];
  const breakdown: ConsolidatedCurrencyBreakdown[] = [];

  for (const row of totalsByCurrency) {
    const curr = row.currency.trim().toUpperCase();
    const res = convertAmountWithFx(row.amount, curr, target, rates);
    if (res) {
      sum = sum.plus(new Decimal(res.converted));
      breakdown.push({
        currency: curr,
        originalAmount: new Decimal(row.amount).toFixed(4),
        convertedAmount: res.converted,
        appliedRate: res.appliedRate,
      });
    } else {
      missingCurrencies.push(curr);
      breakdown.push({
        currency: curr,
        originalAmount: new Decimal(row.amount).toFixed(4),
        convertedAmount: null,
        appliedRate: null,
      });
    }
  }

  return {
    targetCurrency: target,
    convertedTotal: sum.toDecimalPlaces(4, Decimal.ROUND_HALF_EVEN).toFixed(4),
    allCurrenciesConverted: missingCurrencies.length === 0,
    missingCurrencies,
    breakdown,
  };
}
