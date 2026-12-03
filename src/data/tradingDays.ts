import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { unwrap } from './queryClient';
import { daysBetween, shiftIsoDays } from '../domain/time';
import type { Trade, TradingDay, TradingDayPatch } from './types';

const DAY_SELECT = '*, account:accounts(name, currency, type, starting_balance)';

export function useTradingDays(isBacktest: boolean, accountId: string | null = null) {
  return useQuery({
    queryKey: ['trading_days', { isBacktest, accountId }],
    queryFn: async () => {
      let q = supabase.from('trading_days').select(DAY_SELECT).eq('is_backtest', isBacktest);
      if (accountId) q = q.eq('account_id', accountId);
      return unwrap(await q.order('date', { ascending: false }).limit(200)) as TradingDay[];
    },
  });
}

export function useTradingDay(id: string | undefined) {
  return useQuery({
    queryKey: ['trading_days', id],
    enabled: !!id,
    queryFn: async () =>
      unwrap(
        await supabase.from('trading_days').select(DAY_SELECT).eq('id', id!).single(),
      ) as TradingDay,
  });
}

export function useLatestEntryAccountId() {
  return useQuery({
    queryKey: ['trading_days', 'latest-account'],
    queryFn: async () => {
      const rows = unwrap(
        await supabase
          .from('trading_days')
          .select('account_id')
          .order('created_at', { ascending: false })
          .limit(1),
      ) as { account_id: string }[];
      return rows[0]?.account_id ?? null;
    },
  });
}

/** Date of the newest trading day in a mode (and account), for jumping the calendar to it. */
export function useLatestDayDate(isBacktest: boolean, accountId: string | null, enabled = true) {
  return useQuery({
    queryKey: ['trading_days', 'latest-date', { isBacktest, accountId }],
    enabled,
    queryFn: async () => {
      let q = supabase.from('trading_days').select('date').eq('is_backtest', isBacktest);
      if (accountId) q = q.eq('account_id', accountId);
      const rows = unwrap(await q.order('date', { ascending: false }).limit(1)) as {
        date: string;
      }[];
      return rows[0]?.date ?? null;
    },
  });
}

export function useOpenDay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (key: { account_id: string; date: string; is_backtest: boolean }) =>
      unwrap(
        await supabase
          .from('trading_days')
          .upsert(key, { onConflict: 'account_id,date,is_backtest' })
          .select(DAY_SELECT)
          .single(),
      ) as TradingDay,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trading_days'] }),
  });
}

export function useUpdateDay(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: TradingDayPatch) =>
      unwrap(
        await supabase.from('trading_days').update(patch).eq('id', id).select(DAY_SELECT).single(),
      ) as TradingDay,
    onSuccess: (day) => {
      qc.setQueryData(['trading_days', id], day);
      void qc.invalidateQueries({ queryKey: ['trading_days'] });
    },
  });
}

/**
 * Changes a day's date and moves its trades, check-ins and level changes by the same number of
 * days, so their times still fall on the day they belong to.
 */
export function useMoveDay(day: TradingDay) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (date: string) => {
      const days = daysBetween(day.date, date);
      const { data, error } = await supabase
        .from('trading_days')
        .update({ date })
        .eq('id', day.id)
        .select(DAY_SELECT)
        .single();
      if (error?.code === '23505')
        throw new Error(`${day.account?.name ?? 'This account'} already has a day on ${date}.`);
      const moved = unwrap({ data, error }) as TradingDay;
      if (days === 0) return moved;

      const trades = unwrap(
        await supabase
          .from('trades')
          .select('id, opened_at, closed_at')
          .eq('trading_day_id', day.id),
      ) as { id: string; opened_at: string | null; closed_at: string | null }[];
      const shift = (iso: string | null) => (iso ? shiftIsoDays(iso, days) : null);
      for (const t of trades) {
        unwrap(
          await supabase
            .from('trades')
            .update({ opened_at: shift(t.opened_at), closed_at: shift(t.closed_at) })
            .eq('id', t.id),
        );
      }
      const tradeIds = trades.map((t) => t.id);
      if (tradeIds.length) {
        for (const table of ['trade_checkins', 'trade_adjustments'] as const) {
          const rows = unwrap(
            await supabase.from(table).select('id, at').in('trade_id', tradeIds),
          ) as { id: string; at: string }[];
          for (const r of rows)
            unwrap(
              await supabase
                .from(table)
                .update({ at: shiftIsoDays(r.at, days) })
                .eq('id', r.id),
            );
        }
      }
      return moved;
    },
    onSuccess: (moved) => {
      qc.setQueryData(['trading_days', day.id], moved);
      void qc.invalidateQueries();
    },
  });
}

export function useDeleteDay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      unwrap(await supabase.from('trading_days').delete().eq('id', id));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trading_days'] }),
  });
}

export interface CalendarDay {
  id: string;
  date: string;
  account_id: string;
  trades: {
    result: Trade['result'];
    r_multiple: number | null;
    pnl: number | null;
    fees: number | null;
    swap: number | null;
  }[];
}

export function useCalendarDays(
  range: { from: string; to: string },
  isBacktest: boolean,
  account: string | null,
) {
  return useQuery({
    queryKey: ['trading_days', 'calendar', range, isBacktest, account],
    queryFn: async () => {
      let q = supabase
        .from('trading_days')
        .select('id, date, account_id, trades(result, r_multiple, pnl, fees, swap)')
        .eq('is_backtest', isBacktest)
        .gte('date', range.from)
        .lte('date', range.to);
      if (account) q = q.eq('account_id', account);
      return unwrap(await q) as CalendarDay[];
    },
  });
}
