import { describe, expect, it } from 'vitest';
import { summarize, type StatTrade } from './stats';

const t = (
  result: StatTrade['result'],
  r: number | null,
  pnl: number | null = null,
): StatTrade => ({
  result,
  r_multiple: r,
  pnl,
});

describe('summarize', () => {
  it('counts outcomes, never putting cancelled or open trades in win rate', () => {
    const s = summarize([
      t('full_tp', 2, 2000),
      t('partial_tp', 1, 1000),
      t('full_sl', -1, -1000),
      t('be', 0, 0),
      t('cancelled', null),
      t(null, null),
    ]);
    expect(s).toMatchObject({
      count: 6,
      open: 1,
      cancelled: 1,
      wins: 2,
      losses: 1,
      breakeven: 1,
      closed: 4,
      winRate: 50,
      totalR: 2,
      avgR: 0.5,
      avgWinR: 1.5,
      avgLossR: -1,
      netPnl: 2000,
      grossProfit: 3000,
      grossLoss: -1000,
      profitFactor: 3,
      avgWin: 1500,
      avgLoss: -1000,
    });
  });

  it('includes fees and swap in money', () => {
    const s = summarize([{ result: 'full_tp', r_multiple: 2, pnl: 1000, fees: -7, swap: -3 }]);
    expect(s.netPnl).toBe(990);
  });

  it('handles an empty or all-cancelled set', () => {
    const s = summarize([t('cancelled', null)]);
    expect([s.winRate, s.avgR, s.profitFactor, s.totalR]).toEqual([null, null, null, 0]);
  });
});
