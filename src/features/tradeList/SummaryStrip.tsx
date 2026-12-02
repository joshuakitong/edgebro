import type { ReactNode } from 'react';
import type { Summary } from '../../domain/stats';
import { formatMoney, formatSigned } from '../../lib/format';
import { Card } from '../../ui/Card';
import { rTone } from '../trades/tradeStyle';

export function SummaryStrip({ s }: { s: Summary }) {
  return (
    <Card className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3 lg:grid-cols-6">
      <Metric
        label="Trades"
        value={s.count}
        sub={`${s.open} open · ${s.cancelled} cancelled · ${s.missed} missed`}
      />
      <Metric
        label="Win rate"
        value={s.winRate != null ? `${s.winRate}%` : '-'}
        sub={`${s.wins}W · ${s.losses}L · ${s.breakeven} BE`}
      />
      <Metric
        label="Total R"
        value={<span className={rTone(s.totalR)}>{formatSigned(s.totalR, 2, 'R')}</span>}
        sub={s.avgR != null ? `avg ${formatSigned(s.avgR, 2, 'R')}` : undefined}
      />
      <Metric
        label="Net P&L"
        value={<span className={rTone(s.netPnl)}>{formatMoney(s.netPnl)}</span>}
      />
      <Metric
        label="Avg win / loss"
        value={
          <>
            <span className="text-profit">
              {s.avgWinR != null ? formatSigned(s.avgWinR, 2, 'R') : '-'}
            </span>
            <span className="text-muted"> / </span>
            <span className="text-loss">
              {s.avgLossR != null ? formatSigned(s.avgLossR, 2, 'R') : '-'}
            </span>
          </>
        }
      />
      <Metric label="Profit factor" value={s.profitFactor ?? '-'} />
    </Card>
  );
}

export function Metric({
  label,
  value,
  sub,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-lg font-semibold num">{value}</p>
      {sub && <p className="truncate text-xs text-muted num">{sub}</p>}
    </div>
  );
}
