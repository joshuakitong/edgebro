import type { ParsedEntry } from '../domain/keep/parse';
import { zonedToUtc } from '../domain/time';
import { linkIds, toColumns, type TradeDraft } from '../features/trades/tradeDraft';
import { supabase } from '../lib/supabase';
import { unwrap } from './queryClient';

export interface ReviewTrade {
  include: boolean;
  draft: TradeDraft;
  checkins: string[];
}

export interface ReviewEntry {
  key: string;
  include: boolean;
  date: string;
  parsed: ParsedEntry;
  trades: ReviewTrade[];
}

/** Writes one reviewed note: the day (biases only where Keep had them), its trades, links and check-ins. */
export async function saveKeepEntry(
  e: ReviewEntry,
  accountId: string,
  isBacktest: boolean,
): Promise<{ dayId: string; trades: number }> {
  const day: Record<string, unknown> = {
    account_id: accountId,
    date: e.date,
    is_backtest: isBacktest,
  };
  for (const k of ['htf', 'mtf', 'ltf'] as const) {
    const b = e.parsed[k];
    if (b?.bias) day[`${k}_bias`] = b.bias;
    if (b?.tf) day[`${k}_tf`] = b.tf;
  }
  if (e.parsed.dayNote) day.day_note = e.parsed.dayNote;

  const saved = unwrap(
    await supabase
      .from('trading_days')
      .upsert(day, { onConflict: 'account_id,date,is_backtest' })
      .select('id, date')
      .single(),
  ) as { id: string; date: string };

  let count = 0;
  for (const t of e.trades.filter((x) => x.include)) {
    const row = unwrap(
      await supabase.from('trades').insert(toColumns(t.draft, saved)).select('id').single(),
    ) as unknown as { id: string };
    const links = linkIds(t.draft, isBacktest);
    unwrap(
      await supabase.rpc('set_trade_links', {
        p_trade_id: row.id,
        p_tag_ids: links.tagIds,
        p_pre_emotions: links.pre,
        p_post_emotions: links.post,
      }),
    );
    for (const [i, body] of t.checkins.entries()) {
      const at = new Date(
        new Date(zonedToUtc(saved.date, t.draft.openedTime || '21:00')).getTime() +
          (i + 1) * 60_000,
      );
      unwrap(
        await supabase.rpc('save_checkin', {
          p_trade_id: row.id,
          p_checkin_id: null,
          p_at: at.toISOString(),
          p_body: body,
          p_emotions: [],
          p_new_entry: null,
          p_new_sl: null,
          p_new_tp: null,
        }),
      );
    }
    count++;
  }
  return { dayId: saved.id, trades: count };
}
