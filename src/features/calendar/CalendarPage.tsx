import { useMemo } from 'react';
import { useHere, type NavState } from '../../lib/backLink';
import { Link, useSearchParams } from 'react-router';
import { useScopedAccounts } from '../../data/accounts';
import { useScope } from '../../lib/scope';
import { useCalendarDays, useLatestDayDate } from '../../data/tradingDays';
import { summarize } from '../../domain/stats';
import { todayPH } from '../../domain/time';
import { formatMoney, formatSigned } from '../../lib/format';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { cn } from '../../ui/cn';
import { Select } from '../../ui/fields';
import { Segmented } from '../../ui/Segmented';
import { ErrorState, LoadingState, PageHeader } from '../../ui/states';
import { SummaryStrip } from '../tradeList/SummaryStrip';
import {
  aggregateDays,
  monthGrid,
  monthKey,
  parseMonth,
  shiftMonth,
  weekTotal,
  type DayAgg,
  type DayTone,
} from './calendar';

const TONE: Record<DayTone, string> = {
  profit: 'bg-profit/10 border-profit/30',
  loss: 'bg-loss/10 border-loss/30',
  neutral: 'bg-surface-raised border-border',
  muted: 'bg-surface border-border',
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const today = todayPH();
  const [scope, setScope] = useScope();
  const mode = scope.mode;
  const metric = params.get('metric') === 'usd' ? 'usd' : 'r';
  const { options: accountOptions, account } = useScopedAccounts();
  // Backtests sit on past dates, so without a chosen month they open on the newest entry's month.
  const latest = useLatestDayDate(true, account, mode === 'backtest' && !params.get('month'));
  const fallbackMonth = mode === 'backtest' ? (latest.data?.slice(0, 7) ?? null) : null;
  const { year, month } = parseMonth(params.get('month') ?? fallbackMonth, today);
  const weeks = useMemo(() => monthGrid(year, month), [year, month]);
  const range = { from: weeks[0][0].date, to: weeks.at(-1)!.at(-1)!.date };
  const days = useCalendarDays(range, mode === 'backtest', account);

  const aggs = useMemo(() => aggregateDays(days.data ?? []), [days.data]);
  const monthSummary = useMemo(
    () =>
      summarize(
        (days.data ?? [])
          .filter((d) => d.date.startsWith(monthKey(year, month)))
          .flatMap((d) => d.trades),
      ),
    [days.data, year, month],
  );

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  }

  const go = (delta: number) => {
    const m = shiftMonth(year, month, delta);
    update({ month: monthKey(m.year, m.month) });
  };

  const title = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)));

  return (
    <>
      <PageHeader
        title="Calendar"
        actions={
          <Segmented
            label="Live or backtest"
            value={mode}
            onChange={(v) => setScope({ mode: v })}
            options={[
              { value: 'live', label: 'Live' },
              { value: 'backtest', label: 'Backtest' },
            ]}
          />
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" aria-label="Previous month" onClick={() => go(-1)}>
            ‹
          </Button>
          <h2 className="min-w-36 text-center text-base font-semibold">{title}</h2>
          <Button variant="ghost" size="sm" aria-label="Next month" onClick={() => go(1)}>
            ›
          </Button>
        </div>
        <Button variant="ghost" size="sm" onClick={() => update({ month: today.slice(0, 7) })}>
          Today
        </Button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select
            aria-label="Account"
            className="h-8 w-auto"
            value={account ?? ''}
            onChange={(e) => setScope({ account: e.target.value || null })}
          >
            <option value="">All accounts</option>
            {accountOptions.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
          <Segmented
            label="Show R or dollars"
            value={metric}
            onChange={(v) => update({ metric: v === 'r' ? null : v })}
            options={[
              { value: 'r', label: 'R' },
              { value: 'usd', label: '$' },
            ]}
          />
        </div>
      </div>

      {days.isPending ? (
        <LoadingState />
      ) : days.isError ? (
        <ErrorState error={days.error} onRetry={() => void days.refetch()} />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_7rem]">
            <Card flush className="overflow-hidden">
              <div className="grid grid-cols-7 border-b border-border text-xs text-muted">
                {WEEKDAYS.map((d) => (
                  <div key={d} className="px-2 py-2 text-center sm:text-left">
                    {d}
                  </div>
                ))}
              </div>
              {weeks.map((week) => (
                <div key={week[0].date} className="grid grid-cols-7 gap-1 p-1">
                  {week.map((cell) => (
                    <DayCellView
                      key={cell.date}
                      date={cell.date}
                      inMonth={cell.inMonth}
                      weekend={cell.weekend}
                      today={cell.date === today}
                      agg={aggs.get(cell.date)}
                      metric={metric}
                    />
                  ))}
                </div>
              ))}
            </Card>
            {/* Weekly totals: a separate table beside the month, its rows lined up with the weeks. */}
            <Card flush className="hidden overflow-hidden lg:block">
              <div className="border-b border-border px-2 py-2 text-center text-xs text-muted">
                Week
              </div>
              {weeks.map((week) => {
                const total = weekTotal(week, aggs);
                return (
                  <div key={week[0].date} className="p-1">
                    <div className="flex min-h-24 flex-col items-center justify-center rounded-md border border-text/10 p-2 text-center">
                      {total.count > 0 ? (
                        <>
                          <Value metric={metric} r={total.r} pnl={total.pnl} />
                          <span className="text-xs text-muted">
                            {total.count} trade{total.count === 1 ? '' : 's'}
                          </span>
                        </>
                      ) : (
                        <span className="text-xs text-muted">-</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </Card>
          </div>
          <SummaryStrip s={monthSummary} />
        </div>
      )}
    </>
  );
}

function Value({ metric, r, pnl }: { metric: 'r' | 'usd'; r: number; pnl: number }) {
  const n = metric === 'r' ? r : pnl;
  const tone = n > 0 ? 'text-profit' : n < 0 ? 'text-loss' : 'text-muted';
  return (
    <span className={cn('text-xs font-semibold num sm:text-sm', tone)}>
      {metric === 'r' ? formatSigned(r, 1, 'R') : formatMoney(pnl)}
    </span>
  );
}

function DayCellView({
  date,
  inMonth,
  weekend,
  today,
  agg,
  metric,
}: {
  date: string;
  inMonth: boolean;
  weekend: boolean;
  today: boolean;
  agg: DayAgg | undefined;
  metric: 'r' | 'usd';
}) {
  const here = useHere('Calendar');
  const day = Number(date.slice(8));
  const className = cn(
    'flex aspect-square min-w-0 flex-col justify-between rounded-md border p-1.5 sm:aspect-auto sm:min-h-24 sm:p-2',
    agg ? TONE[agg.tone] : 'border-text/10',
    !inMonth && 'opacity-35',
    weekend && !agg && 'opacity-50',
  );
  const content = (
    <>
      <span
        className={cn(
          'text-xs num',
          today
            ? 'grid size-5 place-items-center rounded-full bg-accent text-accent-contrast'
            : 'text-muted',
        )}
      >
        {day}
      </span>
      {agg && (
        <div className="flex min-w-0 flex-col items-start">
          {agg.tone !== 'muted' && <Value metric={metric} r={agg.r} pnl={agg.pnl} />}
          <span className="hidden truncate text-xs text-muted sm:block">
            {agg.count} trade{agg.count === 1 ? '' : 's'}
          </span>
        </div>
      )}
    </>
  );

  if (!agg) return <div className={className}>{content}</div>;
  const to = agg.dayIds.length === 1 ? `/days/${agg.dayIds[0]}` : `/trades?from=${date}&to=${date}`;
  return (
    <Link
      to={to}
      state={{ back: here } satisfies NavState}
      className={cn(className, 'transition-colors hover:border-muted')}
      aria-label={`${date}: ${agg.count} trades`}
    >
      {content}
    </Link>
  );
}
