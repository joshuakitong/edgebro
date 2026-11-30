import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { unwrap } from './queryClient';
import type { TradeFilters } from '../features/tradeList/filters';
import type { Trade, TradeColumns, TradeDetail, TradeListItem } from './types';

const DETAIL_SELECT =
  '*, trade_tags(tag_id), journal_emotions(tag_id, phase, checkin_id), trading_day:trading_days(*, account:accounts(name, currency, type, starting_balance))';

export function useDayTrades(dayId: string | undefined) {
  return useQuery({
    queryKey: ['trades', 'day', dayId],
    enabled: !!dayId,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('trades')
          .select('*')
          .eq('trading_day_id', dayId!)
          .order('opened_at', { ascending: true, nullsFirst: false })
          .order('created_at', { ascending: true }),
      ) as Trade[],
  });
}

export function useTrade(id: string | undefined) {
  return useQuery({
    queryKey: ['trades', id],
    enabled: !!id,
    queryFn: async () =>
      unwrap(
        await supabase.from('trades').select(DETAIL_SELECT).eq('id', id!).single(),
      ) as TradeDetail,
  });
}

export interface SaveTradeInput {
  id?: string;
  columns: Omit<TradeColumns, 'mt5_position_id' | 'is_draft'>;
  tagIds: string[];
  pre: string[];
  post: string[];
}

export function useSaveTrade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, columns, tagIds, pre, post }: SaveTradeInput) => {
      const row = id
        ? unwrap(
            await supabase
              .from('trades')
              .update({ ...columns, is_draft: false })
              .eq('id', id)
              .select('id')
              .single(),
          )
        : unwrap(await supabase.from('trades').insert(columns).select('id').single());
      const tradeId = (row as unknown as { id: string }).id;
      unwrap(
        await supabase.rpc('set_trade_links', {
          p_trade_id: tradeId,
          p_tag_ids: tagIds,
          p_pre_emotions: pre,
          p_post_emotions: post,
        }),
      );
      return tradeId;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trades'] }),
  });
}

export function useDeleteTrade() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      unwrap(await supabase.from('trades').delete().eq('id', id));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trades'] }),
  });
}

type Neighbor = { id: string } | null;

/** Previous and next trade in the same mode (live or backtest), by entry time. */
export function useTradeNeighbors(trade: TradeDetail | undefined) {
  return useQuery({
    queryKey: ['trades', 'neighbors', trade?.id],
    enabled: !!trade,
    queryFn: async () => {
      const t = trade!;
      const at = t.opened_at ?? t.created_at;
      const base = () =>
        supabase
          .from('trades')
          .select('id, trading_days!inner(is_backtest)')
          .eq('trading_days.is_backtest', t.trading_day.is_backtest)
          .neq('id', t.id)
          .not('opened_at', 'is', null);
      const [prev, next] = await Promise.all([
        base().lt('opened_at', at).order('opened_at', { ascending: false }).limit(1),
        base().gt('opened_at', at).order('opened_at', { ascending: true }).limit(1),
      ]);
      const first = (r: typeof prev): Neighbor => (unwrap(r) as { id: string }[])[0] ?? null;
      return { prev: first(prev), next: first(next) };
    },
  });
}

export function useTradeList(f: TradeFilters) {
  return useQuery({
    queryKey: ['trades', 'list', f],
    queryFn: async () => {
      let q = supabase
        .from('trades')
        .select(
          '*, trading_day:trading_days!inner(id, date, is_backtest, account_id, account:accounts(name))',
        )
        .eq('trading_day.is_backtest', f.mode === 'backtest')
        .limit(2000);
      if (f.account) q = q.eq('trading_day.account_id', f.account);
      if (f.from) q = q.gte('trading_day.date', f.from);
      if (f.to) q = q.lte('trading_day.date', f.to);
      if (f.killzone) q = q.eq('killzone', f.killzone);
      if (f.drafts) q = q.eq('is_draft', true);
      if (f.ratings.length) q = q.in('rating', f.ratings);
      const results = f.results.filter((r) => r !== 'open');
      if (f.results.includes('open')) {
        q = q.or(
          results.length ? `result.is.null,result.in.(${results.join(',')})` : 'result.is.null',
        );
      } else if (results.length) {
        q = q.in('result', results);
      }
      return unwrap(await q) as TradeListItem[];
    },
  });
}
