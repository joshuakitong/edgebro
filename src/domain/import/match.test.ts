import { describe, expect, it } from 'vitest';
import {
  draftFromDeal,
  fillFromDeal,
  inferResult,
  normalizeSymbol,
  planMatches,
  type CandidateTrade,
  type Deal,
} from './match';

const deal = (o: Partial<Deal> = {}): Deal => ({
  positionId: 'p1',
  symbol: 'XAUUSD',
  side: 'sell',
  volume: 1,
  openTime: '2026-11-12T13:32:00Z',
  openPrice: 4012.5,
  closeTime: '2026-11-12T15:05:00Z',
  closePrice: 3992.5,
  sl: 4022.5,
  tp: 3992.5,
  profit: 2000,
  commission: -5,
  swap: 0,
  status: 'closed',
  ...o,
});

const trade = (o: Partial<CandidateTrade> = {}): CandidateTrade => ({
  id: 't1',
  symbol: 'XAUUSD',
  direction: 'sell',
  opened_at: '2026-11-12T13:30:00Z',
  entry: 4012.5,
  sl: 4022.5,
  tp: 3992.5,
  lot_size: 1,
  mt5_position_id: null,
  result: null,
  initial_sl: null,
  ...o,
});

describe('normalizeSymbol', () => {
  it('strips broker suffixes', () => {
    expect(['XAUUSD', 'xauusd.r', 'XAUUSDm', 'XAUUSD#', 'GOLD'].map(normalizeSymbol)).toEqual([
      'XAUUSD',
      'XAUUSD',
      'XAUUSD',
      'XAUUSD',
      'XAUUSD',
    ]);
  });
});

describe('planMatches', () => {
  it('matches by account symbol, direction and open time within 5 minutes', () => {
    const plans = planMatches([deal()], [trade()]);
    expect(plans.get('p1')).toEqual({ kind: 'matched', tradeId: 't1', minutesOff: 2 });
  });

  it('never matches a missed setup, which had no position', () => {
    const plans = planMatches([deal()], [trade({ result: 'missed' })]);
    expect(plans.get('p1')?.kind).not.toBe('matched');
  });

  it('creates a draft when nothing is close enough or the direction differs', () => {
    expect(planMatches([deal()], [trade({ opened_at: '2026-11-12T13:20:00Z' })]).get('p1')).toEqual(
      {
        kind: 'create',
      },
    );
    expect(planMatches([deal()], [trade({ direction: 'buy' })]).get('p1')).toEqual({
      kind: 'create',
    });
  });

  it('re-uses the trade already linked to the position, so re-imports never duplicate', () => {
    const plans = planMatches([deal()], [trade({ id: 'x', mt5_position_id: 'p1' }), trade()]);
    expect(plans.get('p1')).toEqual({ kind: 'linked', tradeId: 'x' });
  });

  it('gives each trade to at most one deal, preferring the closest time then price', () => {
    const plans = planMatches(
      [
        deal({ positionId: 'a', openTime: '2026-11-12T13:31:00Z', openPrice: 4010 }),
        deal({ positionId: 'b', openTime: '2026-11-12T13:31:00Z', openPrice: 4012.5 }),
      ],
      [trade()],
    );
    expect(plans.get('a')).toEqual({ kind: 'matched', tradeId: 't1', minutesOff: 1 });
    expect(plans.get('b')).toEqual({ kind: 'create' });
  });

  it('skips deals without an open time', () => {
    expect(planMatches([deal({ openTime: null })], []).get('p1')).toEqual({
      kind: 'skip',
      reason: 'No open time',
    });
  });
});

describe('inferResult', () => {
  it('reads TP, SL, partials and BE from the close', () => {
    expect(inferResult(deal(), 4012.5, 4022.5, 3992.5)).toBe('full_tp');
    expect(inferResult(deal({ closePrice: 4000, profit: 1250 }), 4012.5, 4022.5, 3992.5)).toBe(
      'partial_tp',
    );
    expect(inferResult(deal({ closePrice: 4022.5, profit: -1000 }), 4012.5, 4022.5, 3992.5)).toBe(
      'full_sl',
    );
    expect(inferResult(deal({ closePrice: 4016, profit: -350 }), 4012.5, 4022.5, 3992.5)).toBe(
      'partial_sl',
    );
    expect(inferResult(deal({ closePrice: 4012.4, profit: 10 }), 4012.5, 4022.5, 3992.5)).toBe(
      'be',
    );
    expect(inferResult(deal({ status: 'cancelled' }), 4012.5, null, null)).toBe('cancelled');
    expect(inferResult(deal({ status: 'open' }), 4012.5, null, null)).toBeNull();
  });
});

describe('fillFromDeal', () => {
  it('fills the close, money and R but keeps the journal plan', () => {
    expect(fillFromDeal(deal(), trade({ entry: 4012, initial_sl: 4022 }))).toEqual({
      mt5_position_id: 'p1',
      exit_price: 3992.5,
      closed_at: '2026-11-12T15:05:00Z',
      pnl: 2000,
      fees: -5,
      swap: 0,
      result: 'full_tp',
      r_multiple: 1.95,
    });
  });

  it('marks a matched trade cancelled when its pending order was cancelled', () => {
    expect(fillFromDeal(deal({ status: 'cancelled' }), trade())).toEqual({
      mt5_position_id: 'p1',
      result: 'cancelled',
    });
  });

  it('never overwrites a result the user already set', () => {
    expect(fillFromDeal(deal(), trade({ result: 'partial_tp' })).result).toBeUndefined();
  });

  it('fills entry, time and lots when the journal left them blank', () => {
    const p = fillFromDeal(deal(), trade({ entry: null, opened_at: null, lot_size: null }));
    expect([p.entry, p.opened_at, p.lot_size]).toEqual([4012.5, '2026-11-12T13:32:00Z', 1]);
  });
});

describe('draftFromDeal', () => {
  it('builds a draft trade on the PH date of the open', () => {
    const d = draftFromDeal(deal({ openTime: '2026-11-12T17:00:00Z' }));
    expect(d.date).toBe('2026-11-13');
    expect(d.columns).toMatchObject({
      direction: 'sell',
      entry: 4012.5,
      result: 'full_tp',
      r_multiple: 2,
      is_imported: true,
      mt5_position_id: 'p1',
      check_rr: true,
    });
  });
});
