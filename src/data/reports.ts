import { useQuery } from '@tanstack/react-query';
import type { ReportTrade } from '../domain/reports';
import { supabase } from '../lib/supabase';
import { unwrap } from './queryClient';
import type { Trade } from './types';

/** The By POI type group for trades with no POI that rode the trend on the open. */
export const OPEN_MOMENTUM_GROUP = 'No POI (trend on the open)';

export interface ReportFilters {
  mode: 'live' | 'backtest';
  account: string | null;
  from: string | null;
  to: string | null;
}

type Row = Trade & {
  trade_tags: { tag_id: string }[];
  journal_emotions: { tag_id: string; phase: string }[];
  trading_day: { date: string };
};

/** The trade's POI types, first POI first, each once; a no-POI trade groups as momentum. */
export function poiTypesOf(
  t: Pick<Trade, 'poi_type' | 'extra_pois'> & Partial<Pick<Trade, 'open_momentum'>>,
): string[] {
  if (t.open_momentum) return [OPEN_MOMENTUM_GROUP];
  const all = [t.poi_type, ...(t.extra_pois ?? []).map((p) => p.type)];
  return [...new Set(all.filter((x): x is string => !!x))];
}

export function toReportTrade(r: Row): ReportTrade {
  return {
    id: r.id,
    date: r.trading_day.date,
    opened_at: r.opened_at,
    closed_at: r.closed_at,
    entry: r.entry,
    sl: r.sl,
    tp: r.tp,
    lot_size: r.lot_size,
    rating: r.rating,
    killzone: r.killzone,
    poi_type: r.poi_type,
    poiTypes: poiTypesOf(r),
    followed_plan: r.followed_plan,
    checks: {
      check_bias: r.check_bias,
      check_poi: r.check_poi,
      check_entry_model: r.check_entry_model,
      check_killzone: r.check_killzone,
      check_rr: r.check_rr,
    },
    tagIds: r.trade_tags.map((t) => t.tag_id),
    preEmotionIds: r.journal_emotions.filter((e) => e.phase === 'pre').map((e) => e.tag_id),
    postEmotionIds: r.journal_emotions.filter((e) => e.phase === 'post').map((e) => e.tag_id),
    result: r.result,
    r_multiple: r.r_multiple,
    pnl: r.pnl,
    fees: r.fees,
    swap: r.swap,
  };
}

export function useReportTrades(f: ReportFilters) {
  return useQuery({
    queryKey: ['trades', 'report', f],
    queryFn: async () => {
      let q = supabase
        .from('trades')
        .select(
          '*, trade_tags(tag_id), journal_emotions(tag_id, phase), trading_day:trading_days!inner(date, is_backtest, account_id)',
        )
        .eq('trading_day.is_backtest', f.mode === 'backtest')
        .limit(5000);
      if (f.account) q = q.eq('trading_day.account_id', f.account);
      if (f.from) q = q.gte('trading_day.date', f.from);
      if (f.to) q = q.lte('trading_day.date', f.to);
      return (unwrap(await q) as Row[]).map(toReportTrade);
    },
  });
}
