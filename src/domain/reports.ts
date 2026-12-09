import { netOf, summarize, type StatTrade } from './stats.js';
import { CHECKS, isFilled, riskReward, round, type CheckKey } from './trade.js';
import { dateIn } from './time.js';

export interface ReportTrade extends StatTrade {
  id: string;
  date: string;
  opened_at: string | null;
  closed_at: string | null;
  entry: number | null;
  sl: number | null;
  tp: number | null;
  lot_size: number | null;
  rating: string | null;
  killzone: string | null;
  poi_type: string | null;
  /** Every POI type on the trade, the first one included; falls back to `poi_type`. */
  poiTypes?: string[];
  followed_plan: boolean | null;
  checks: Record<CheckKey, boolean>;
  tagIds: string[];
  preEmotionIds: string[];
  postEmotionIds: string[];
}

export interface EquityPoint {
  index: number;
  tradeId: string;
  at: string;
  pnl: number;
  balance: number;
}

const closedFirst = (a: ReportTrade, b: ReportTrade) =>
  (a.closed_at ?? a.opened_at ?? a.date).localeCompare(b.closed_at ?? b.opened_at ?? b.date);

/** Balance after each closed trade, in close order. */
export function equityCurve(trades: ReportTrade[], startBalance: number): EquityPoint[] {
  let balance = startBalance;
  return trades
    .filter((t) => t.result && isFilled(t.result))
    .sort(closedFirst)
    .map((t, i) => {
      const pnl = round(netOf(t), 2);
      balance = round(balance + pnl, 2);
      return {
        index: i + 1,
        tradeId: t.id,
        at: t.closed_at ?? t.opened_at ?? t.date,
        pnl,
        balance,
      };
    });
}

export function maxDrawdown(startBalance: number, curve: EquityPoint[]) {
  let peak = startBalance;
  let worst = 0;
  let worstPct = 0;
  for (const p of curve) {
    peak = Math.max(peak, p.balance);
    const dd = p.balance - peak;
    if (dd < worst) {
      worst = dd;
      worstPct = peak > 0 ? (dd / peak) * 100 : 0;
    }
  }
  return { amount: round(worst, 2), pct: round(worstPct, 2) };
}

export interface Headline {
  startBalance: number;
  endBalance: number;
  netPnl: number;
  returnPct: number | null;
  avgPlannedRr: number | null;
  expectancy: number | null;
  totalLots: number;
  best: number | null;
  worst: number | null;
  drawdown: { amount: number; pct: number };
}

export function headline(trades: ReportTrade[], startBalance: number): Headline {
  const curve = equityCurve(trades, startBalance);
  const s = summarize(trades);
  const filled = trades.filter((t) => t.result && isFilled(t.result));
  const rrs = filled
    .map((t) => riskReward(t.entry, t.sl, t.tp))
    .filter((r): r is number => r != null);
  const nets = filled.map(netOf);
  const end = curve.at(-1)?.balance ?? startBalance;
  return {
    startBalance,
    endBalance: end,
    netPnl: s.netPnl,
    returnPct: startBalance > 0 ? round(((end - startBalance) / startBalance) * 100, 2) : null,
    avgPlannedRr: rrs.length ? round(rrs.reduce((a, b) => a + b, 0) / rrs.length, 2) : null,
    expectancy: s.closed ? round(s.netPnl / s.closed, 2) : null,
    totalLots: round(
      filled.reduce((a, t) => a + (t.lot_size ?? 0), 0),
      2,
    ),
    best: nets.length ? Math.max(...nets) : null,
    worst: nets.length ? Math.min(...nets) : null,
    drawdown: maxDrawdown(startBalance, curve),
  };
}

export interface GroupRow {
  key: string;
  label: string;
  trades: number;
  closed: number;
  winRate: number | null;
  totalR: number;
  avgR: number | null;
  netPnl: number;
}

/** Splits trades into groups (a trade can sit in several) and summarizes each. */
export function groupStats(
  trades: ReportTrade[],
  keys: (t: ReportTrade) => string[],
  label: (key: string) => string = (k) => k,
): GroupRow[] {
  const groups = new Map<string, ReportTrade[]>();
  for (const t of trades) {
    for (const k of keys(t)) groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return [...groups.entries()]
    .map(([key, list]) => {
      const s = summarize(list);
      return {
        key,
        label: label(key),
        trades: list.length,
        closed: s.closed,
        winRate: s.winRate,
        totalR: s.totalR,
        avgR: s.avgR,
        netPnl: s.netPnl,
      };
    })
    .sort((a, b) => b.trades - a.trades || a.label.localeCompare(b.label));
}

export const missedCheckKeys = (t: ReportTrade): string[] =>
  (Object.keys(CHECKS) as CheckKey[]).filter((k) => !t.checks[k]);

/** FTMO resets the daily loss limit at midnight Prague time. */
const DAILY_RESET_TZ = 'Europe/Prague';

/**
 * The daily loss floor at each point of the curve (index 0 is the start): the balance the day
 * began with, less the max daily loss. A new day starts at midnight Prague time.
 */
export function dailyLossFloors(
  points: EquityPoint[],
  start: number,
  maxDailyLoss: number,
): number[] {
  const floors = [round(start - maxDailyLoss, 2)];
  let day = '';
  let dayStart = start;
  let prev = start;
  for (const p of points) {
    const d = dateIn(new Date(p.at), DAILY_RESET_TZ);
    if (d !== day) {
      day = d;
      dayStart = prev;
    }
    floors.push(round(dayStart - maxDailyLoss, 2));
    prev = p.balance;
  }
  return floors;
}
