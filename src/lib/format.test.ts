import { describe, expect, it } from 'vitest';
import { formatMoney, formatSigned, ordinal, parseNumber } from './format';

describe('format', () => {
  it('writes ordinals for check-in labels', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '101st',
    ]);
  });

  it('parses typed numbers leniently', () => {
    expect(parseNumber('4,012.50')).toBe(4012.5);
    expect(parseNumber('$ 100')).toBe(100);
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
  });

  it('formats money and signed numbers', () => {
    expect(formatMoney(100000)).toBe('$100,000');
    expect(formatMoney(-12.5)).toBe('-$12.50');
    expect(formatSigned(1.5, 2, 'R')).toBe('+1.50R');
    expect(formatSigned(-1, 2, 'R')).toBe('−1.00R');
  });
});
