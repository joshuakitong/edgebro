import { describe, expect, it } from 'vitest';
import { dayBiasesAt, isAfterFlip, type DayBiases } from './trendFlip';

const ORDER = ['NY open', 'NY lunch', 'NY noon'];
const morning: DayBiases = { htf_bias: 'bullish', mtf_bias: 'bullish', ltf_bias: 'bullish' };
const flipped: DayBiases = {
  ...morning,
  trend_flipped: true,
  flip_killzone: 'NY lunch',
  flip_htf_bias: 'bullish',
  flip_mtf_bias: 'bearish',
  flip_ltf_bias: 'bearish',
};

describe('dayBiasesAt', () => {
  it('uses the morning set when the day did not flip', () => {
    expect(dayBiasesAt(morning, 'NY noon', ORDER)).toEqual(['bullish', 'bullish', 'bullish']);
  });

  it('uses the morning set before the flip killzone', () => {
    expect(dayBiasesAt(flipped, 'NY open', ORDER)).toEqual(['bullish', 'bullish', 'bullish']);
  });

  it('uses the flipped set at and after the flip killzone', () => {
    expect(dayBiasesAt(flipped, 'NY lunch', ORDER)).toEqual(['bullish', 'bearish', 'bearish']);
    expect(dayBiasesAt(flipped, 'NY noon', ORDER)).toEqual(['bullish', 'bearish', 'bearish']);
  });

  it('falls back to the morning set without a killzone or with an unknown one', () => {
    expect(dayBiasesAt(flipped, null, ORDER)).toEqual(['bullish', 'bullish', 'bullish']);
    expect(dayBiasesAt(flipped, 'London', ORDER)).toEqual(['bullish', 'bullish', 'bullish']);
    expect(isAfterFlip({ ...flipped, flip_killzone: null }, 'NY noon', ORDER)).toBe(false);
  });

  it('ignores a flip killzone left over after the box is unticked', () => {
    expect(isAfterFlip({ ...flipped, trend_flipped: false }, 'NY noon', ORDER)).toBe(false);
  });
});
