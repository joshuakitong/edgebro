import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MAX_REVIEW_TRADES,
  MIN_REVIEW_TRADES,
  parseReview,
  REVIEW_SELECT,
  reviewPrompt,
  toReviewTrade,
  type ReviewRow,
} from '../domain/review';
import { supabase } from '../lib/supabase';
import { unwrap } from './queryClient';
import type { AiReview } from './types';

export function useAiReviews() {
  return useQuery({
    queryKey: ['ai_reviews'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('ai_reviews')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(30),
      ) as AiReview[],
  });
}

export interface ReviewPeriod {
  from: string | null;
  to: string | null;
  mode: 'live' | 'backtest';
  account: string | null;
}

export interface PreparedReview extends ReviewPeriod {
  prompt: string;
  tradeCount: number;
}

/** Loads the period's trades and builds the message to paste into Claude. */
export async function prepareReview(period: ReviewPeriod): Promise<PreparedReview> {
  let q = supabase
    .from('trades')
    .select(REVIEW_SELECT)
    .eq('trading_day.is_backtest', period.mode === 'backtest')
    .limit(1000);
  if (period.account) q = q.eq('trading_day.account_id', period.account);
  if (period.from) q = q.gte('trading_day.date', period.from);
  if (period.to) q = q.lte('trading_day.date', period.to);
  let days = supabase
    .from('trading_days')
    .select('date, no_trade_reason, no_trade_note, day_note')
    .eq('no_trade', true)
    .eq('is_backtest', period.mode === 'backtest')
    .limit(500);
  if (period.account) days = days.eq('account_id', period.account);
  if (period.from) days = days.gte('date', period.from);
  if (period.to) days = days.lte('date', period.to);
  const [trades, tags, satOut] = await Promise.all([
    q,
    supabase.from('tags').select('id, kind, label'),
    days,
  ]);
  const rows = unwrap(trades) as unknown as ReviewRow[];
  if (rows.length < MIN_REVIEW_TRADES) {
    throw new Error(`Pick a period with at least ${MIN_REVIEW_TRADES} trades.`);
  }
  const byId = new Map(
    (unwrap(tags) as { id: string; kind: string; label: string }[]).map((t) => [t.id, t]),
  );
  const noTradeDays = (
    unwrap(satOut) as {
      date: string;
      no_trade_reason: string | null;
      no_trade_note: string | null;
      day_note: string | null;
    }[]
  ).map((d) => ({
    date: d.date,
    reason: d.no_trade_reason,
    note: d.no_trade_note,
    dayNote: d.day_note,
  }));
  const prompt = reviewPrompt(rows.map(toReviewTrade), (id) => byId.get(id), {
    ...period,
    noTradeDays,
  });
  return { ...period, prompt, tradeCount: Math.min(rows.length, MAX_REVIEW_TRADES) };
}

/** Saves Claude's pasted reply for the period it was prepared for. */
export function useSaveReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ prepared, reply }: { prepared: PreparedReview; reply: string }) => {
      const review = parseReview(reply);
      const saved = unwrap(
        await supabase
          .from('ai_reviews')
          .insert({
            account_id: prepared.account,
            is_backtest: prepared.mode === 'backtest',
            period_from: prepared.from,
            period_to: prepared.to,
            trade_count: prepared.tradeCount,
            model: 'Claude (pasted)',
            content: review,
          })
          .select('id')
          .single(),
      ) as { id: string };
      return saved.id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ai_reviews'] }),
  });
}
