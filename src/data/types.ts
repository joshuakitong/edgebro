import type { Bias, Direction, Grade, OrderType, Result } from '../domain/trade';

export const ACCOUNT_TYPES = {
  ftmo_phase1: 'FTMO Phase 1',
  ftmo_phase2: 'FTMO Phase 2',
  ftmo_funded: 'FTMO Funded',
  personal: 'Personal',
  backtest: 'Backtest',
} as const;

export type AccountType = keyof typeof ACCOUNT_TYPES;

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  platform: string;
  starting_balance: number | null;
  currency: string;
  profit_target_pct: number | null;
  max_daily_loss_pct: number | null;
  max_loss_pct: number | null;
  archived: boolean;
  created_at: string;
}

export const TAG_KINDS = {
  emotion: 'Emotions',
  confluence: 'Entry Model',
  poi_type: 'POI types',
  secondary_poi: 'Extra confluence',
  killzone: 'Killzones',
  mistake: 'Mistakes',
  management: 'Trade management',
} as const;

export type TagKind = keyof typeof TAG_KINDS;

export interface Tag {
  id: string;
  kind: TagKind;
  label: string;
  sort: number;
  archived: boolean;
}

export interface TradingDay {
  id: string;
  account_id: string;
  date: string;
  is_backtest: boolean;
  htf_bias: Bias | null;
  mtf_bias: Bias | null;
  ltf_bias: Bias | null;
  htf_tf: string;
  mtf_tf: string;
  ltf_tf: string;
  day_note: string | null;
  eod_discipline: number | null;
  eod_psychology: number | null;
  eod_technical: number | null;
  eod_lessons: string | null;
  eod_journal: string | null;
  no_trade: boolean;
  no_trade_reason: string | null;
  no_trade_note: string | null;
  trend_flipped: boolean;
  flip_killzone: string | null;
  flip_htf_bias: Bias | null;
  flip_mtf_bias: Bias | null;
  flip_ltf_bias: Bias | null;
  /** The flipped set's timeframes; null means the morning's. */
  flip_htf_tf: string | null;
  flip_mtf_tf: string | null;
  flip_ltf_tf: string | null;
  created_at: string;
  account?: Pick<Account, 'name' | 'currency' | 'type' | 'starting_balance'> | null;
}

export type TradingDayPatch = Partial<
  Pick<
    TradingDay,
    | 'htf_bias'
    | 'mtf_bias'
    | 'ltf_bias'
    | 'htf_tf'
    | 'mtf_tf'
    | 'ltf_tf'
    | 'day_note'
    | 'eod_discipline'
    | 'eod_psychology'
    | 'eod_technical'
    | 'eod_lessons'
    | 'eod_journal'
    | 'no_trade'
    | 'no_trade_reason'
    | 'no_trade_note'
    | 'trend_flipped'
    | 'flip_killzone'
    | 'flip_htf_bias'
    | 'flip_mtf_bias'
    | 'flip_ltf_bias'
    | 'flip_htf_tf'
    | 'flip_mtf_tf'
    | 'flip_ltf_tf'
  >
>;

export type AccountInput = Pick<
  Account,
  | 'name'
  | 'type'
  | 'platform'
  | 'starting_balance'
  | 'currency'
  | 'profit_target_pct'
  | 'max_daily_loss_pct'
  | 'max_loss_pct'
>;

/** One more POI a trade sits on; the first is the trade's poi_tf / poi_type. */
export interface ExtraPoi {
  tf: string | null;
  type: string | null;
  /** This POI is a flip zone; missing on POIs saved before the flag existed. */
  flip_zone?: boolean;
}

export interface Trade {
  id: string;
  trading_day_id: string;
  symbol: string;
  order_type: OrderType;
  direction: Direction;
  lot_size: number | null;
  risk_percent: number | null;
  entry: number | null;
  sl: number | null;
  tp: number | null;
  trade_bias: Bias | null;
  poi_tf: string | null;
  outcome_tf: string | null;
  htf_chart_tf: string | null;
  mtf_chart_tf: string | null;
  ltf_chart_tf: string | null;
  poi_type: string | null;
  /** POIs after the first (poi_tf / poi_type). */
  extra_pois: ExtraPoi[];
  poi_note: string | null;
  /** The POI is a flip zone. */
  poi_flip_zone: boolean;
  /** No POI: the trade rides the momentum off the session open. */
  open_momentum: boolean;
  entry_model: string | null;
  entries_exits: string | null;
  killzone: string | null;
  trade_management: string | null;
  notes: string | null;
  pre_journal: string | null;
  post_journal: string | null;
  /** Post-trade notes; `notes` holds the pre-trade ones. */
  post_notes: string | null;
  result: Result | null;
  opened_at: string | null;
  closed_at: string | null;
  exit_price: number | null;
  pnl: number | null;
  fees: number | null;
  swap: number | null;
  r_multiple: number | null;
  rating: Grade | null;
  check_bias: boolean;
  check_poi: boolean;
  check_entry_model: boolean;
  check_killzone: boolean;
  check_rr: boolean;
  followed_plan: boolean | null;
  mt5_position_id: string | null;
  is_imported: boolean;
  created_at: string;
}

export type TradeColumns = Omit<Trade, 'id' | 'created_at'>;

export interface TradeDetail extends Trade {
  trade_tags: { tag_id: string }[];
  journal_emotions: {
    tag_id: string;
    phase: 'pre' | 'checkin' | 'post';
    checkin_id: string | null;
  }[];
  trading_day: TradingDay;
}

export interface Adjustment {
  id: string;
  trade_id: string;
  checkin_id: string | null;
  at: string;
  field: 'entry' | 'sl' | 'tp';
  old_value: number | null;
  new_value: number | null;
}

export interface Checkin {
  id: string;
  trade_id: string;
  at: string;
  body: string | null;
  moved_levels: boolean;
  journal_emotions: { tag_id: string }[];
  trade_adjustments: Adjustment[];
}

export interface TradeListItem extends Trade {
  trading_day: Pick<TradingDay, 'id' | 'date' | 'is_backtest' | 'account_id'> & {
    account: Pick<Account, 'name'> | null;
  };
}

export interface AiReview {
  id: string;
  account_id: string | null;
  is_backtest: boolean;
  period_from: string | null;
  period_to: string | null;
  trade_count: number;
  model: string;
  content: import('../domain/review').Review;
  created_at: string;
}
