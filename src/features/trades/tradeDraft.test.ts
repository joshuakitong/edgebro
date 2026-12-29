import { describe, expect, it } from 'vitest';
import type { Tag, TradeDetail } from '../../data/types';
import {
  newTradeErrors,
  derive,
  draftFromTrade,
  followLtf,
  levelDistText,
  levelPriceText,
  linkIds,
  newDraft,
  resultFill,
  sizeLevels,
  anchorToSl,
  lotForRiskPercent,
  riskPercentForDollars,
  targetRrFromLevels,
  tpForTargetRr,
  switchUnit,
  toColumns,
  validate,
  withAutoChecks,
  type TradeDraft,
} from './tradeDraft';

const day = { id: 'day-1', date: '2026-11-12', is_backtest: false };

function draft(patch: Partial<TradeDraft> = {}): TradeDraft {
  return { ...newDraft(day, '$', new Date('2026-01-01T00:00:00Z')), ...patch };
}

describe('newDraft', () => {
  it('prefills the entry time only for a live entry dated today', () => {
    const now = new Date('2026-11-12T13:30:00Z');
    expect(newDraft(day, '$', now).openedTime).toBe('21:30');
    expect(newDraft({ ...day, is_backtest: true }, '$', now).openedTime).toBe('');
    expect(newDraft({ ...day, date: '2026-11-11' }, '$', now).openedTime).toBe('');
  });

  it("starts the chart timeframes from the day's", () => {
    const d = newDraft({ ...day, htf_tf: '4h', mtf_tf: '1h', ltf_tf: '15m' });
    expect([d.htfTf, d.mtfTf, d.ltfTf]).toEqual(['4h', '1h', '15m']);
    const fallback = newDraft(day);
    expect([fallback.htfTf, fallback.mtfTf, fallback.ltfTf]).toEqual(['1h', '15m', '5m']);
  });

  it('starts the chart timeframes at 1h, 15m and 5m and saves them on the trade', () => {
    const d = draft();
    expect([d.htfTf, d.mtfTf, d.ltfTf, d.outcomeTf]).toEqual(['1h', '15m', '5m', '5m']);
    const cols = toColumns({ ...d, orderType: 'sell_limit', entry: '4000', htfTf: 'D' }, day);
    expect([cols.htf_chart_tf, cols.mtf_chart_tf, cols.ltf_chart_tf]).toEqual(['D', '15m', '5m']);
  });
});

describe('outcome timeframe', () => {
  it("defaults to the trade's LTF", () => {
    expect(newDraft({ ...day, ltf_tf: '1m' }).outcomeTf).toBe('1m');
  });

  it('follows the LTF while they match, and stays once picked', () => {
    const d = draft();
    expect(followLtf(d, { ltfTf: '1m' })).toEqual({ ltfTf: '1m', outcomeTf: '1m' });
    expect(followLtf({ ...d, outcomeTf: '1h' }, { ltfTf: '1m' })).toEqual({ ltfTf: '1m' });
    expect(followLtf(d, { htfTf: '4h' })).toEqual({ htfTf: '4h' });
  });
});

describe('derive', () => {
  it('takes direction from limit orders and needs a choice for market', () => {
    expect(derive(draft({ orderType: 'sell_limit' })).direction).toBe('sell');
    expect(derive(draft({ orderType: 'market' })).direction).toBeNull();
    expect(validate(draft({ orderType: 'market', entry: '4000' }))).toContain('Pick Buy or Sell.');
  });

  it('lets a new trade in only when every setup check is met', () => {
    const allTicked = {
      checkBias: true,
      checkPoi: true,
      checkEntryModel: true,
      checkKillzone: true,
      checkRr: true,
    };
    expect(newTradeErrors(draft(allTicked))).toEqual([]);
    const [err] = newTradeErrors(draft({ ...allTicked, checkRr: false, checkPoi: false }));
    expect(err).toBe('Only A+ setups go in (missing: High-probability POI, RR of 2 or more).');
  });

  it('derives the setup checklist from the trade fields and the day biases', () => {
    const empty = withAutoChecks(draft({ checkBias: true, checkPoi: true, checkKillzone: true }), [
      'bullish',
      null,
      null,
    ]);
    expect([
      empty.checkBias,
      empty.checkPoi,
      empty.checkEntryModel,
      empty.checkKillzone,
      empty.checkRr,
    ]).toEqual([false, false, false, false, false]);
    const full = withAutoChecks(
      draft({
        orderType: 'sell_limit',
        entry: '4000',
        sl: { price: '', dist: '10', unit: '$', source: 'dist' },
        tp: { price: '', dist: '20', unit: '$', source: 'dist' },
        tradeBias: 'bearish',
        poiType: 'FVG',
        confluenceIds: ['c1'],
        killzone: 'NY open',
      }),
      ['bullish', 'bearish', null],
    );
    expect([
      full.checkBias,
      full.checkPoi,
      full.checkEntryModel,
      full.checkKillzone,
      full.checkRr,
    ]).toEqual([true, true, true, true, true]);
    expect(withAutoChecks(draft({ tradeBias: 'bearish' }), ['bullish', null, null]).checkBias).toBe(
      false,
    );
  });

  it('turns Keep-style distances into prices (sell 4000, SL 10, TP 20)', () => {
    const d = draft({
      orderType: 'sell_limit',
      entry: '4000',
      sl: { price: '', dist: '10', unit: '$', source: 'dist' },
      tp: { price: '', dist: '20', unit: '$', source: 'dist' },
      lot: '1',
    });
    const x = derive(d);
    expect([x.sl, x.tp, x.rr, x.risk]).toEqual([4010, 3980, 2, 1000]);
    expect(levelPriceText(d.sl, 'sl', 4000, 'sell', 'XAUUSD')).toBe('4010');
  });

  it('accepts distances in pips', () => {
    const d = draft({
      orderType: 'buy_limit',
      entry: '4000',
      sl: { price: '', dist: '35', unit: 'pips', source: 'dist' },
    });
    expect(derive(d).sl).toBe(3996.5);
  });

  it('shows the distance for a typed price, in either unit', () => {
    const level = { price: '3990', dist: '', unit: '$' as const, source: 'price' as const };
    expect(levelDistText(level, 4000, 'XAUUSD')).toBe('10');
    expect(levelDistText({ ...level, unit: 'pips' }, 4000, 'XAUUSD')).toBe('100');
  });

  it('converts a typed distance when the unit switches', () => {
    const level = { price: '', dist: '10', unit: '$' as const, source: 'dist' as const };
    expect(switchUnit(level, 'pips', 'XAUUSD').dist).toBe('100');
  });

  it('re-derives distance-sourced levels when entry changes', () => {
    const d = draft({
      orderType: 'buy_limit',
      entry: '4100',
      sl: { price: '', dist: '10', unit: '$', source: 'dist' },
    });
    expect(derive(d).sl).toBe(4090);
  });

  it('warns about wrong-side levels and low RR', () => {
    const x = derive(
      draft({
        orderType: 'buy_limit',
        entry: '4000',
        sl: { price: '4010', dist: '', unit: '$', source: 'price' },
        tp: { price: '4005', dist: '', unit: '$', source: 'price' },
      }),
    );
    expect(x.warnings).toEqual([
      'SL is on the wrong side of entry for a buy.',
      'RR is 0.5, under 2.',
    ]);
  });

  it('starts with RR and killzone ticked and grades from all five checks', () => {
    const base = {
      orderType: 'sell_limit' as const,
      entry: '4000',
      sl: { price: '4010', dist: '', unit: '$' as const, source: 'price' as const },
      tp: { price: '3980', dist: '', unit: '$' as const, source: 'price' as const },
    };
    expect(derive(draft({ ...base, killzone: 'NY open', checkBias: true })).rating).toBe('B');
    const all = derive(
      draft({
        ...base,
        killzone: 'NY open',
        checkBias: true,
        checkPoi: true,
        checkEntryModel: true,
      }),
    );
    expect(all.rating).toBe('A+');
    expect(all.missed).toEqual([]);
  });

  it('lets RR and killzone be unticked whatever the numbers say', () => {
    const x = derive(
      draft({
        orderType: 'sell_limit',
        entry: '4000',
        sl: { price: '4010', dist: '', unit: '$', source: 'price' },
        tp: { price: '3980', dist: '', unit: '$', source: 'price' },
        checkBias: true,
        checkPoi: true,
        checkEntryModel: true,
        checkRr: false,
        checkKillzone: false,
      }),
    );
    expect([x.rr, x.rating]).toEqual([2, 'B']);
  });
});

describe('SL-anchored sizing', () => {
  const buy = (patch: Partial<TradeDraft> = {}) =>
    draft({ orderType: 'buy_limit', entry: '3000', ...patch });
  const slDist = (dist: string) => ({
    price: '',
    dist,
    unit: '$' as const,
    source: 'dist' as const,
  });

  it('starts at 2 RR and 1% risk', () => {
    expect([draft().targetRr, draft().riskPercent]).toEqual(['2', '1']);
  });

  it('sizes the lot and TP from the SL: 10 → 1 lot, TP 20, levels 2990 / 3020', () => {
    const d = buy({ sl: slDist('10') });
    const patch = anchorToSl(d, 100000);
    expect(patch.lot).toBe('1');
    expect(patch.tp).toMatchObject({ dist: '20', source: 'dist' });
    const x = derive({ ...d, ...patch });
    expect([x.sl, x.tp, x.rr, x.risk]).toEqual([2990, 3020, 2, 1000]);
  });

  it('sizes from an SL typed as a price, and without an entry from a distance', () => {
    const d = buy({ sl: { price: '2985', dist: '', unit: '$', source: 'price' } });
    expect(anchorToSl(d, 100000)).toMatchObject({ lot: '0.67', tp: { dist: '30' } });
    expect(anchorToSl(draft({ sl: slDist('10') }), 100000).lot).toBe('1');
  });

  it('still places the TP without an account balance', () => {
    const patch = anchorToSl(buy({ sl: slDist('10') }), null);
    expect(patch.lot).toBeUndefined();
    expect(patch.tp).toMatchObject({ dist: '20' });
  });

  it('moves the TP when the RR changes and the lot when the risk changes', () => {
    const d = buy({ sl: slDist('10'), lot: '1' });
    expect(tpForTargetRr({ ...d, targetRr: '3' }).tp).toMatchObject({ dist: '30' });
    expect(lotForRiskPercent({ ...d, riskPercent: '0.5' }, 100000)).toEqual({ lot: '0.5' });
  });

  it('takes the RR from a TP typed by hand', () => {
    const d = buy({ sl: slDist('10'), tp: slDist('25') });
    expect(targetRrFromLevels(d)).toEqual({ targetRr: '2.5' });
  });

  it('moves SL and TP when the lot changes, keeping risk and RR', () => {
    const patch = sizeLevels(buy({ lot: '0.5', sl: slDist('10') }), 100000)!;
    expect([patch.sl?.dist, patch.tp?.dist]).toEqual(['20', '40']);
  });
});

describe('sizeLevels', () => {
  it('sizes the SL from lot and risk % and keeps a 2R TP by default', () => {
    const patch = sizeLevels(draft({ lot: '1', riskPercent: '1' }), 100000);
    expect(patch?.sl).toMatchObject({ dist: '10', source: 'dist' });
    expect(patch?.tp).toMatchObject({ dist: '20', source: 'dist' });
  });

  it('keeps the target RR and the chosen unit', () => {
    const d = draft({
      orderType: 'buy_limit',
      entry: '4000',
      lot: '0.5',
      riskPercent: '0.5',
      targetRr: '3',
      sl: { price: '3990', dist: '', unit: 'pips', source: 'price' },
      tp: { price: '4030', dist: '', unit: 'pips', source: 'price' },
    });
    const patch = sizeLevels(d, 100000)!;
    expect([patch.sl?.dist, patch.tp?.dist]).toEqual(['100', '300']);
    const x = derive({ ...d, ...patch });
    expect([x.sl, x.tp, x.risk]).toEqual([3990, 4030, 500]);
  });

  it('needs a balance and a lot', () => {
    expect(sizeLevels(draft({ lot: '1' }), null)).toBeNull();
    expect(sizeLevels(draft({ lot: '' }), 100000)).toBeNull();
  });

  it('computes R from the exit price against the initial SL', () => {
    const d = draft({
      orderType: 'buy_limit',
      entry: '4000',
      sl: { price: '4000', dist: '', unit: '$', source: 'price' },
      tp: { price: '4020', dist: '', unit: '$', source: 'price' },
      result: 'partial_tp',
      exitPrice: '4015',
      lot: '1',
    });
    expect(derive(d, 3990).r).toBe(1.5);
    expect(derive(d, 3990).pnlEstimate).toBe(1500);
  });

  it('falls back to the result when there is no exit price, and lets R be overridden', () => {
    const base = {
      orderType: 'sell_limit' as const,
      entry: '4000',
      sl: { price: '4010', dist: '', unit: '$' as const, source: 'price' as const },
      tp: { price: '3980', dist: '', unit: '$' as const, source: 'price' as const },
    };
    expect(derive(draft({ ...base, result: 'full_tp' })).r).toBe(2);
    expect(derive(draft({ ...base, result: 'full_sl' })).r).toBe(-1);
    expect(derive(draft({ ...base, result: 'be' })).r).toBe(0);
    expect(derive(draft({ ...base, result: 'partial_tp', rOverride: '0.8' })).r).toBe(0.8);
    expect(derive(draft({ ...base })).r).toBeNull();
  });

  it('gives a cancelled setup no fill, R or P&L', () => {
    const x = derive(
      draft({ orderType: 'sell_limit', entry: '4000', result: 'cancelled', exitPrice: '3990' }),
    );
    expect([x.filled, x.exit, x.r]).toEqual([false, null, null]);
  });
});

describe('toColumns', () => {
  it('stores prices, UTC times and the computed rating', () => {
    const cols = toColumns(
      draft({
        orderType: 'sell_limit',
        entry: '4000',
        sl: { price: '', dist: '10', unit: '$', source: 'dist' },
        tp: { price: '', dist: '20', unit: '$', source: 'dist' },
        killzone: 'NY open',
        openedTime: '21:30',
        closedDate: '2026-11-12',
        closedTime: '23:05',
        result: 'full_tp',
        poiNote: '  ',
      }),
      day,
    );
    expect(cols).toMatchObject({
      trading_day_id: 'day-1',
      direction: 'sell',
      sl: 4010,
      tp: 3980,
      opened_at: '2026-11-12T13:30:00.000Z',
      closed_at: '2026-11-12T15:05:00.000Z',
      r_multiple: 2,
      rating: 'C',
      check_rr: true,
      check_killzone: true,
      poi_note: null,
    });
  });

  it('drops fill fields for a cancelled setup', () => {
    const cols = toColumns(
      draft({
        orderType: 'buy_limit',
        entry: '4000',
        result: 'cancelled',
        pnl: '50',
        closedDate: '2026-11-12',
        closedTime: '23:00',
      }),
      day,
    );
    expect([cols.pnl, cols.closed_at, cols.exit_price]).toEqual([null, null, null]);
  });
});

describe('links', () => {
  it('drops emotions on backtests', () => {
    const d = draft({ preEmotionIds: ['calm'], postEmotionIds: ['fomo'], mistakeIds: ['m'] });
    expect(linkIds(d, true)).toEqual({ tagIds: ['m'], pre: [], post: [] });
    expect(linkIds(d, false).pre).toEqual(['calm']);
  });

  it('splits linked tags back into their pickers by kind', () => {
    const tags: Tag[] = [
      { id: 'c', kind: 'confluence', label: 'Liquidity sweep', sort: 1, archived: false },
      { id: 'm', kind: 'mistake', label: 'Chased price', sort: 1, archived: false },
      { id: 's', kind: 'secondary_poi', label: 'FGZ 0.618', sort: 1, archived: false },
    ];
    const trade = {
      symbol: 'XAUUSD',
      order_type: 'buy_limit',
      direction: 'buy',
      entry: 4000,
      sl: 3990,
      tp: 4020,
      opened_at: '2026-11-12T13:30:00Z',
      closed_at: null,
      trade_tags: [{ tag_id: 'c' }, { tag_id: 'm' }, { tag_id: 's' }],
      journal_emotions: [{ tag_id: 'calm', phase: 'pre', checkin_id: null }],
    } as unknown as TradeDetail;
    const d = draftFromTrade(trade, tags);
    expect([d.confluenceIds, d.mistakeIds, d.secondaryPoiIds, d.preEmotionIds]).toEqual([
      ['c'],
      ['m'],
      ['s'],
      ['calm'],
    ]);
    expect(d.openedTime).toBe('21:30');
  });
});

describe('resultFill', () => {
  const sell = draft({
    orderType: 'sell_limit',
    entry: '4000',
    lot: '1',
    sl: { price: '4010', dist: '', unit: '$', source: 'price' },
    tp: { price: '3980', dist: '', unit: '$', source: 'price' },
  });

  it('fills exit and P&L from the order for Full TP, Full SL and BE', () => {
    expect(resultFill(sell, 'full_tp')).toMatchObject({ exitPrice: '3980', pnl: '2000' });
    expect(resultFill(sell, 'full_sl')).toMatchObject({ exitPrice: '4010', pnl: '-1000' });
    expect(resultFill(sell, 'be')).toMatchObject({ exitPrice: '4000', pnl: '0' });
    expect(derive({ ...sell, ...resultFill(sell, 'full_tp') }).r).toBe(2);
  });

  it('leaves the fields alone for other results or a missing level', () => {
    expect(resultFill(sell, 'partial_tp')).toEqual({ result: 'partial_tp' });
    expect(resultFill(draft({ entry: '4000' }), 'full_tp')).toEqual({ result: 'full_tp' });
  });
});

describe('extra POIs', () => {
  it('meets the POI check when only an extra POI has a type', () => {
    const d = draft({ poiType: null, extraPois: [{ tf: '', type: 'BSLQ', flipZone: false }] });
    expect(withAutoChecks(d, []).checkPoi).toBe(true);
    expect(withAutoChecks(draft({ poiType: null }), []).checkPoi).toBe(false);
  });

  it('saves filled extra POIs and drops empty rows', () => {
    const cols = toColumns(
      draft({
        orderType: 'sell_limit',
        entry: '4000',
        extraPois: [
          { tf: '5m', type: 'OB', flipZone: true },
          { tf: '', type: null, flipZone: false },
          { tf: '', type: 'BSLQ', flipZone: false },
        ],
      }),
      day,
    );
    expect(cols.extra_pois).toEqual([
      { tf: '5m', type: 'OB', flip_zone: true },
      { tf: null, type: 'BSLQ', flip_zone: false },
    ]);
  });
});

describe('riskPercentForDollars', () => {
  it('turns a dollar risk into a % of the balance', () => {
    expect(riskPercentForDollars('1000', 100000)).toBe('1');
    expect(riskPercentForDollars('1,234', 100000)).toBe('1.234');
    expect(riskPercentForDollars('500', 50000)).toBe('1');
  });

  it('is empty without a balance or a positive amount', () => {
    expect(riskPercentForDollars('1000', null)).toBe('');
    expect(riskPercentForDollars('', 100000)).toBe('');
    expect(riskPercentForDollars('0', 100000)).toBe('');
  });
});

describe('followed plan', () => {
  it('saves a trade with a mistake tagged as not following the plan', () => {
    const base = { ...draft(), orderType: 'sell_limit' as const, entry: '4000' };
    expect(toColumns({ ...base, followedPlan: true, mistakeIds: ['m'] }, day).followed_plan).toBe(
      false,
    );
    expect(toColumns({ ...base, followedPlan: true, mistakeIds: [] }, day).followed_plan).toBe(
      true,
    );
    expect(toColumns({ ...base, followedPlan: null, mistakeIds: [] }, day).followed_plan).toBe(
      null,
    );
  });
});

describe('flip zone', () => {
  it('starts unticked and saves with the trade', () => {
    const d = draft();
    expect(d.poiFlipZone).toBe(false);
    const cols = toColumns(
      { ...d, orderType: 'sell_limit', entry: '4000', poiFlipZone: true },
      day,
    );
    expect(cols.poi_flip_zone).toBe(true);
  });
});

describe('no POI, riding the trend on the open', () => {
  it('meets the POI check without a POI type', () => {
    expect(withAutoChecks(draft(), []).checkPoi).toBe(false);
    expect(withAutoChecks(draft({ openMomentum: true }), []).checkPoi).toBe(true);
  });

  it('saves the flag and drops any POI picked before the box was ticked', () => {
    const cols = toColumns(
      {
        ...draft(),
        orderType: 'sell_limit',
        entry: '4000',
        openMomentum: true,
        poiType: 'FVG',
        poiFlipZone: true,
        extraPois: [{ tf: '5m', type: 'OB', flipZone: false }],
      },
      day,
    );
    expect(cols).toMatchObject({
      open_momentum: true,
      poi_tf: null,
      poi_type: null,
      poi_flip_zone: false,
      extra_pois: [],
    });
  });
});
