import { outcomeOf, round, type Result } from './trade.js';

export interface StatTrade {
  result: Result | null;
  r_multiple: number | null;
  pnl: number | null;
  fees?: number | null;
  swap?: number | null;
}

export interface Summary {
  count: number;
  open: number;
  cancelled: number;
  missed: number;
  wins: number;
  losses: number;
  breakeven: number;
  /** Closed trades that count for win rate: wins + losses + breakeven. */
  closed: number;
  winRate: number | null;
  totalR: number;
  avgR: number | null;
  avgWinR: number | null;
  avgLossR: number | null;
  expectancyR: number | null;
  profitFactor: number | null;
  netPnl: number;
  grossProfit: number;
  grossLoss: number;
  avgWin: number | null;
  avgLoss: number | null;
}

const avg = (xs: number[]) =>
  xs.length ? round(xs.reduce((a, b) => a + b, 0) / xs.length, 2) : null;

/** Net money for a trade: P&L plus fees and swap (both negative when they cost). */
export function netOf(t: StatTrade): number {
  return (t.pnl ?? 0) + (t.fees ?? 0) + (t.swap ?? 0);
}

export function summarize(trades: StatTrade[]): Summary {
  let open = 0;
  let cancelled = 0;
  let missed = 0;
  const wins: StatTrade[] = [];
  const losses: StatTrade[] = [];
  const be: StatTrade[] = [];
  for (const t of trades) {
    if (!t.result) open++;
    else {
      const o = outcomeOf(t.result);
      if (o === 'cancelled') cancelled++;
      else if (o === 'missed') missed++;
      else if (o === 'win') wins.push(t);
      else if (o === 'loss') losses.push(t);
      else be.push(t);
    }
  }
  const closed = [...wins, ...losses, ...be];
  const rs = closed.map((t) => t.r_multiple).filter((r): r is number => r != null);
  const winRs = wins.map((t) => t.r_multiple).filter((r): r is number => r != null);
  const lossRs = losses.map((t) => t.r_multiple).filter((r): r is number => r != null);
  const winMoney = wins.map(netOf);
  const lossMoney = losses.map(netOf);
  const grossProfit = round(
    closed
      .map(netOf)
      .filter((n) => n > 0)
      .reduce((a, b) => a + b, 0),
    2,
  );
  const grossLoss = round(
    closed
      .map(netOf)
      .filter((n) => n < 0)
      .reduce((a, b) => a + b, 0),
    2,
  );

  return {
    count: trades.length,
    open,
    cancelled,
    missed,
    wins: wins.length,
    losses: losses.length,
    breakeven: be.length,
    closed: closed.length,
    winRate: closed.length ? round((wins.length / closed.length) * 100, 1) : null,
    totalR: round(
      rs.reduce((a, b) => a + b, 0),
      2,
    ),
    avgR: avg(rs),
    avgWinR: avg(winRs),
    avgLossR: avg(lossRs),
    expectancyR: avg(rs),
    profitFactor: grossLoss < 0 ? round(grossProfit / Math.abs(grossLoss), 2) : null,
    netPnl: round(
      closed.map(netOf).reduce((a, b) => a + b, 0),
      2,
    ),
    grossProfit,
    grossLoss,
    avgWin: avg(winMoney),
    avgLoss: avg(lossMoney),
  };
}
