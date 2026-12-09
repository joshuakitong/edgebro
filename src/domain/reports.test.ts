import { describe, expect, it } from 'vitest';
import {
  dailyLossFloors,
  equityCurve,
  groupStats,
  headline,
  maxDrawdown,
  missedCheckKeys,
  type ReportTrade,
} from './reports';

const all = {
  check_bias: true,
  check_poi: true,
  check_entry_model: true,
  check_killzone: true,
  check_rr: true,
};

let n = 0;
function t(o: Partial<ReportTrade>): ReportTrade {
  n++;
  return {
    id: `t${n}`,
    date: '2026-11-12',
    opened_at: null,
    closed_at: `2026-11-${String(10 + n).padStart(2, '0')}T15:00:00Z`,
    entry: 4000,
    sl: 3990,
    tp: 4020,
    lot_size: 1,
    rating: 'A+',
    killzone: 'NY open',
    poi_type: 'FVG',
    followed_plan: true,
    checks: all,
    tagIds: [],
    preEmotionIds: [],
    postEmotionIds: [],
    result: 'full_tp',
    r_multiple: 2,
    pnl: 2000,
    fees: -5,
    swap: 0,
    ...o,
  };
}

describe('reports', () => {
  const trades = [
    t({ result: 'full_tp', r_multiple: 2, pnl: 2000 }),
    t({
      result: 'full_sl',
      r_multiple: -1,
      pnl: -1000,
      rating: 'C',
      checks: { ...all, check_poi: false },
    }),
    t({ result: 'cancelled', r_multiple: null, pnl: null, fees: null }),
    t({ result: 'full_sl', r_multiple: -1, pnl: -1000, killzone: 'NY lunch' }),
    t({ result: 'full_tp', r_multiple: 2, pnl: 2000, lot_size: 0.5 }),
  ];

  it('builds the balance curve in close order from net P&L, skipping cancelled', () => {
    const curve = equityCurve(trades, 100000);
    expect(curve.map((p) => p.balance)).toEqual([101995, 100990, 99985, 101980]);
  });

  it('measures the worst peak-to-trough drop', () => {
    const curve = equityCurve(trades, 100000);
    expect(maxDrawdown(100000, curve)).toEqual({ amount: -2010, pct: -1.97 });
    expect(maxDrawdown(100000, [])).toEqual({ amount: 0, pct: 0 });
  });

  it('summarizes the headline numbers', () => {
    expect(headline(trades, 100000)).toEqual({
      startBalance: 100000,
      endBalance: 101980,
      netPnl: 1980,
      returnPct: 1.98,
      avgPlannedRr: 2,
      expectancy: 495,
      totalLots: 3.5,
      best: 1995,
      worst: -1005,
      drawdown: { amount: -2010, pct: -1.97 },
    });
  });

  it('groups by any key and counts trades in several groups', () => {
    const byKz = groupStats(trades, (x) => (x.killzone ? [x.killzone] : []));
    expect(byKz.map((r) => [r.key, r.trades, r.winRate, r.totalR])).toEqual([
      ['NY open', 4, 66.7, 3],
      ['NY lunch', 1, 0, -1],
    ]);
    const byMissed = groupStats(trades, missedCheckKeys);
    expect(byMissed.map((r) => [r.key, r.trades])).toEqual([['check_poi', 1]]);
  });
});

describe('dailyLossFloors', () => {
  const pt = (index: number, at: string, balance: number) => ({
    index,
    tradeId: String(index),
    at,
    pnl: 0,
    balance,
  });

  it("takes each day's opening balance less the max daily loss", () => {
    const points = [
      pt(1, '2026-11-12T14:00:00Z', 100500),
      pt(2, '2026-11-12T16:00:00Z', 99800),
      pt(3, '2026-11-13T14:00:00Z', 101000),
    ];
    expect(dailyLossFloors(points, 100000, 5000)).toEqual([95000, 95000, 95000, 94800]);
  });

  it('starts a new day at midnight Prague time, not UTC', () => {
    const points = [
      pt(1, '2026-11-12T22:30:00Z', 101000), // 23:30 Prague, 12 Nov
      pt(2, '2026-11-12T23:30:00Z', 102000), // 00:30 Prague, 13 Nov
    ];
    expect(dailyLossFloors(points, 100000, 5000)).toEqual([95000, 95000, 96000]);
  });
});
