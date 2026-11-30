import type { SupabaseClient } from '@supabase/supabase-js';
import {
  draftFromDeal,
  fillFromDeal,
  planMatches,
  type CandidateTrade,
  type Deal,
  type Plan,
} from './match.js';

type Db = SupabaseClient;

export interface ImportSummary {
  importId: string | null;
  rows: number;
  matched: number;
  updated: number;
  created: number;
  skipped: number;
  errors: { positionId: string; message: string }[];
}

interface TradeRow {
  id: string;
  symbol: string;
  direction: CandidateTrade['direction'];
  opened_at: string | null;
  entry: number | null;
  sl: number | null;
  tp: number | null;
  lot_size: number | null;
  mt5_position_id: string | null;
  result: CandidateTrade['result'];
  trade_adjustments: { field: string; old_value: number | null; at: string }[];
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Every live trade on the account, with the SL from before any check-in moved it. */
export async function loadCandidates(db: Db, accountId: string): Promise<CandidateTrade[]> {
  const { data, error } = await db
    .from('trades')
    .select(
      'id, symbol, direction, opened_at, entry, sl, tp, lot_size, mt5_position_id, result, trade_adjustments(field, old_value, at), trading_day:trading_days!inner(account_id, is_backtest)',
    )
    .eq('trading_day.account_id', accountId)
    .eq('trading_day.is_backtest', false);
  fail(error);
  return ((data ?? []) as unknown as TradeRow[]).map((t) => {
    const firstSl = t.trade_adjustments
      .filter((a) => a.field === 'sl')
      .sort((a, b) => a.at.localeCompare(b.at))[0];
    return {
      id: t.id,
      symbol: t.symbol,
      direction: t.direction,
      opened_at: t.opened_at,
      entry: t.entry,
      sl: t.sl,
      tp: t.tp,
      lot_size: t.lot_size,
      mt5_position_id: t.mt5_position_id,
      result: t.result,
      initial_sl: firstSl ? firstSl.old_value : null,
    };
  });
}

export async function previewImport(db: Db, accountId: string, deals: Deal[]) {
  const candidates = await loadCandidates(db, accountId);
  return { candidates, plans: planMatches(deals, candidates) };
}

export async function applyImport(
  db: Db,
  opts: {
    accountId: string;
    source: 'csv' | 'mt5_bridge';
    deals: Deal[];
    fileName?: string;
    /** Required when running without a user session (service role). */
    userId?: string;
    onProgress?: (done: number, total: number) => void;
  },
): Promise<ImportSummary> {
  const owner = opts.userId ? { user_id: opts.userId } : {};
  const summary: ImportSummary = {
    importId: null,
    rows: opts.deals.length,
    matched: 0,
    updated: 0,
    created: 0,
    skipped: 0,
    errors: [],
  };

  const imp = await db
    .from('imports')
    .insert({
      ...owner,
      account_id: opts.accountId,
      source: opts.source,
      file_name: opts.fileName ?? null,
      rows: opts.deals.length,
    })
    .select('id')
    .single();
  fail(imp.error);
  summary.importId = (imp.data as { id: string }).id;

  const candidates = await loadCandidates(db, opts.accountId);
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const plans: Map<string, Plan> = planMatches(opts.deals, candidates);

  for (let i = 0; i < opts.deals.length; i += 500) {
    const chunk = opts.deals.slice(i, i + 500).map((d) => ({
      ...owner,
      account_id: opts.accountId,
      position_id: d.positionId,
      symbol: d.symbol,
      side: d.side,
      volume: d.volume,
      open_time: d.openTime,
      open_price: d.openPrice,
      close_time: d.closeTime,
      close_price: d.closePrice,
      sl: d.sl,
      tp: d.tp,
      profit: d.profit,
      commission: d.commission,
      swap: d.swap,
      status: d.status,
      source: opts.source,
      raw: d,
      import_id: summary.importId,
    }));
    const { error } = await db
      .from('broker_deals')
      .upsert(chunk, { onConflict: 'account_id,position_id' });
    fail(error);
  }

  const dayIds = new Map<string, string>();
  async function dayFor(date: string): Promise<string> {
    const cached = dayIds.get(date);
    if (cached) return cached;
    const { data, error } = await db
      .from('trading_days')
      .upsert(
        { ...owner, account_id: opts.accountId, date, is_backtest: false },
        { onConflict: 'account_id,date,is_backtest' },
      )
      .select('id')
      .single();
    fail(error);
    const id = (data as { id: string }).id;
    dayIds.set(date, id);
    return id;
  }

  let done = 0;
  for (const d of opts.deals) {
    const plan = plans.get(d.positionId)!;
    try {
      let tradeId: string | null = null;
      if (plan.kind === 'linked' || plan.kind === 'matched') {
        const t = byId.get(plan.tradeId)!;
        const { error } = await db.from('trades').update(fillFromDeal(d, t)).eq('id', t.id);
        fail(error);
        tradeId = t.id;
        if (plan.kind === 'linked') summary.updated++;
        else summary.matched++;
      } else if (plan.kind === 'create') {
        const draft = draftFromDeal(d);
        if (!draft.date) throw new Error('No open time');
        const dayId = await dayFor(draft.date);
        const { data, error } = await db
          .from('trades')
          .insert({ ...owner, ...draft.columns, trading_day_id: dayId })
          .select('id')
          .single();
        fail(error);
        tradeId = (data as { id: string }).id;
        summary.created++;
      } else {
        summary.skipped++;
      }
      if (tradeId) {
        const { error } = await db
          .from('broker_deals')
          .update({ trade_id: tradeId })
          .eq('account_id', opts.accountId)
          .eq('position_id', d.positionId);
        fail(error);
      }
    } catch (e) {
      summary.skipped++;
      summary.errors.push({
        positionId: d.positionId,
        message: e instanceof Error ? e.message : String(e),
      });
    }
    opts.onProgress?.(++done, opts.deals.length);
  }

  await db
    .from('imports')
    .update({
      finished_at: new Date().toISOString(),
      matched: summary.matched + summary.updated,
      created: summary.created,
      updated: summary.updated,
      skipped: summary.skipped,
      error: summary.errors.length ? `${summary.errors.length} deal(s) failed` : null,
    })
    .eq('id', summary.importId);

  return summary;
}
