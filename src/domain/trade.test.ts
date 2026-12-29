import { describe, expect, it } from 'vitest';
import {
  biasForDirection,
  checkLabel,
  slDistanceForRisk,
  lotForRisk,
  directionFor,
  distance,
  estimatePnl,
  fromPips,
  levelSideOk,
  missedChecks,
  outcomeOf,
  ratingFor,
  rFromResult,
  riskAmount,
  riskReward,
  rMultiple,
  slFromDistance,
  toPips,
  tpFromDistance,
  type Checks,
} from './trade';

describe('direction', () => {
  it('is set by limit order types and asked only for market execute', () => {
    expect(directionFor('buy_limit', null)).toBe('buy');
    expect(directionFor('sell_limit', 'buy')).toBe('sell');
    expect(directionFor('market', 'sell')).toBe('sell');
    expect(directionFor('market', null)).toBeNull();
  });
});

describe('SL / TP from distance', () => {
  it("matches the plan's example: sell 4000, SL 10, TP 20", () => {
    expect(slFromDistance(4000, 10, 'sell')).toBe(4010);
    expect(tpFromDistance(4000, 20, 'sell')).toBe(3980);
  });

  it('mirrors for a buy (Keep: entry 4000, SL 3990, TP 4020)', () => {
    expect(slFromDistance(4000, 10, 'buy')).toBe(3990);
    expect(tpFromDistance(4000, 20, 'buy')).toBe(4020);
    expect(distance(4000, 3990)).toBe(10);
    expect(distance(4000, 4020)).toBe(20);
  });

  it('avoids floating-point noise', () => {
    expect(slFromDistance(4012.37, 3.21, 'buy')).toBe(4009.16);
    expect(distance(4012.37, 4009.16)).toBe(3.21);
  });
});

describe('pips', () => {
  it('uses $1 = 10 pips for XAUUSD', () => {
    expect(toPips(10)).toBe(100);
    expect(toPips(2.5)).toBe(25);
    expect(fromPips(100)).toBe(10);
    expect(fromPips(35)).toBe(3.5);
  });
});

describe('levelSideOk', () => {
  it('flags levels on the wrong side of entry', () => {
    expect(levelSideOk('sl', 4000, 3990, 'buy')).toBe(true);
    expect(levelSideOk('sl', 4000, 4010, 'buy')).toBe(false);
    expect(levelSideOk('tp', 4000, 3980, 'sell')).toBe(true);
    expect(levelSideOk('tp', 4000, 4020, 'sell')).toBe(false);
  });
});

describe('riskReward', () => {
  it('is TP distance over SL distance', () => {
    expect(riskReward(4000, 4010, 3980)).toBe(2);
    expect(riskReward(4000, 3993, 4010)).toBe(1.43);
  });

  it('is null with a missing level or zero risk', () => {
    expect(riskReward(4000, null, 4010)).toBeNull();
    expect(riskReward(4000, 4000, 4010)).toBeNull();
  });
});

describe('rMultiple and money', () => {
  it('measures against the initial SL', () => {
    expect(rMultiple(4000, 3990, 4020, 'buy')).toBe(2);
    expect(rMultiple(4000, 4010, 4005, 'sell')).toBe(-0.5);
    expect(rMultiple(4000, 4000, 4005, 'sell')).toBeNull();
  });

  it('estimates P&L and risk from lots and contract size', () => {
    expect(estimatePnl(4000, 4010, 1, 'buy')).toBe(1000);
    expect(estimatePnl(4000, 4010, 0.5, 'sell')).toBe(-500);
    expect(riskAmount(4000, 3990, 1.25)).toBe(1250);
  });
});

describe('rating', () => {
  const all: Checks = {
    check_bias: true,
    check_poi: true,
    check_entry_model: true,
    check_killzone: true,
    check_rr: true,
  };

  it('drops one grade per unchecked box, F from four misses', () => {
    const keys = Object.keys(all) as (keyof Checks)[];
    const grades = [0, 1, 2, 3, 4, 5].map((n) =>
      ratingFor(Object.fromEntries(keys.map((k, i) => [k, i >= n])) as Checks),
    );
    expect(grades).toEqual(['A+', 'A', 'B', 'C', 'F', 'F']);
  });

  it('names the missed checks', () => {
    expect(missedChecks({ ...all, check_rr: false })).toEqual(['RR of 2 or more']);
  });
});

describe('results', () => {
  it('maps results to outcomes, never counting cancelled', () => {
    expect(outcomeOf('partial_tp')).toBe('win');
    expect(outcomeOf('partial_sl')).toBe('loss');
    expect(outcomeOf('be')).toBe('breakeven');
    expect(outcomeOf('cancelled')).toBe('cancelled');
    expect(outcomeOf('missed')).toBe('missed');
  });

  it('gives a default R where the result alone decides it', () => {
    expect(rFromResult('full_tp', 2.5)).toBe(2.5);
    expect(rFromResult('full_sl', 2.5)).toBe(-1);
    expect(rFromResult('be', 2.5)).toBe(0);
    expect(rFromResult('partial_tp', 2.5)).toBeNull();
    expect(rFromResult('cancelled', 2.5)).toBeNull();
  });
});

describe('slDistanceForRisk', () => {
  it('sizes the SL so the lot risks the chosen share of the balance', () => {
    expect(slDistanceForRisk(100000, 1, 1)).toBe(10);
    expect(slDistanceForRisk(100000, 1, 0.67)).toBe(15);
    expect(slDistanceForRisk(100000, 1, 1.33)).toBe(7.5);
    expect(slDistanceForRisk(100000, 1, 0.8)).toBe(12.5);
    expect(slDistanceForRisk(100000, 1, 0.7)).toBe(14.29);
    expect(slDistanceForRisk(100000, 0.5, 1)).toBe(5);
  });

  it('needs a balance, a risk and a lot', () => {
    expect(slDistanceForRisk(0, 1, 1)).toBeNull();
    expect(slDistanceForRisk(100000, 1, 0)).toBeNull();
  });
});

describe('biasForDirection', () => {
  it('maps buy to bullish and sell to bearish', () => {
    expect(biasForDirection('buy')).toBe('bullish');
    expect(biasForDirection('sell')).toBe('bearish');
    expect(biasForDirection(null)).toBeNull();
  });
});

describe('lotForRisk', () => {
  it('risks the % of the balance over the SL distance, to 0.01 lot', () => {
    expect(lotForRisk(100000, 1, 10)).toBe(1);
    expect(lotForRisk(100000, 1, 15)).toBe(0.67);
    expect(lotForRisk(100000, 0.01, 50)).toBe(0.01);
    expect(lotForRisk(100000, 1, 0)).toBeNull();
  });
});

describe('checkLabel', () => {
  it('reads the POI check as the momentum one on a no-POI trade', () => {
    expect(checkLabel('check_poi')).toBe('High-probability POI');
    expect(checkLabel('check_poi', true)).toBe('Riding the trend on the open');
    expect(checkLabel('check_rr', true)).toBe('RR of 2 or more');
  });
});
