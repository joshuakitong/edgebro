import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { unwrap } from './queryClient';
import type { Adjustment, Checkin } from './types';

export function useCheckins(tradeId: string | undefined) {
  return useQuery({
    queryKey: ['checkins', tradeId],
    enabled: !!tradeId,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('trade_checkins')
          .select('*, journal_emotions(tag_id), trade_adjustments(*)')
          .eq('trade_id', tradeId!)
          .order('at', { ascending: true }),
      ) as Checkin[],
  });
}

/** SL before any check-in moved it, used as the 1R reference. */
export function initialLevel(
  adjustments: Adjustment[],
  field: Adjustment['field'],
  current: number | null,
): number | null {
  const first = [...adjustments]
    .filter((a) => a.field === field)
    .sort((a, b) => a.at.localeCompare(b.at))[0];
  return first ? first.old_value : current;
}

export interface SaveCheckinInput {
  tradeId: string;
  checkinId?: string;
  at: string;
  body: string;
  emotions: string[];
  newEntry: number | null;
  newSl: number | null;
  newTp: number | null;
}

export function useSaveCheckin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (i: SaveCheckinInput) =>
      unwrap(
        await supabase.rpc('save_checkin', {
          p_trade_id: i.tradeId,
          p_checkin_id: i.checkinId ?? null,
          p_at: i.at,
          p_body: i.body,
          p_emotions: i.emotions,
          p_new_entry: i.newEntry,
          p_new_sl: i.newSl,
          p_new_tp: i.newTp,
        }),
      ) as unknown as string,
    onSuccess: (_id, i) => {
      void qc.invalidateQueries({ queryKey: ['checkins', i.tradeId] });
      void qc.invalidateQueries({ queryKey: ['trades'] });
    },
  });
}

export function useDeleteCheckin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ checkinId }: { checkinId: string; tradeId: string }) => {
      unwrap(await supabase.rpc('delete_checkin', { p_checkin_id: checkinId }));
    },
    onSuccess: (_v, i) => {
      void qc.invalidateQueries({ queryKey: ['checkins', i.tradeId] });
      void qc.invalidateQueries({ queryKey: ['trades'] });
    },
  });
}
