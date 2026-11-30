import { summarize, type StatTrade } from '../../domain/stats';
import { round } from '../../domain/trade';

export type DayTone = 'profit' | 'loss' | 'neutral' | 'muted';

export interface DayCell {
  date: string;
  inMonth: boolean;
  weekend: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const isoDate = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

export function parseMonth(
  value: string | null,
  fallback: string,
): { year: number; month: number } {
  const v = value && /^\d{4}-\d{2}$/.test(value) ? value : fallback.slice(0, 7);
  const [year, month] = v.split('-').map(Number);
  return { year, month: Math.min(12, Math.max(1, month)) };
}

export function shiftMonth(year: number, month: number, delta: number) {
  const idx = year * 12 + (month - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}

export const monthKey = (year: number, month: number) => `${year}-${pad(month)}`;

/** Sunday-first weeks covering the whole month. */
export function monthGrid(year: number, month: number): DayCell[][] {
  const first = new Date(Date.UTC(year, month - 1, 1));
  const offset = first.getUTCDay();
  const start = Date.UTC(year, month - 1, 1 - offset);
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const weeks = Math.ceil((offset + daysInMonth) / 7);
  const out: DayCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const row: DayCell[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start + (w * 7 + i) * 86_400_000);
      row.push({
        date: isoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()),
        inMonth: d.getUTCMonth() + 1 === month,
        weekend: i === 0 || i === 6,
      });
    }
    out.push(row);
  }
  return out;
}

export interface DayAgg {
  dayIds: string[];
  count: number;
  r: number;
  pnl: number;
  tone: DayTone;
}

export function aggregateDays(
  days: { id: string; date: string; trades: StatTrade[] }[],
): Map<string, DayAgg> {
  const byDate = new Map<string, { ids: string[]; trades: StatTrade[] }>();
  for (const d of days) {
    const entry = byDate.get(d.date) ?? { ids: [], trades: [] };
    entry.ids.push(d.id);
    entry.trades.push(...d.trades);
    byDate.set(d.date, entry);
  }
  const out = new Map<string, DayAgg>();
  for (const [date, { ids, trades }] of byDate) {
    const s = summarize(trades);
    const tone: DayTone =
      s.closed === 0
        ? 'muted'
        : s.totalR > 0 || (s.totalR === 0 && s.netPnl > 0)
          ? 'profit'
          : s.totalR < 0 || s.netPnl < 0
            ? 'loss'
            : 'neutral';
    out.set(date, { dayIds: ids, count: trades.length, r: s.totalR, pnl: s.netPnl, tone });
  }
  return out;
}

export function weekTotal(week: DayCell[], aggs: Map<string, DayAgg>) {
  let r = 0;
  let pnl = 0;
  let count = 0;
  for (const c of week) {
    const a = aggs.get(c.date);
    if (!a || !c.inMonth) continue;
    r += a.r;
    pnl += a.pnl;
    count += a.count;
  }
  return { r: round(r, 2), pnl: round(pnl, 2), count };
}
