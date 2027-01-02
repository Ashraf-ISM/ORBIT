import { describe, expect, it } from 'vitest';
import {
  addMoney,
  formatMoney,
  getCurrencyMinorUnits,
  isValidCurrencyCode,
  isValidDecimalString,
  normalizeDecimal,
  subtractMoney,
} from '@/lib/money';

describe('lib/money (D-003 & D-007)', () => {
  it('avoids floating-point precision errors and preserves 10^14 magnitudes', () => {
    const sum = addMoney(
      { amount: '0.1', currency: 'INR' },
      { amount: '0.2', currency: 'INR' },
    );
    expect(sum.amount).toBe('0.3000');

    const large = addMoney(
      { amount: '100000000000000.0001', currency: 'INR' },
      { amount: '0.0002', currency: 'INR' },
    );
    expect(large.amount).toBe('100000000000000.0003');

    const diff = subtractMoney(
      { amount: '1000.50', currency: 'INR' },
      { amount: '450.25', currency: 'INR' },
    );
    expect(diff.amount).toBe('550.2500');
  });

  it('refuses to add or subtract mismatched currencies without explicit FX (D-007)', () => {
    expect(() =>
      addMoney({ amount: '100.00', currency: 'INR' }, { amount: '10.00', currency: 'USD' }),
    ).toThrow(/Currency mismatch/);
    expect(() =>
      subtractMoney({ amount: '100.00', currency: 'INR' }, { amount: '10.00', currency: 'EUR' }),
    ).toThrow(/Currency mismatch/);
  });

  it('validates decimal strings and currency minor-unit scales', () => {
    expect(getCurrencyMinorUnits('INR')).toBe(2);
    expect(getCurrencyMinorUnits('JPY')).toBe(0);
    expect(getCurrencyMinorUnits('KWD')).toBe(3);

    expect(isValidDecimalString('450.50', { positiveOnly: true, currency: 'INR' })).toBe(true);
    expect(isValidDecimalString('450.505', { positiveOnly: true, currency: 'INR' })).toBe(false);
    expect(isValidDecimalString('0', { positiveOnly: true, currency: 'INR' })).toBe(false);
    expect(isValidDecimalString('-10', { positiveOnly: true })).toBe(false);
    expect(isValidDecimalString('100', { positiveOnly: true, currency: 'JPY' })).toBe(true);
    expect(isValidDecimalString('100.5', { positiveOnly: true, currency: 'JPY' })).toBe(false);
    expect(isValidDecimalString('10.125', { positiveOnly: true, currency: 'KWD' })).toBe(true);
    // Regression: storage-normalized 4dp strings must pass currency minor-unit checks
    expect(isValidDecimalString('5000.0000', { currency: 'INR' })).toBe(true);
    expect(isValidDecimalString('450.5000', { positiveOnly: true, currency: 'INR' })).toBe(true);
    expect(isValidDecimalString('-1200.0000', { currency: 'INR' })).toBe(true);
    expect(isValidDecimalString('100.0000', { positiveOnly: true, currency: 'JPY' })).toBe(true);
    expect(isValidDecimalString('450.5050', { positiveOnly: true, currency: 'INR' })).toBe(false);
  });

  it('uses half-even rounding for normalizeDecimal and validates ISO currency codes', () => {
    expect(normalizeDecimal('1.005', 2)).toBe('1.00');
    expect(normalizeDecimal('1.015', 2)).toBe('1.02');
    expect(() => normalizeDecimal('not-a-number', 2)).toThrow(/Invalid decimal string/);
    expect(isValidCurrencyCode('INR')).toBe(true);
    expect(isValidCurrencyCode('inr')).toBe(false);
    expect(isValidCurrencyCode('RUPEE')).toBe(false);
  });

  it('formats INR with Indian lakh/crore grouping and USD with standard 3-digit grouping', () => {
    expect(formatMoney({ amount: '123456.50', currency: 'INR' })).toContain('1,23,456.50');
    expect(formatMoney({ amount: '123456.50', currency: 'USD' })).toContain('123,456.50');
  });
});
