import { shiftIsoDays, zonedToUtc } from '../../domain/time';
import type { Grade, Result } from '../../domain/trade';

export type ResultFilter = Result | 'open';

export interface TradeFilters {
  mode: 'live' | 'backtest';
  account: string | null;
  results: ResultFilter[];
  ratings: Grade[];
  killzone: string | null;
  from: string | null;
  to: string | null;
  imported: boolean;
  sort: 'desc' | 'asc';
  /** Backtest only: sort and date-filter by when the trade was logged, not the trade's time. */
  byLogged: boolean;
}

export const EMPTY_FILTERS: TradeFilters = {
  mode: 'live',
  account: null,
  results: [],
  ratings: [],
  killzone: null,
  from: null,
  to: null,
  imported: false,
  sort: 'desc',
  byLogged: false,
};

const RESULT_VALUES: ResultFilter[] = [
  'open',
  'full_tp',
  'partial_tp',
  'be',
  'partial_sl',
  'full_sl',
  'cancelled',
  'missed',
];
const GRADE_VALUES: Grade[] = ['A+', 'A', 'B', 'C', 'F'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const list = <T extends string>(raw: string | null, allowed: T[]): T[] =>
  (raw ?? '').split(',').filter((v): v is T => (allowed as string[]).includes(v));

export function parseFilters(params: URLSearchParams): TradeFilters {
  const date = (k: string) => {
    const v = params.get(k);
    return v && DATE.test(v) ? v : null;
  };
  return {
    mode: params.get('mode') === 'backtest' ? 'backtest' : 'live',
    account: params.get('account') || null,
    results: list(params.get('result'), RESULT_VALUES),
    ratings: list(params.get('rating'), GRADE_VALUES),
    killzone: params.get('killzone') || null,
    from: date('from'),
    to: date('to'),
    imported: params.get('imported') === '1',
    sort: params.get('sort') === 'asc' ? 'asc' : 'desc',
    byLogged: params.get('order') === 'logged',
  };
}

export function filtersToParams(f: TradeFilters): Record<string, string> {
  const out: Record<string, string> = {};
  if (f.mode === 'backtest') out.mode = 'backtest';
  if (f.account) out.account = f.account;
  if (f.results.length) out.result = f.results.join(',');
  if (f.ratings.length) out.rating = f.ratings.join(',');
  if (f.killzone) out.killzone = f.killzone;
  if (f.from) out.from = f.from;
  if (f.to) out.to = f.to;
  if (f.imported) out.imported = '1';
  if (f.sort === 'asc') out.sort = 'asc';
  if (f.byLogged) out.order = 'logged';
  return out;
}

export function activeFilterCount(f: TradeFilters): number {
  return (
    (f.account ? 1 : 0) +
    (f.results.length ? 1 : 0) +
    (f.ratings.length ? 1 : 0) +
    (f.killzone ? 1 : 0) +
    (f.from || f.to ? 1 : 0) +
    (f.imported ? 1 : 0)
  );
}

/** True when the list sorts and date-filters by when trades were logged. */
export function usesLoggedDate(f: Pick<TradeFilters, 'mode' | 'byLogged'>): boolean {
  return f.mode === 'backtest' && f.byLogged;
}

/**
 * The From/To dates (Philippine days) as UTC bounds on when a trade was logged: from the start
 * of From up to, not including, the start of the day after To.
 */
export function loggedBounds(
  from: string | null,
  to: string | null,
): { gte: string | null; lt: string | null } {
  return {
    gte: from ? zonedToUtc(from, '00:00') : null,
    lt: to ? shiftIsoDays(zonedToUtc(to, '00:00'), 1) : null,
  };
}

export function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** Orders by the trade's own date and time, or with `byLogged` by when it was journaled. */
export function sortTrades<
  T extends { opened_at: string | null; created_at: string; trading_day: { date: string } },
>(trades: T[], dir: 'asc' | 'desc', byLogged = false): T[] {
  const key = (t: T) =>
    byLogged ? t.created_at : `${t.trading_day.date} ${t.opened_at ?? t.created_at}`;
  const sorted = [...trades].sort((a, b) => key(a).localeCompare(key(b)));
  return dir === 'asc' ? sorted : sorted.reverse();
}
