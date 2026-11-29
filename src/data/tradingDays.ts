import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { unwrap } from './queryClient';
import type { TradingDay, TradingDayPatch } from './types';

const DAY_SELECT = '*, account:accounts(name, currency, type)';

export function useTradingDays(isBacktest: boolean) {
  return useQuery({
    queryKey: ['trading_days', { isBacktest }],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('trading_days')
          .select(DAY_SELECT)
          .eq('is_backtest', isBacktest)
          .order('date', { ascending: false })
          .limit(200),
      ) as TradingDay[],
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

export function useDeleteDay() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      unwrap(await supabase.from('trading_days').delete().eq('id', id));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['trading_days'] }),
  });
}
