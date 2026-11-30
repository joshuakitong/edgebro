import { useState } from 'react';
import { Link } from 'react-router';
import { useScope } from '../../lib/scope';
import { useScopedAccounts } from '../../data/accounts';
import { useTradingDays } from '../../data/tradingDays';
import type { TradingDay } from '../../data/types';
import { formatDay, groupByMonth } from '../../domain/time';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Select } from '../../ui/fields';
import { Segmented } from '../../ui/Segmented';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../ui/states';
import { BiasBadge } from './BiasPicker';
import { NewEntryDialog } from './NewEntryDialog';

type View = 'live' | 'backtest';

export function JournalPage() {
  const [scope, setScope] = useScope();
  const view: View = scope.mode;
  const { options: accountOptions, account } = useScopedAccounts();
  const days = useTradingDays(view === 'backtest', account);
  const [creating, setCreating] = useState(false);

  return (
    <>
      <PageHeader
        title="Journal"
        actions={<Button onClick={() => setCreating(true)}>New entry</Button>}
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <Segmented
          label="Live or backtest"
          value={view}
          onChange={(mode) => setScope({ mode })}
          options={[
            { value: 'live', label: 'Live' },
            { value: 'backtest', label: 'Backtest' },
          ]}
        />
        <Select
          aria-label="Account"
          className="h-9 w-auto"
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
      </div>

      {days.isPending ? (
        <LoadingState />
      ) : days.isError ? (
        <ErrorState error={days.error} onRetry={() => void days.refetch()} />
      ) : days.data.length === 0 ? (
        <EmptyState
          title={view === 'live' ? 'Nothing journaled yet' : 'No backtests yet'}
          body="Open a trading day to record your biases, then add the trades under it."
          action={<Button onClick={() => setCreating(true)}>New entry</Button>}
        />
      ) : (
        <DayList days={days.data} />
      )}

      <NewEntryDialog
        open={creating}
        onClose={() => setCreating(false)}
        defaultBacktest={view === 'backtest'}
      />
    </>
  );
}

function DayList({ days }: { days: TradingDay[] }) {
  return (
    <div className="flex flex-col gap-6">
      {groupByMonth(days).map(([month, rows]) => (
        <section key={month} className="flex flex-col gap-2">
          <h2 className="text-xs font-medium tracking-wide text-muted uppercase">{month}</h2>
          <Card flush className="divide-y divide-border">
            {rows.map((d) => (
              <DayRow key={d.id} day={d} />
            ))}
          </Card>
        </section>
      ))}
    </div>
  );
}

function DayRow({ day }: { day: TradingDay }) {
  return (
    <Link
      to={`/days/${day.id}`}
      className="flex flex-col gap-1.5 px-4 py-3 transition-colors hover:bg-surface-raised sm:flex-row sm:items-center sm:gap-6 sm:px-6"
    >
      <div className="flex min-w-0 items-baseline gap-3 sm:w-56">
        <span className="font-medium whitespace-nowrap">{formatDay(day.date)}</span>
        <span className="truncate text-xs text-muted">{day.account?.name}</span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        <BiasBadge bias={day.htf_bias} tf={day.htf_tf} />
        <BiasBadge bias={day.mtf_bias} tf={day.mtf_tf} />
        <BiasBadge bias={day.ltf_bias} tf={day.ltf_tf} />
      </div>
      {day.day_note && (
        <p className="min-w-0 truncate text-xs text-muted sm:flex-1 sm:text-right">
          {day.day_note}
        </p>
      )}
    </Link>
  );
}
