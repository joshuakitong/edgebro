import { describe, expect, it } from 'vitest';
import {
  dateFromTitle,
  parseBias,
  parseKeepNote,
  parseOrder,
  parsePoi,
  parseResult,
  parseTakeoutNote,
} from './parse';

const NOV_12 = `Trend bias:
HTF(4h)-bias: Bearish
MTF(1h)-bias: Consolidating
LTF(15m)-bias: Bearish
Note: CPI at 8:30 NY

Trade:
 - O: Sell Limit
 - LS: 1
 - E: 4012.5
 - SL: 10
 - TP: 20
TA:
 - B: Bearish
 - POI: 15m FVG, FGZ 0.618
 - EM: LQ + MS
 - EE: SL above the sweep high,
   TP at the 1h low
 - HTFC: yes
 - KZ: NY open
 - RR: 2
 - R: A+
Notes: limit never filled
Pre-Journal: Clean sweep of Asia high into the FVG.
Calm, patient.
Result: Cancelled
Post-Journal: Price ran without me.

Trade:
 - O: Market Execute sell
 - LS: 1
 - E: 4008.2
 - SL: 8
 - TP: 18.2
TA:
 - B: Bearish
 - POI: 15m OB
 - EM: MS
 - KZ: NY open
 - R: A-
Pre-Journal: Re-entry on the market shift.
Check-in Journal: Holding, swept again.
2nd Check-in: Hit 1R, moved SL to BE.
Result: BE
Post-Journal: Stopped at BE.`;

describe('parseKeepNote', () => {
  const e = parseKeepNote('Nov 12', NOV_12, new Date('2026-11-12T00:00:00Z'));

  it('reads the day: date from the title, three biases with timeframes, day note', () => {
    expect(e.date).toBe('2026-11-12');
    expect([e.htf, e.mtf, e.ltf]).toEqual([
      { tf: '4h', bias: 'bearish' },
      { tf: '1h', bias: 'consolidating' },
      { tf: '15m', bias: 'bearish' },
    ]);
    expect(e.dayNote).toBe('CPI at 8:30 NY');
    expect(e.warnings).toEqual([]);
  });

  it('reads the cancelled limit with Keep-style distances and every TA field', () => {
    expect(e.trades).toHaveLength(2);
    expect(e.trades[0]).toEqual({
      orderType: 'sell_limit',
      direction: 'sell',
      lot: 1,
      entry: 4012.5,
      sl: { value: 10, kind: 'dist' },
      tp: { value: 20, kind: 'dist' },
      bias: 'bearish',
      poiTf: '15m',
      poiType: 'FVG',
      poiNote: null,
      secondaryPoi: ['FGZ 0.618'],
      entryModel: 'LQ + MS',
      confluences: ['Liquidity sweep', 'Market shift'],
      entriesExits: 'SL above the sweep high,\nTP at the 1h low',
      biasAligned: true,
      killzone: 'NY open',
      notes: ['Keep rating: A+', 'limit never filled'],
      preJournal: 'Clean sweep of Asia high into the FVG.\nCalm, patient.',
      postJournal: 'Price ran without me.',
      checkins: [],
      result: 'cancelled',
    });
  });

  it('reads the BE re-entry with its check-ins', () => {
    const t = e.trades[1];
    expect([t.orderType, t.direction, t.result, t.poiType]).toEqual(['market', 'sell', 'be', 'OB']);
    expect(t.checkins.map((c) => c.body)).toEqual([
      'Holding, swept again.',
      'Hit 1R, moved SL to BE.',
    ]);
  });

  it('keeps prices as prices and unknown lines as notes, and warns on gaps', () => {
    const p = parseKeepNote(
      'Thursday',
      'Trade:\n- O: Buy Limit\n- E: 4000\n- SL: 3990\n- TP: 4020\nsomething odd here\n- KZ: none\nResult: maybe',
    );
    expect(p.trades[0].sl).toEqual({ value: 3990, kind: 'price' });
    expect(p.trades[0].notes).toEqual(['something odd here']);
    expect(p.trades[0].killzone).toBeNull();
    expect(p.warnings).toEqual(['Unread result "maybe"', 'No date in the title; pick one']);
  });
});

describe('field readers', () => {
  it('reads biases, orders and results loosely', () => {
    expect(['Bullish', 'bear', 'Consolidation', 'range', '??'].map(parseBias)).toEqual([
      'bullish',
      'bearish',
      'consolidating',
      'consolidating',
      null,
    ]);
    expect(parseOrder('Market Execute')).toEqual({ orderType: 'market', direction: null });
    expect(parseOrder('buy')).toEqual({ orderType: 'market', direction: 'buy' });
    expect(parseOrder('BL')).toEqual({ orderType: 'buy_limit', direction: 'buy' });
    expect(
      ['Full TP', 'TP hit', 'partial tp', 'BE', 'breakeven', 'SL', 'stopped out', 'Canceled'].map(
        parseResult,
      ),
    ).toEqual(['full_tp', 'full_tp', 'partial_tp', 'be', 'be', 'full_sl', 'full_sl', 'cancelled']);
  });

  it('splits POI into timeframe, type, secondary FGZ and the rest', () => {
    expect(parsePoi('1h OB + FGZ .768 near PDH')).toEqual({
      tf: '1h',
      type: 'OB',
      note: 'near PDH',
      secondary: ['FGZ 0.768'],
    });
  });

  it('reads dates from note titles', () => {
    expect(dateFromTitle('Nov 12', 2026)).toBe('2026-11-12');
    expect(dateFromTitle('November 13th, 2025 journal', 2026)).toBe('2025-11-13');
    expect(dateFromTitle('11/9', 2026)).toBe('2026-11-09');
    expect(dateFromTitle('2026-11-10 XAU', 2026)).toBe('2026-11-10');
    expect(dateFromTitle('Thursday', 2026)).toBeNull();
  });
});

describe('parseTakeoutNote', () => {
  it('skips trashed and empty notes and falls back to the creation date', () => {
    expect(parseTakeoutNote({ isTrashed: true, textContent: 'x' })).toBeNull();
    expect(parseTakeoutNote({ textContent: '  ' })).toBeNull();
    const e = parseTakeoutNote({
      title: '',
      textContent: 'Trade:\n- O: sell\n- E: 4000',
      createdTimestampUsec: Date.UTC(2026, 10, 9, 14) * 1000,
    })!;
    expect(e.date).toBe('2026-11-09');
    expect(e.warnings).toContain('Date taken from when the note was created; check it');
  });
});
