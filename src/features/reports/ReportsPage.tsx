import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useAccounts, useScopedAccounts } from '../../data/accounts';
import { useScope } from '../../lib/scope';
import { useReportTrades, type ReportFilters } from '../../data/reports';
import { useTags } from '../../data/tags';
import type { Account } from '../../data/types';
import {
  dailyLossFloors,
  equityCurve,
  groupStats,
  headline,
  missedCheckKeys,
  type ReportTrade,
} from '../../domain/reports';
import { summarize } from '../../domain/stats';
import { formatDateTimePH, todayPH } from '../../domain/time';
import { CHECKS, round, type CheckKey } from '../../domain/trade';
import { formatMoney, formatSigned } from '../../lib/format';
import { Card } from '../../ui/Card';
import { Checkbox, Input, Select } from '../../ui/fields';
import { Segmented } from '../../ui/Segmented';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../ui/states';
import { Metric } from '../tradeList/SummaryStrip';
import { InfoTip } from '../../ui/InfoTip';
import { GROUP_HELP, METRIC_HELP } from './metricHelp';
import { rTone } from '../trades/tradeStyle';
import { EquityChart, type ChartLine } from './EquityChart';
import { GroupTable } from './GroupTable';

type Period = 'month' | '30d' | 'year' | 'all' | 'custom';

const GRADE_ORDER = ['A+', 'A', 'B', 'C', 'F'];

function periodRange(period: Period, today: string): { from: string | null; to: string | null } {
  const [y, m] = today.split('-');
  if (period === 'month') return { from: `${y}-${m}-01`, to: null };
  if (period === 'year') return { from: `${y}-01-01`, to: null };
  if (period === '30d') {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 29);
    return { from: d.toISOString().slice(0, 10), to: null };
  }
  return { from: null, to: null };
}

export function ReportsPage() {
  const [params, setParams] = useSearchParams();
  const today = todayPH();
  const period = (params.get('period') as Period) || 'all';
  const custom = { from: params.get('from'), to: params.get('to') };
  const range = period === 'custom' ? custom : periodRange(period, today);
  const [scope, setScope] = useScope();
  const scoped = useScopedAccounts();
  const filters: ReportFilters = {
    mode: scope.mode,
    account: scoped.account,
    ...range,
  };
  const trades = useReportTrades(filters);
  const accounts = useAccounts();
  const account = accounts.data?.find((a) => a.id === filters.account) ?? null;

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  }

  return (
    <>
      <PageHeader
        title="Reports"
        actions={
          <Segmented
            label="Live or backtest"
            value={filters.mode}
            onChange={(v) => setScope({ mode: v })}
            options={[
              { value: 'live', label: 'Live' },
              { value: 'backtest', label: 'Backtest' },
            ]}
          />
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Select
          aria-label="Account"
          className="h-8 w-auto"
          value={filters.account ?? ''}
          onChange={(e) => setScope({ account: e.target.value || null })}
        >
          <option value="">All accounts</option>
          {scoped.options.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </Select>
        <Segmented<Period>
          label="Period"
          value={period}
          onChange={(v) => update({ period: v === 'all' ? null : v })}
          options={[
            { value: 'month', label: 'This month' },
            { value: '30d', label: '30 days' },
            { value: 'year', label: 'This year' },
            { value: 'all', label: 'All time' },
            { value: 'custom', label: 'Custom' },
          ]}
        />
        {period === 'custom' && (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              aria-label="From date"
              className="h-8 w-auto"
              value={custom.from ?? ''}
              onChange={(e) => update({ from: e.target.value || null })}
            />
            <span className="text-muted">–</span>
            <Input
              type="date"
              aria-label="To date"
              className="h-8 w-auto"
              value={custom.to ?? ''}
              onChange={(e) => update({ to: e.target.value || null })}
            />
          </div>
        )}
      </div>

      {trades.isPending ? (
        <LoadingState />
      ) : trades.isError ? (
        <ErrorState error={trades.error} onRetry={() => void trades.refetch()} />
      ) : trades.data.length === 0 ? (
        <EmptyState
          title="No trades in this view"
          body="Change the account, period or live/backtest switch."
        />
      ) : (
        <Report
          trades={trades.data}
          startBalance={account?.starting_balance ?? null}
          currency={account?.currency ?? 'USD'}
          objectives={account}
          isBacktest={filters.mode === 'backtest'}
        />
      )}
    </>
  );
}

type ObjectiveLine = ChartLine & { pct: number };

function Report({
  trades,
  startBalance,
  currency,
  objectives,
  isBacktest,
}: {
  trades: ReportTrade[];
  /** Backtests record no emotions, so their emotion cards would always be empty. */
  isBacktest: boolean;
  startBalance: number | null;
  currency: string;
  objectives: Pick<Account, 'profit_target_pct' | 'max_daily_loss_pct' | 'max_loss_pct'> | null;
}) {
  const [showObjectives, setShowObjectives] = useState(false);
  const tags = useTags();
  const labelOf = useMemo(() => {
    const m = new Map((tags.data ?? []).map((t) => [t.id, t] as const));
    return (id: string) => m.get(id)?.label ?? 'Unknown tag';
  }, [tags.data]);
  const kindOf = useMemo(
    () => new Map((tags.data ?? []).map((t) => [t.id, t.kind] as const)),
    [tags.data],
  );

  const start = startBalance ?? 0;
  const s = summarize(trades);
  const h = headline(trades, start);
  const curve = equityCurve(trades, start);
  const pctOfStart = (pct: number) => round((start * pct) / 100, 2);
  const objectiveLines: ObjectiveLine[] =
    startBalance == null || !objectives
      ? []
      : (
          [
            objectives.profit_target_pct != null && {
              key: 'target',
              label: 'Profit target',
              pct: objectives.profit_target_pct,
              color: 'var(--color-profit)',
              values: start + pctOfStart(objectives.profit_target_pct),
            },
            objectives.max_daily_loss_pct != null && {
              key: 'daily',
              label: 'Max daily loss',
              pct: objectives.max_daily_loss_pct,
              color: 'var(--color-warn)',
              values: dailyLossFloors(curve, start, pctOfStart(objectives.max_daily_loss_pct)),
            },
            objectives.max_loss_pct != null && {
              key: 'max',
              label: 'Max loss',
              pct: objectives.max_loss_pct,
              color: 'var(--color-loss)',
              values: start - pctOfStart(objectives.max_loss_pct),
            },
          ] as (ObjectiveLine | false)[]
        ).filter((l): l is ObjectiveLine => !!l);
  const money = (n: number | null) => (n == null ? '-' : formatMoney(n, currency));
  const ofKind = (kind: string) => (t: ReportTrade) =>
    t.tagIds.filter((id) => kindOf.get(id) === kind);

  const groups = [
    {
      title: 'By rating',
      rows: groupStats(trades, (t) => (t.rating ? [t.rating] : [])).sort(
        (a, b) => GRADE_ORDER.indexOf(a.key) - GRADE_ORDER.indexOf(b.key),
      ),
    },
    {
      title: 'Missed checklist item',
      rows: groupStats(trades, missedCheckKeys, (k) => CHECKS[k as CheckKey]),
      empty: 'Every trade ticked all five checks.',
    },
    { title: 'By killzone', rows: groupStats(trades, (t) => [t.killzone ?? 'None']) },
    {
      title: 'By POI type',
      rows: groupStats(trades, (t) => t.poiTypes ?? (t.poi_type ? [t.poi_type] : [])),
    },
    { title: 'By entry model', rows: groupStats(trades, ofKind('confluence'), labelOf) },
    { title: 'By confluence', rows: groupStats(trades, ofKind('secondary_poi'), labelOf) },
    {
      title: 'By mistake',
      rows: groupStats(trades, ofKind('mistake'), labelOf),
      empty: 'No mistakes tagged.',
    },
    { title: 'By trade management', rows: groupStats(trades, ofKind('management'), labelOf) },
    ...(isBacktest
      ? []
      : [
          {
            title: 'Pre-trade emotion',
            rows: groupStats(trades, (t) => t.preEmotionIds, labelOf),
          },
          {
            title: 'Post-trade emotion',
            rows: groupStats(trades, (t) => t.postEmotionIds, labelOf),
          },
        ]),
    {
      title: 'Followed the plan',
      rows: groupStats(
        trades,
        (t) => [t.followed_plan === true ? 'yes' : t.followed_plan === false ? 'no' : 'unanswered'],
        (k) => ({ yes: 'Yes', no: 'No', unanswered: 'Not answered' })[k] ?? k,
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <Card className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
        {startBalance != null ? (
          <Metric
            label="Balance"
            help={METRIC_HELP.balance}
            value={money(h.endBalance)}
            sub={
              h.returnPct != null
                ? `${formatSigned(h.returnPct, 2, '%')} from ${money(start)}`
                : undefined
            }
          />
        ) : (
          <Metric
            label="Net P&L"
            help={METRIC_HELP.netPnl}
            value={<span className={rTone(h.netPnl)}>{money(h.netPnl)}</span>}
            sub="All accounts"
          />
        )}
        <Metric
          label="Win rate"
          help={METRIC_HELP.winRate}
          value={s.winRate != null ? `${s.winRate}%` : '-'}
          sub={`${s.wins}W · ${s.losses}L · ${s.breakeven} BE`}
        />
        <Metric
          label="Avg win / loss"
          help={METRIC_HELP.avgWinLossMoney}
          value={<>{money(s.avgWin)}</>}
          sub={`loss ${money(s.avgLoss)}`}
        />
        <Metric
          label="Profit factor"
          help={METRIC_HELP.profitFactorExpectancy}
          value={s.profitFactor ?? '-'}
          sub={`expectancy ${money(h.expectancy)}`}
        />
        <Metric
          label="Total R"
          help={METRIC_HELP.totalRPlanned}
          value={<span className={rTone(s.totalR)}>{formatSigned(s.totalR, 2, 'R')}</span>}
          sub={`avg ${s.avgR != null ? formatSigned(s.avgR, 2, 'R') : '-'} · planned RR ${h.avgPlannedRr ?? '-'}`}
        />
        <Metric
          label="Max drawdown"
          help={METRIC_HELP.maxDrawdown}
          value={
            <span className={h.drawdown.amount < 0 ? 'text-loss' : ''}>
              {money(h.drawdown.amount)}
            </span>
          }
          sub={startBalance != null ? `${formatSigned(h.drawdown.pct, 2, '%')}` : undefined}
        />
        <Metric
          label="Trades"
          help={METRIC_HELP.trades}
          value={s.count}
          sub={`${s.cancelled} cancelled · ${s.missed} missed · ${s.open} open`}
        />
        <Metric label="Lots" help={METRIC_HELP.lots} value={h.totalLots} />
        <Metric
          label="Best trade"
          help={METRIC_HELP.best}
          value={<span className="text-profit">{money(h.best)}</span>}
        />
        <Metric
          label="Worst trade"
          help={METRIC_HELP.worst}
          value={<span className="text-loss">{money(h.worst)}</span>}
        />
      </Card>

      <Card className="flex flex-col gap-3">
        <div>
          <h2 className="font-semibold">{startBalance != null ? 'Balance' : 'Cumulative P&L'}</h2>
          <p className="text-xs text-muted">
            {startBalance != null
              ? 'Closed trades in close order, net of fees and swap.'
              : 'Pick an account to see its balance curve from its starting balance.'}
          </p>
        </div>
        {curve.length === 0 ? (
          <p className="text-muted">No closed trades yet.</p>
        ) : (
          <>
            {objectiveLines.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="flex items-center gap-1.5">
                  <Checkbox
                    label="Trading Objective Lines"
                    checked={showObjectives}
                    onChange={(e) => setShowObjectives(e.target.checked)}
                  />
                  <InfoTip label="Trading Objective Lines" text={METRIC_HELP.objectives} />
                </span>
                {showObjectives &&
                  objectiveLines.map((l) => (
                    <span key={l.key} className="flex items-center gap-1.5 text-xs text-muted">
                      <span
                        aria-hidden
                        className="w-4 border-t-2 border-dashed"
                        style={{ borderColor: l.color }}
                      />
                      {l.label} {l.pct}%{' '}
                      {typeof l.values === 'number'
                        ? `(${money(l.values)})`
                        : `(${money(pctOfStart(l.pct))} a day)`}
                    </span>
                  ))}
              </div>
            )}
            <EquityChart
              points={curve}
              start={start}
              label={startBalance != null ? 'Balance' : 'Cumulative P&L'}
              lines={showObjectives ? objectiveLines : []}
            />
            <details className="text-sm">
              <summary className="cursor-pointer text-xs text-muted">Show as table</summary>
              <div className="mt-2 max-h-64 overflow-auto">
                <table className="w-full text-left">
                  <thead className="text-xs text-muted">
                    <tr>
                      <th className="py-1 font-medium">#</th>
                      <th className="py-1 font-medium">Closed</th>
                      <th className="py-1 text-right font-medium">Trade</th>
                      <th className="py-1 text-right font-medium">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="num">
                    {curve.map((p) => (
                      <tr key={p.tradeId} className="border-t border-border">
                        <td className="py-1 text-muted">{p.index}</td>
                        <td className="py-1">{formatDateTimePH(p.at)}</td>
                        <td className="py-1 text-right">
                          {(p.pnl >= 0 ? '+' : '−') + money(Math.abs(p.pnl))}
                        </td>
                        <td className="py-1 text-right">{money(p.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        )}
      </Card>

      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Process</h2>
        <div className="gap-4 lg:columns-2">
          {groups.map((g) => (
            <GroupTable
              key={g.title}
              title={g.title}
              help={GROUP_HELP[g.title]}
              rows={g.rows}
              empty={g.empty}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
