import { describe, expect, it } from 'vitest';
import { aggregateDays, monthGrid, parseMonth, shiftMonth, weekTotal } from './calendar';

describe('calendar', () => {
  it('builds Sunday-first weeks covering the month', () => {
    const weeks = monthGrid(2026, 11);
    expect(weeks[0][0]).toEqual({ date: '2026-11-01', inMonth: true, weekend: true });
    expect(weeks[0][1]).toEqual({ date: '2026-11-02', inMonth: true, weekend: false });
    expect(weeks[0][6]).toEqual({ date: '2026-11-07', inMonth: true, weekend: true });
    expect(weeks.at(-1)!.at(-1)!.date).toBe('2026-12-05');
    expect(weeks).toHaveLength(5);
    const dec = monthGrid(2026, 12);
    expect(dec[0][0]).toEqual({ date: '2026-11-29', inMonth: false, weekend: true });
  });

  it('parses and shifts months across year ends', () => {
    expect(parseMonth('2026-11', '2026-01-05')).toEqual({ year: 2026, month: 11 });
    expect(parseMonth('junk', '2026-01-05')).toEqual({ year: 2026, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
  });

  it('sums each date across accounts and colours it by result', () => {
    const aggs = aggregateDays([
      {
        id: 'a',
        date: '2026-11-12',
        trades: [{ result: 'cancelled', r_multiple: null, pnl: null }],
      },
      { id: 'b', date: '2026-11-12', trades: [{ result: 'be', r_multiple: 0, pnl: 0 }] },
      { id: 'c', date: '2026-11-13', trades: [{ result: 'full_tp', r_multiple: 2, pnl: 2000 }] },
      { id: 'd', date: '2026-11-10', trades: [{ result: 'full_sl', r_multiple: -1, pnl: -1000 }] },
      {
        id: 'e',
        date: '2026-11-09',
        trades: [{ result: 'cancelled', r_multiple: null, pnl: null }],
      },
    ]);
    expect(aggs.get('2026-11-12')).toEqual({
      dayIds: ['a', 'b'],
      count: 2,
      r: 0,
      pnl: 0,
      tone: 'neutral',
    });
    expect(aggs.get('2026-11-13')!.tone).toBe('profit');
    expect(aggs.get('2026-11-10')!.tone).toBe('loss');
    expect(aggs.get('2026-11-09')!.tone).toBe('muted');
    const week = monthGrid(2026, 11)[1];
    expect(weekTotal(week, aggs)).toEqual({ r: 1, pnl: 1000, count: 5 });
  });
});
