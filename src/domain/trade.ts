export type Direction = 'buy' | 'sell';
export type OrderType = 'market' | 'buy_limit' | 'sell_limit';
export type Bias = 'bullish' | 'bearish' | 'consolidating';
export type Result =
  'full_tp' | 'partial_tp' | 'be' | 'partial_sl' | 'full_sl' | 'cancelled' | 'missed';
export type Outcome = 'win' | 'loss' | 'breakeven' | 'cancelled' | 'missed';
export type Grade = 'A+' | 'A' | 'B' | 'C' | 'F';

export interface SymbolSpec {
  pipSize: number;
  digits: number;
  contractSize: number;
}

export const SYMBOLS: Record<string, SymbolSpec> = {
  XAUUSD: { pipSize: 0.1, digits: 2, contractSize: 100 },
};

export const DEFAULT_SYMBOL = 'XAUUSD';

export function specFor(symbol: string): SymbolSpec {
  return SYMBOLS[symbol] ?? SYMBOLS[DEFAULT_SYMBOL];
}

export const ORDER_TYPES: Record<OrderType, string> = {
  market: 'Market Execute',
  buy_limit: 'Buy Limit',
  sell_limit: 'Sell Limit',
};

export const BIASES: Record<Bias, string> = {
  bullish: 'Bullish',
  bearish: 'Bearish',
  consolidating: 'Consolidating',
};

export const RESULTS: Record<Result, string> = {
  full_tp: 'Full TP',
  partial_tp: 'Partial TP',
  be: 'BE',
  partial_sl: 'Partial SL',
  full_sl: 'Full SL',
  cancelled: 'Cancelled',
  missed: 'Missed',
};

export const DEFAULT_RISK_PERCENT = 1;
export const TARGET_RR = 2;

export const LOT_QUICK_PICKS = [0.67, 0.8, 1, 1.25, 1.33];

export function round(value: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round((value + Number.EPSILON * Math.sign(value)) * f) / f;
}

export function directionFor(orderType: OrderType, chosen: Direction | null): Direction | null {
  if (orderType === 'buy_limit') return 'buy';
  if (orderType === 'sell_limit') return 'sell';
  return chosen;
}

/** A trade's trend bias follows its side: buy → bullish, sell → bearish. */
export function biasForDirection(dir: Direction | null): Bias | null {
  return dir === 'buy' ? 'bullish' : dir === 'sell' ? 'bearish' : null;
}

/** A trade's trend bias options; consolidating is only for the day's bias. */
export const TRADE_BIASES: Bias[] = ['bullish', 'bearish'];

export function slFromDistance(
  entry: number,
  dist: number,
  dir: Direction,
  symbol = DEFAULT_SYMBOL,
): number {
  return round(dir === 'buy' ? entry - dist : entry + dist, specFor(symbol).digits);
}

export function tpFromDistance(
  entry: number,
  dist: number,
  dir: Direction,
  symbol = DEFAULT_SYMBOL,
): number {
  return round(dir === 'buy' ? entry + dist : entry - dist, specFor(symbol).digits);
}

export function distance(entry: number, price: number, symbol = DEFAULT_SYMBOL): number {
  return round(Math.abs(entry - price), specFor(symbol).digits);
}

export function toPips(dollars: number, symbol = DEFAULT_SYMBOL): number {
  return round(dollars / specFor(symbol).pipSize, 1);
}

export function fromPips(pips: number, symbol = DEFAULT_SYMBOL): number {
  return round(pips * specFor(symbol).pipSize, specFor(symbol).digits);
}

export function levelSideOk(
  kind: 'sl' | 'tp',
  entry: number,
  price: number,
  dir: Direction,
): boolean {
  const below = price < entry;
  const losingSideIsBelow = dir === 'buy';
  return kind === 'sl' ? below === losingSideIsBelow : below !== losingSideIsBelow;
}

export function riskReward(
  entry: number | null,
  sl: number | null,
  tp: number | null,
): number | null {
  if (entry == null || sl == null || tp == null) return null;
  const risk = Math.abs(entry - sl);
  if (risk === 0) return null;
  return round(Math.abs(tp - entry) / risk, 2);
}

export function rMultiple(
  entry: number,
  initialSl: number,
  exit: number,
  dir: Direction,
): number | null {
  const risk = Math.abs(entry - initialSl);
  if (risk === 0) return null;
  const move = dir === 'buy' ? exit - entry : entry - exit;
  return round(move / risk, 2);
}

export function estimatePnl(
  entry: number,
  exit: number,
  lots: number,
  dir: Direction,
  symbol = DEFAULT_SYMBOL,
): number {
  const move = dir === 'buy' ? exit - entry : entry - exit;
  return round(move * lots * specFor(symbol).contractSize, 2);
}

export function riskAmount(
  entry: number,
  sl: number,
  lots: number,
  symbol = DEFAULT_SYMBOL,
): number {
  return round(Math.abs(entry - sl) * lots * specFor(symbol).contractSize, 2);
}

export const CHECKS = {
  check_bias: 'Bias alignment',
  check_poi: 'High-probability POI',
  check_entry_model: 'Entry model (LQ sweep + MS)',
  check_killzone: 'Inside a killzone',
  check_rr: 'RR of 2 or more',
} as const;

export type CheckKey = keyof typeof CHECKS;

/** Stands in for the POI check on a trade that rides the trend on the open without a POI. */
export const OPEN_MOMENTUM_CHECK = 'Riding the trend on the open';

/** A check's label for this trade: the POI check reads as the momentum one on a no-POI trade. */
export function checkLabel(key: CheckKey, openMomentum = false): string {
  return key === 'check_poi' && openMomentum ? OPEN_MOMENTUM_CHECK : CHECKS[key];
}
export type Checks = Record<CheckKey, boolean>;

export const GRADES: Grade[] = ['A+', 'A', 'B', 'C', 'F'];

/** Unchecked count to grade: 0 A+, 1 A, 2 B, 3 C, 4 or 5 F. */
export function ratingFor(checks: Checks): Grade {
  const unchecked = (Object.keys(CHECKS) as CheckKey[]).filter((k) => !checks[k]).length;
  return GRADES[Math.min(unchecked, GRADES.length - 1)];
}

export function missedChecks(checks: Checks): string[] {
  return (Object.keys(CHECKS) as CheckKey[]).filter((k) => !checks[k]).map((k) => CHECKS[k]);
}

export function outcomeOf(result: Result): Outcome {
  switch (result) {
    case 'full_tp':
    case 'partial_tp':
      return 'win';
    case 'full_sl':
    case 'partial_sl':
      return 'loss';
    case 'be':
      return 'breakeven';
    case 'cancelled':
      return 'cancelled';
    case 'missed':
      return 'missed';
  }
}

/** Cancelled and missed setups never had a fill: no exit, P&L or R, and no win rate. */
export function isFilled(result: Result | null): boolean {
  return result !== 'cancelled' && result !== 'missed';
}

export function rFromResult(result: Result, rr: number | null): number | null {
  switch (result) {
    case 'full_tp':
      return rr;
    case 'full_sl':
      return -1;
    case 'be':
      return 0;
    default:
      return null;
  }
}

/** SL distance in price dollars that risks `riskPercent` of `balance` at `lots`. */
/**
 * The lot that risks `riskPercent` of the balance with an SL `slDist` dollars from entry, to the
 * nearest 0.01 lot (at least 0.01). Null when anything is missing.
 */
export function lotForRisk(
  balance: number,
  riskPercent: number,
  slDist: number,
  symbol = DEFAULT_SYMBOL,
): number | null {
  if (!(balance > 0) || !(riskPercent > 0) || !(slDist > 0)) return null;
  const exact = (balance * riskPercent) / 100 / (slDist * specFor(symbol).contractSize);
  return Math.max(0.01, round(exact, 2));
}

export function slDistanceForRisk(
  balance: number,
  riskPercent: number,
  lots: number,
  symbol = DEFAULT_SYMBOL,
): number | null {
  if (!(balance > 0) || !(riskPercent > 0) || !(lots > 0)) return null;
  const spec = specFor(symbol);
  const exact = (balance * riskPercent) / 100 / (lots * spec.contractSize);
  // Quick-pick lots like 0.67 and 1.33 stand for 2/3 and 4/3: snap to the nearest $0.50 when
  // within 1%, so they give 15 and 7.5 rather than 14.93 and 7.52.
  const snapped = Math.round(exact * 2) / 2;
  if (snapped > 0 && Math.abs(snapped - exact) / exact <= 0.01) return snapped;
  return round(exact, spec.digits);
}
