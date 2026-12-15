import { Link } from 'react-router';
import type { Trade } from '../../data/types';
import type { NavState } from '../../lib/backLink';
import { formatTimePair } from '../../domain/time';
import { ORDER_TYPES, riskReward } from '../../domain/trade';
import { formatMoney, formatSigned } from '../../lib/format';
import { GradeBadge, ResultLabel } from './TradeBadges';
import { rTone } from './tradeStyle';

export function TradeRow({
  trade,
  extra,
  state,
}: {
  trade: Trade;
  extra?: string;
  /** Where the trade page's back link should lead. */
  state?: NavState;
}) {
  const rr = riskReward(trade.entry, trade.sl, trade.tp);
  return (
    <Link
      to={`/trades/${trade.id}`}
      state={state}
      className="grid grid-cols-[auto_1fr_auto] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-surface-raised sm:grid-cols-[auto_minmax(0,1fr)_7rem_5rem_5rem_auto] sm:px-6"
    >
      <span
        className={`w-10 text-xs font-semibold uppercase ${trade.direction === 'buy' ? 'text-profit' : 'text-loss'}`}
      >
        {trade.direction}
      </span>
      <div className="min-w-0">
        <p className="truncate num">
          {ORDER_TYPES[trade.order_type]} @ {trade.entry ?? '-'}
          {trade.lot_size != null && <span className="text-muted"> · {trade.lot_size} lot</span>}
          {trade.is_imported && (
            <span className="ml-2 rounded-full bg-surface-raised px-2 py-0.5 text-xs text-muted">
              Imported
            </span>
          )}
        </p>
        <p className="truncate text-xs text-muted">
          {extra ?? formatTimePair(trade.opened_at)}
          {trade.killzone && ` · ${trade.killzone}`}
        </p>
      </div>
      <div className="sm:order-none">
        <ResultLabel result={trade.result} />
      </div>
      <span className="hidden text-right text-xs text-muted num sm:block">
        {rr != null ? `RR ${rr}` : ''}
      </span>
      <span className={`hidden text-right num sm:block ${rTone(trade.r_multiple)}`}>
        {trade.r_multiple != null
          ? formatSigned(trade.r_multiple, 2, 'R')
          : trade.pnl != null
            ? formatMoney(trade.pnl)
            : ''}
      </span>
      <GradeBadge grade={trade.rating} className="hidden sm:inline-flex" />
    </Link>
  );
}
