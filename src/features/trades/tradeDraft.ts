import type { Tag, TradeColumns, TradeDetail, TradingDay } from '../../data/types';
import { dateIn, timeIn, zonedToUtc } from '../../domain/time';
import {
  DEFAULT_RISK_PERCENT,
  DEFAULT_SYMBOL,
  directionFor,
  distance,
  estimatePnl,
  fromPips,
  levelSideOk,
  missedChecks,
  ratingFor,
  rFromResult,
  riskAmount,
  riskReward,
  isFilled,
  lotForRisk,
  rMultiple,
  slDistanceForRisk,
  slFromDistance,
  TARGET_RR,
  toPips,
  tpFromDistance,
  type Bias,
  type Checks,
  type Direction,
  type Grade,
  type OrderType,
  type Result,
} from '../../domain/trade';
import { parseNumber } from '../../lib/format';

export type DistUnit = '$' | 'pips';

export interface Level {
  price: string;
  dist: string;
  unit: DistUnit;
  source: 'price' | 'dist';
}

export interface TradeDraft {
  symbol: string;
  orderType: OrderType;
  chosenDirection: Direction | null;
  lot: string;
  riskPercent: string;
  /** The RR the TP is placed at; editing it moves the TP. Not stored: the levels hold it. */
  targetRr: string;
  entry: string;
  sl: Level;
  tp: Level;
  tradeBias: Bias | null;
  poiTf: string;
  outcomeTf: string;
  /** Timeframes of the HTF/MTF/LTF chart slots. */
  htfTf: string;
  mtfTf: string;
  ltfTf: string;
  poiType: string | null;
  /** POIs after the first, each with its own timeframe and type. */
  extraPois: { tf: string; type: string | null; flipZone: boolean }[];
  poiNote: string;
  poiFlipZone: boolean;
  /** No POI: the trade rides the momentum off the session open, which meets the POI check. */
  openMomentum: boolean;
  secondaryPoiIds: string[];
  confluenceIds: string[];
  entryModel: string;
  entriesExits: string;
  killzone: string | null;
  checkBias: boolean;
  checkPoi: boolean;
  checkEntryModel: boolean;
  checkKillzone: boolean;
  checkRr: boolean;
  openedTime: string;
  closedDate: string;
  closedTime: string;
  preJournal: string;
  postJournal: string;
  postNotes: string;
  preEmotionIds: string[];
  postEmotionIds: string[];
  result: Result | null;
  exitPrice: string;
  pnl: string;
  fees: string;
  swap: string;
  rOverride: string;
  mistakeIds: string[];
  followedPlan: boolean | null;
  managementIds: string[];
  notes: string;
}

const emptyLevel = (unit: DistUnit): Level => ({ price: '', dist: '', unit, source: 'price' });

/**
 * A change to the trade's LTF carries the outcome timeframe with it while the two still match,
 * so the outcome defaults to the trade's LTF but keeps a timeframe picked for it on purpose.
 */
export function followLtf(d: TradeDraft, patch: Partial<TradeDraft>): Partial<TradeDraft> {
  if (patch.ltfTf === undefined || 'outcomeTf' in patch || d.outcomeTf !== d.ltfTf) return patch;
  return { ...patch, outcomeTf: patch.ltfTf };
}

/** A new trade's chart timeframes start from the day's trend bias timeframes. */
export function newDraft(
  day: Pick<TradingDay, 'date' | 'is_backtest'> &
    Partial<Pick<TradingDay, 'htf_tf' | 'mtf_tf' | 'ltf_tf'>>,
  unit: DistUnit = '$',
  now = new Date(),
): TradeDraft {
  const isToday = !day.is_backtest && dateIn(now) === day.date;
  return {
    symbol: DEFAULT_SYMBOL,
    orderType: 'market',
    chosenDirection: null,
    lot: '',
    riskPercent: String(DEFAULT_RISK_PERCENT),
    targetRr: String(TARGET_RR),
    entry: '',
    sl: emptyLevel(unit),
    tp: emptyLevel(unit),
    tradeBias: null,
    poiTf: '15m',
    outcomeTf: day.ltf_tf || '5m',
    htfTf: day.htf_tf || '1h',
    mtfTf: day.mtf_tf || '15m',
    ltfTf: day.ltf_tf || '5m',
    poiType: null,
    extraPois: [],
    poiNote: '',
    poiFlipZone: false,
    openMomentum: false,
    secondaryPoiIds: [],
    confluenceIds: [],
    entryModel: '',
    entriesExits: '',
    killzone: null,
    checkBias: false,
    checkPoi: false,
    checkEntryModel: false,
    checkKillzone: true,
    checkRr: true,
    openedTime: isToday ? timeIn(now) : '',
    closedDate: '',
    closedTime: '',
    preJournal: '',
    postJournal: '',
    postNotes: '',
    preEmotionIds: [],
    postEmotionIds: [],
    result: null,
    exitPrice: '',
    pnl: '',
    fees: '',
    swap: '',
    rOverride: '',
    mistakeIds: [],
    followedPlan: null,
    managementIds: [],
    notes: '',
  };
}

const str = (n: number | null | undefined) => (n == null ? '' : String(n));

export function draftFromTrade(t: TradeDetail, tags: Tag[], unit: DistUnit = '$'): TradeDraft {
  const kindOf = new Map(tags.map((tag) => [tag.id, tag.kind]));
  const linked = (kind: Tag['kind']) =>
    t.trade_tags.map((l) => l.tag_id).filter((id) => kindOf.get(id) === kind);
  const emotions = (phase: 'pre' | 'post') =>
    t.journal_emotions.filter((e) => e.phase === phase).map((e) => e.tag_id);

  return {
    symbol: t.symbol,
    orderType: t.order_type,
    chosenDirection: t.direction,
    lot: str(t.lot_size),
    riskPercent: str(t.risk_percent),
    targetRr: String(riskReward(t.entry, t.sl, t.tp) ?? TARGET_RR),
    entry: str(t.entry),
    sl: { price: str(t.sl), dist: '', unit, source: 'price' },
    tp: { price: str(t.tp), dist: '', unit, source: 'price' },
    tradeBias: t.trade_bias,
    poiTf: t.poi_tf ?? '',
    outcomeTf: t.outcome_tf ?? t.ltf_chart_tf ?? '15m',
    htfTf: t.htf_chart_tf ?? '4h',
    mtfTf: t.mtf_chart_tf ?? '1h',
    ltfTf: t.ltf_chart_tf ?? '15m',
    poiType: t.poi_type,
    extraPois: (t.extra_pois ?? []).map((p) => ({
      tf: p.tf ?? '',
      type: p.type,
      flipZone: p.flip_zone ?? false,
    })),
    poiNote: t.poi_note ?? '',
    poiFlipZone: t.poi_flip_zone ?? false,
    openMomentum: t.open_momentum ?? false,
    secondaryPoiIds: linked('secondary_poi'),
    confluenceIds: linked('confluence'),
    entryModel: t.entry_model ?? '',
    entriesExits: t.entries_exits ?? '',
    killzone: t.killzone,
    checkBias: t.check_bias,
    checkPoi: t.check_poi,
    checkEntryModel: t.check_entry_model,
    checkKillzone: t.check_killzone,
    checkRr: t.check_rr,
    openedTime: t.opened_at ? timeIn(new Date(t.opened_at)) : '',
    closedDate: t.closed_at ? dateIn(new Date(t.closed_at)) : '',
    closedTime: t.closed_at ? timeIn(new Date(t.closed_at)) : '',
    preJournal: t.pre_journal ?? '',
    postJournal: t.post_journal ?? '',
    postNotes: t.post_notes ?? '',
    preEmotionIds: emotions('pre'),
    postEmotionIds: emotions('post'),
    result: t.result,
    exitPrice: str(t.exit_price),
    pnl: str(t.pnl),
    fees: str(t.fees),
    swap: str(t.swap),
    rOverride: '',
    mistakeIds: linked('mistake'),
    followedPlan: t.followed_plan,
    managementIds: linked('management'),
    notes: t.notes ?? '',
  };
}

function distDollars(level: Level, symbol: string): number | null {
  const n = parseNumber(level.dist);
  if (n == null) return null;
  return level.unit === 'pips' ? fromPips(n, symbol) : n;
}

export function levelPrice(
  level: Level,
  kind: 'sl' | 'tp',
  entry: number | null,
  dir: Direction | null,
  symbol: string,
): number | null {
  if (level.source === 'price') return parseNumber(level.price);
  const d = distDollars(level, symbol);
  if (d == null || entry == null || dir == null) return null;
  return kind === 'sl'
    ? slFromDistance(entry, d, dir, symbol)
    : tpFromDistance(entry, d, dir, symbol);
}

/** The distance to show in the level's unit, derived when the user typed a price. */
export function levelDistText(level: Level, entry: number | null, symbol: string): string {
  if (level.source === 'dist') return level.dist;
  const p = parseNumber(level.price);
  if (p == null || entry == null) return '';
  const d = distance(entry, p, symbol);
  return String(level.unit === 'pips' ? toPips(d, symbol) : d);
}

/** The price to show, derived when the user typed a distance. */
export function levelPriceText(
  level: Level,
  kind: 'sl' | 'tp',
  entry: number | null,
  dir: Direction | null,
  symbol: string,
): string {
  if (level.source === 'price') return level.price;
  const p = levelPrice(level, kind, entry, dir, symbol);
  return p == null ? '' : String(p);
}

export function switchUnit(level: Level, unit: DistUnit, symbol: string): Level {
  if (level.unit === unit) return level;
  if (level.source === 'price') return { ...level, unit };
  const d = distDollars(level, symbol);
  if (d == null) return { ...level, unit, dist: '' };
  return { ...level, unit, dist: String(unit === 'pips' ? toPips(d, symbol) : d) };
}

function distLevel(dollars: number, unit: DistUnit, symbol: string): Level {
  return {
    price: '',
    dist: String(unit === 'pips' ? toPips(dollars, symbol) : dollars),
    unit,
    source: 'dist',
  };
}

/** The RR the TP is placed at: the typed target, or 2 when it's blank or not a number. */
export function targetRrOf(d: Pick<TradeDraft, 'targetRr'>): number {
  const rr = parseNumber(d.targetRr);
  return rr != null && rr > 0 ? rr : TARGET_RR;
}

/** A level's distance from entry in dollars: the distance typed, or from its price and entry. */
function levelDollars(d: TradeDraft, kind: 'sl' | 'tp'): number | null {
  const level = d[kind];
  if (level.source === 'dist') return distDollars(level, d.symbol);
  const x = derive(d);
  return kind === 'sl' ? x.slDist : x.tpDist;
}

const tpAt = (d: TradeDraft, slDist: number): Level =>
  distLevel(Math.round(slDist * targetRrOf(d) * 100) / 100, d.tp.unit, d.symbol);

/**
 * The SL anchors the trade: after it changes, the lot risks the risk % of the balance and the
 * TP sits at the target RR. Leaves out what it can't work out yet.
 */
export function anchorToSl(d: TradeDraft, balance: number | null): Partial<TradeDraft> {
  const slDist = levelDollars(d, 'sl');
  if (slDist == null || slDist <= 0) return {};
  const pct = parseNumber(d.riskPercent);
  const lot = balance != null && pct != null ? lotForRisk(balance, pct, slDist, d.symbol) : null;
  return { tp: tpAt(d, slDist), ...(lot != null && { lot: String(lot) }) };
}

/** After the RR changes: the TP moves to that RR from the SL. */
export function tpForTargetRr(d: TradeDraft): Partial<TradeDraft> {
  const slDist = levelDollars(d, 'sl');
  return slDist != null && slDist > 0 ? { tp: tpAt(d, slDist) } : {};
}

/** After the risk % changes: the lot re-sizes to it, keeping the SL. */
export function lotForRiskPercent(d: TradeDraft, balance: number | null): Partial<TradeDraft> {
  const slDist = levelDollars(d, 'sl');
  const pct = parseNumber(d.riskPercent);
  if (balance == null || pct == null || slDist == null) return {};
  const lot = lotForRisk(balance, pct, slDist, d.symbol);
  return lot != null ? { lot: String(lot) } : {};
}

/**
 * The risk % for a dollar amount typed against the balance, to the 3 decimals the column keeps.
 * Empty when either side is missing or not positive.
 */
export function riskPercentForDollars(dollars: string, balance: number | null): string {
  const amount = parseNumber(dollars);
  if (amount == null || amount <= 0 || balance == null || balance <= 0) return '';
  return String(Math.round((amount / balance) * 100 * 1000) / 1000);
}

/** After the TP is typed by hand: the target RR follows the levels. */
export function targetRrFromLevels(d: TradeDraft): Partial<TradeDraft> {
  const sl = levelDollars(d, 'sl');
  const tp = levelDollars(d, 'tp');
  if (sl == null || tp == null || sl <= 0 || tp <= 0) return {};
  return { targetRr: String(Math.round((tp / sl) * 100) / 100) };
}

/**
 * SL and TP sized from the lot and risk %: the SL risks that share of the account balance, the
 * TP sits at the target RR. Null when anything is missing.
 */
export function sizeLevels(d: TradeDraft, balance: number | null): Partial<TradeDraft> | null {
  const lot = parseNumber(d.lot);
  const pct = parseNumber(d.riskPercent);
  if (balance == null || lot == null || pct == null) return null;
  const slDist = slDistanceForRisk(balance, pct, lot, d.symbol);
  if (slDist == null) return null;
  const tpDist = Math.round(slDist * targetRrOf(d) * 100) / 100;
  return {
    sl: distLevel(slDist, d.sl.unit, d.symbol),
    tp: distLevel(tpDist, d.tp.unit, d.symbol),
  };
}

export interface Derived {
  direction: Direction | null;
  entry: number | null;
  sl: number | null;
  tp: number | null;
  slDist: number | null;
  tpDist: number | null;
  rr: number | null;
  lot: number | null;
  risk: number | null;
  checks: Checks;
  rating: Grade;
  missed: string[];
  warnings: string[];
  exit: number | null;
  rComputed: number | null;
  r: number | null;
  pnlEstimate: number | null;
  filled: boolean;
}

export function derive(d: TradeDraft, initialSl: number | null = null): Derived {
  const direction = directionFor(d.orderType, d.chosenDirection);
  const entry = parseNumber(d.entry);
  const sl = levelPrice(d.sl, 'sl', entry, direction, d.symbol);
  const tp = levelPrice(d.tp, 'tp', entry, direction, d.symbol);
  const slDist = entry != null && sl != null ? distance(entry, sl, d.symbol) : null;
  const tpDist = entry != null && tp != null ? distance(entry, tp, d.symbol) : null;
  const rr = riskReward(entry, sl, tp);
  const lot = parseNumber(d.lot);
  const risk =
    entry != null && sl != null && lot != null ? riskAmount(entry, sl, lot, d.symbol) : null;
  const checks: Checks = {
    check_bias: d.checkBias,
    check_poi: d.checkPoi,
    check_entry_model: d.checkEntryModel,
    check_killzone: d.checkKillzone,
    check_rr: d.checkRr,
  };

  const warnings: string[] = [];
  if (direction && entry != null) {
    if (sl != null && sl !== entry && !levelSideOk('sl', entry, sl, direction))
      warnings.push(`SL is on the wrong side of entry for a ${direction}.`);
    if (tp != null && tp !== entry && !levelSideOk('tp', entry, tp, direction))
      warnings.push(`TP is on the wrong side of entry for a ${direction}.`);
  }
  if (rr != null && rr < 2) warnings.push(`RR is ${rr}, under 2.`);

  const filled = isFilled(d.result);
  const exit = filled ? parseNumber(d.exitPrice) : null;
  const riskSl = initialSl ?? sl;
  let rComputed: number | null = null;
  if (filled && exit != null && entry != null && riskSl != null && direction) {
    rComputed = rMultiple(entry, riskSl, exit, direction);
  } else if (d.result && filled) {
    const initialRr = riskReward(entry, riskSl, tp);
    rComputed = rFromResult(d.result, initialRr);
  }
  const override = parseNumber(d.rOverride);
  const pnlEstimate =
    filled && exit != null && entry != null && lot != null && direction
      ? estimatePnl(entry, exit, lot, direction, d.symbol)
      : null;

  return {
    direction,
    entry,
    sl,
    tp,
    slDist,
    tpDist,
    rr,
    lot,
    risk,
    checks,
    rating: ratingFor(checks),
    missed: missedChecks(checks),
    warnings,
    exit,
    rComputed,
    r: filled && d.result ? (override ?? rComputed) : null,
    pnlEstimate,
    filled,
  };
}

export function validate(d: TradeDraft): string[] {
  const errors: string[] = [];
  if (!directionFor(d.orderType, d.chosenDirection)) errors.push('Pick Buy or Sell.');
  if (parseNumber(d.entry) == null) errors.push('Enter the entry price.');
  if (d.closedTime && !d.closedDate) errors.push('Add the exit date.');
  return errors;
}

/**
 * The setup checklist follows the trade's own fields: its trend bias matches one of the day's,
 * a POI type (or no POI, riding the trend on the open), an entry model and a killzone are picked, and the RR is 2 or more.
 */
export function withAutoChecks(d: TradeDraft, dayBiases: (Bias | null)[]): TradeDraft {
  const rr = derive(d).rr;
  return {
    ...d,
    checkBias: d.tradeBias != null && dayBiases.includes(d.tradeBias),
    checkPoi: d.openMomentum || !!d.poiType || d.extraPois.some((p) => !!p.type),
    checkEntryModel: d.confluenceIds.length > 0,
    checkKillzone: !!d.killzone,
    checkRr: rr != null && rr >= 2,
  };
}

/**
 * New trades must be A+ (every setup check met). Kept out of `validate` so the Keep import and
 * edits to older trades keep what they were journaled with.
 */
export function newTradeErrors(d: TradeDraft): string[] {
  const errors: string[] = [];
  const unchecked = missedChecks({
    check_bias: d.checkBias,
    check_poi: d.checkPoi,
    check_entry_model: d.checkEntryModel,
    check_killzone: d.checkKillzone,
    check_rr: d.checkRr,
  });
  if (unchecked.length) {
    errors.push(`Only A+ setups go in (missing: ${unchecked.join(', ')}).`);
  }
  return errors;
}

const text = (s: string) => (s.trim() === '' ? null : s.trim());

export function toColumns(
  d: TradeDraft,
  day: Pick<TradingDay, 'id' | 'date'>,
  initialSl: number | null = null,
): Omit<TradeColumns, 'mt5_position_id' | 'is_imported' | 'trade_management'> {
  const x = derive(d, initialSl);
  if (!x.direction) throw new Error('Trade has no direction');
  const filled = x.filled;
  return {
    trading_day_id: day.id,
    symbol: d.symbol,
    order_type: d.orderType,
    direction: x.direction,
    lot_size: x.lot,
    risk_percent: parseNumber(d.riskPercent),
    entry: x.entry,
    sl: x.sl,
    tp: x.tp,
    trade_bias: d.tradeBias,
    // A no-POI trade keeps no POI fields, whatever was picked before the box was ticked.
    poi_tf: d.openMomentum ? null : text(d.poiTf),
    outcome_tf: text(d.outcomeTf),
    htf_chart_tf: text(d.htfTf),
    mtf_chart_tf: text(d.mtfTf),
    ltf_chart_tf: text(d.ltfTf),
    poi_type: d.openMomentum ? null : d.poiType,
    extra_pois: d.openMomentum
      ? []
      : d.extraPois
          .filter((p) => p.type || p.tf)
          .map((p) => ({ tf: text(p.tf), type: p.type, flip_zone: p.flipZone })),
    poi_note: text(d.poiNote),
    poi_flip_zone: d.openMomentum ? false : d.poiFlipZone,
    open_momentum: d.openMomentum,
    entry_model: text(d.entryModel),
    entries_exits: text(d.entriesExits),
    killzone: d.killzone,
    notes: text(d.notes),
    pre_journal: text(d.preJournal),
    post_journal: text(d.postJournal),
    post_notes: text(d.postNotes),
    result: d.result,
    opened_at: d.openedTime ? zonedToUtc(day.date, d.openedTime) : null,
    closed_at:
      filled && d.closedDate && d.closedTime ? zonedToUtc(d.closedDate, d.closedTime) : null,
    exit_price: x.exit,
    pnl: filled ? parseNumber(d.pnl) : null,
    fees: filled ? parseNumber(d.fees) : null,
    swap: filled ? parseNumber(d.swap) : null,
    r_multiple: x.r,
    rating: x.rating,
    ...x.checks,
    // A trade with a mistake tagged didn't follow the plan.
    followed_plan: d.mistakeIds.length ? false : d.followedPlan,
  };
}

export function linkIds(d: TradeDraft, isBacktest: boolean) {
  return {
    tagIds: [...d.secondaryPoiIds, ...d.confluenceIds, ...d.mistakeIds, ...d.managementIds],
    pre: isBacktest ? [] : d.preEmotionIds,
    post: isBacktest ? [] : d.postEmotionIds,
  };
}

/**
 * Picking Full TP, Full SL or BE fills the exit price (TP, SL or entry) and the P&L those imply
 * from the Order fields. R follows from the exit on its own. Other results change nothing.
 */
export function resultFill(d: TradeDraft, result: Result | null): Partial<TradeDraft> {
  const x = derive(d);
  const exit =
    result === 'full_tp' ? x.tp : result === 'full_sl' ? x.sl : result === 'be' ? x.entry : null;
  if (exit == null) return { result };
  const pnl =
    result === 'be'
      ? 0
      : x.entry != null && x.lot != null && x.direction
        ? estimatePnl(x.entry, exit, x.lot, x.direction, d.symbol)
        : null;
  return {
    result,
    exitPrice: String(exit),
    rOverride: '',
    ...(pnl != null ? { pnl: String(pnl) } : {}),
  };
}
