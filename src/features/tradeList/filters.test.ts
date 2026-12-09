import { describe, expect, it } from 'vitest';
import {
  activeFilterCount,
  EMPTY_FILTERS,
  filtersToParams,
  parseFilters,
  loggedBounds,
  sortTrades,
  usesLoggedDate,
  toggle,
} from './filters';

describe('trade filters', () => {
  it('round-trips through URL params', () => {
    const f = {
      ...EMPTY_FILTERS,
      mode: 'backtest' as const,
      account: 'a1',
      results: ['open' as const, 'full_tp' as const],
      ratings: ['A+' as const],
      killzone: 'NY open',
      from: '2026-11-01',
      to: '2026-11-30',
      imported: true,
      sort: 'asc' as const,
      byLogged: true,
    };
    expect(parseFilters(new URLSearchParams(filtersToParams(f)))).toEqual(f);
  });

  it('ignores junk values', () => {
    const f = parseFilters(
      new URLSearchParams('mode=x&result=full_tp,nope&rating=Z,B&from=yesterday&sort=up'),
    );
    expect(f).toEqual({ ...EMPTY_FILTERS, results: ['full_tp'], ratings: ['B'] });
  });

  it('keeps the default view param-free and counts active filters', () => {
    expect(filtersToParams(EMPTY_FILTERS)).toEqual({});
    expect(activeFilterCount({ ...EMPTY_FILTERS, from: '2026-11-01', killzone: 'NY open' })).toBe(
      2,
    );
  });

  it('toggles list values', () => {
    expect(toggle(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggle(['a', 'b'], 'a')).toEqual(['b']);
  });

  it('sorts by day then entry time, falling back to creation time', () => {
    const t = (id: string, date: string, opened: string | null) => ({
      id,
      opened_at: opened,
      created_at: `${date}T00:00:00Z`,
      trading_day: { date },
    });
    const rows = [
      t('b', '2026-11-12', '2026-11-12T14:00:00Z'),
      t('c', '2026-11-13', null),
      t('a', '2026-11-12', '2026-11-12T13:00:00Z'),
    ];
    expect(sortTrades(rows, 'desc').map((r) => r.id)).toEqual(['c', 'b', 'a']);
    expect(sortTrades(rows, 'asc').map((r) => r.id)).toEqual(['a', 'b', 'c']);
  });

  it('filters logged dates by whole Philippine days, backtest only', () => {
    expect(loggedBounds('2026-12-01', '2026-12-10')).toEqual({
      gte: '2026-11-30T16:00:00.000Z',
      lt: '2026-12-10T16:00:00.000Z',
    });
    expect(loggedBounds(null, null)).toEqual({ gte: null, lt: null });
    expect(usesLoggedDate({ mode: 'backtest', byLogged: true })).toBe(true);
    expect(usesLoggedDate({ mode: 'live', byLogged: true })).toBe(false);
  });

  it('can order by when the trade was logged instead', () => {
    const row = (id: string, date: string, created_at: string) => ({
      id,
      opened_at: `${date}T14:00:00Z`,
      created_at,
      trading_day: { date },
    });
    const rows = [
      row('old-trade-logged-last', '2024-03-01', '2026-12-10T09:00:00Z'),
      row('new-trade-logged-first', '2025-06-01', '2026-12-09T09:00:00Z'),
    ];
    expect(sortTrades(rows, 'desc', true).map((r) => r.id)).toEqual([
      'old-trade-logged-last',
      'new-trade-logged-first',
    ]);
    expect(sortTrades(rows, 'desc').map((r) => r.id)).toEqual([
      'new-trade-logged-first',
      'old-trade-logged-last',
    ]);
  });
});
