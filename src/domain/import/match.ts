import { dateIn } from '../time.js';
import { riskReward, rMultiple, type Direction, type Result } from '../trade.js';

export interface Deal {
  positionId: string;
  symbol: string;
  side: Direction;
  volume: number | null;
  openTime: string | null;
  openPrice: number | null;
  closeTime: string | null;
  closePrice: number | null;
  sl: number | null;
  tp: number | null;
  profit: number | null;
  commission: number | null;
  swap: number | null;
  status: 'open' | 'closed' | 'cancelled';
}

export interface CandidateTrade {
  id: string;
  symbol: string;
  direction: Direction;
  opened_at: string | null;
  entry: number | null;
  sl: number | null;
  tp: number | null;
  lot_size: number | null;
  mt5_position_id: string | null;
  result: Result | null;
  /** SL before any check-in moved it. */
  initial_sl: number | null;
}

export type Plan =
  | { kind: 'linked'; tradeId: string }
  | { kind: 'matched'; tradeId: string; minutesOff: number }
  | { kind: 'create' }
  | { kind: 'skip'; reason: string };

export const MATCH_WINDOW_MINUTES = 5;

const ALIASES: Record<string, string> = { GOLD: 'XAUUSD' };

/** Broker symbols carry suffixes like "XAUUSD.r" or "XAUUSDm"; journal symbols don't. */
export function normalizeSymbol(raw: string): string {
  const base = raw
    .trim()
    .toUpperCase()
    .split(/[.#_\s]/)[0];
  const known = ['XAUUSD', 'XAGUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'US30', 'NAS100', 'US100'];
  const prefix = known.find((k) => base.startsWith(k));
  return ALIASES[base] ?? prefix ?? base;
}

const minutesBetween = (a: string, b: string) =>
  Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 60_000;

export function planMatches(
  deals: Deal[],
  trades: CandidateTrade[],
  windowMinutes = MATCH_WINDOW_MINUTES,
): Map<string, Plan> {
  const plans = new Map<string, Plan>();
  const used = new Set<string>();
  const byPosition = new Map(
    trades.filter((t) => t.mt5_position_id).map((t) => [t.mt5_position_id!, t]),
  );

  for (const d of deals) {
    const linked = byPosition.get(d.positionId);
    if (linked) {
      plans.set(d.positionId, { kind: 'linked', tradeId: linked.id });
      used.add(linked.id);
    }
  }

  const pending = deals
    .filter((d) => !plans.has(d.positionId))
    .sort((a, b) => (a.openTime ?? '').localeCompare(b.openTime ?? ''));

  for (const d of pending) {
    if (!d.openTime) {
      plans.set(d.positionId, { kind: 'skip', reason: 'No open time' });
      continue;
    }
    const symbol = normalizeSymbol(d.symbol);
    const candidates = trades
      .filter(
        (t) =>
          !used.has(t.id) &&
          !t.mt5_position_id &&
          t.result !== 'missed' &&
          t.opened_at &&
          normalizeSymbol(t.symbol) === symbol &&
          t.direction === d.side &&
          minutesBetween(t.opened_at, d.openTime!) <= windowMinutes,
      )
      .map((t) => ({
        t,
        dt: minutesBetween(t.opened_at!, d.openTime!),
        dp: t.entry != null && d.openPrice != null ? Math.abs(t.entry - d.openPrice) : Infinity,
      }))
      .sort((a, b) => a.dt - b.dt || a.dp - b.dp);

    const best = candidates[0];
    if (best) {
      used.add(best.t.id);
      plans.set(d.positionId, {
        kind: 'matched',
        tradeId: best.t.id,
        minutesOff: Math.round(best.dt * 10) / 10,
      });
    } else {
      plans.set(d.positionId, { kind: 'create' });
    }
  }
  return plans;
}

/** Best guess at the result from the fill, used only when the journal has none. */
export function inferResult(
  d: Deal,
  entry: number | null,
  sl: number | null,
  tp: number | null,
): Result | null {
  if (d.status === 'cancelled') return 'cancelled';
  if (d.status !== 'closed' || d.closePrice == null) return null;
  const e = entry ?? d.openPrice;
  if (e == null) return null;
  const move = d.side === 'buy' ? d.closePrice - e : e - d.closePrice;
  const risk = sl != null ? Math.abs(e - sl) : null;
  const flat = risk ? Math.abs(move) <= risk * 0.1 : Math.abs(d.profit ?? move) < 1;
  if (flat) return 'be';
  const near = (level: number | null) =>
    level != null && Math.abs(d.closePrice! - level) <= Math.max(Math.abs(level - e) * 0.1, 0.5);
  if (move > 0) return near(tp) ? 'full_tp' : 'partial_tp';
  return near(sl) ? 'full_sl' : 'partial_sl';
}

export interface FillPatch {
  mt5_position_id: string;
  is_imported?: boolean;
  entry?: number;
  opened_at?: string;
  lot_size?: number;
  exit_price?: number | null;
  closed_at?: string | null;
  pnl?: number | null;
  fees?: number | null;
  swap?: number | null;
  result?: Result;
  r_multiple?: number | null;
}

/** What a broker deal fills in on a journaled trade. The journal's own plan is kept. */
export function fillFromDeal(d: Deal, t: CandidateTrade): FillPatch {
  const patch: FillPatch = { mt5_position_id: d.positionId };
  const entry = t.entry ?? d.openPrice;
  if (t.entry == null && d.openPrice != null) patch.entry = d.openPrice;
  if (!t.opened_at && d.openTime) patch.opened_at = d.openTime;
  if (t.lot_size == null && d.volume != null) patch.lot_size = d.volume;
  if (d.status === 'cancelled' && !t.result) patch.result = 'cancelled';
  if (d.status === 'closed') {
    patch.exit_price = d.closePrice;
    patch.closed_at = d.closeTime;
    patch.pnl = d.profit;
    patch.fees = d.commission;
    patch.swap = d.swap;
    const result = t.result ?? inferResult(d, entry, t.sl, t.tp);
    if (!t.result && result) patch.result = result;
    const riskSl = t.initial_sl ?? t.sl ?? d.sl;
    if (entry != null && riskSl != null && d.closePrice != null && result !== 'cancelled') {
      patch.r_multiple = rMultiple(entry, riskSl, d.closePrice, t.direction);
    }
  }
  return patch;
}

/** A new trade, marked imported, for a broker deal nobody journaled. */
export function draftFromDeal(d: Deal) {
  const result = inferResult(d, d.openPrice, d.sl, d.tp);
  return {
    date: d.openTime ? dateIn(new Date(d.openTime)) : null,
    columns: {
      symbol: normalizeSymbol(d.symbol),
      order_type: 'market' as const,
      direction: d.side,
      lot_size: d.volume,
      entry: d.openPrice,
      sl: d.sl,
      tp: d.tp,
      opened_at: d.openTime,
      closed_at: d.status === 'closed' ? d.closeTime : null,
      exit_price: d.status === 'closed' ? d.closePrice : null,
      pnl: d.status === 'closed' ? d.profit : null,
      fees: d.commission,
      swap: d.swap,
      result,
      r_multiple:
        d.openPrice != null && d.sl != null && d.closePrice != null && d.status === 'closed'
          ? rMultiple(d.openPrice, d.sl, d.closePrice, d.side)
          : null,
      check_rr: (riskReward(d.openPrice, d.sl, d.tp) ?? 0) >= 2,
      mt5_position_id: d.positionId,
      is_imported: true,
    },
  };
}
