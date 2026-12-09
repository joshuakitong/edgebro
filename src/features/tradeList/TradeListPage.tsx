import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { accountsForMode, useAccounts, useScopedAccounts } from '../../data/accounts';
import { tagsOfKind, useTags } from '../../data/tags';
import { useTradeList } from '../../data/trades';
import type { TradeListItem } from '../../data/types';
import { summarize } from '../../domain/stats';
import {
  dateIn,
  formatDateTimePH,
  formatDay,
  formatTimePair,
  groupByMonth,
} from '../../domain/time';
import { RESULTS, type Grade } from '../../domain/trade';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Chip } from '../../ui/Chip';
import { Checkbox, Input, Select } from '../../ui/fields';
import { Segmented } from '../../ui/Segmented';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../ui/states';
import { TradeRow } from '../trades/TradeRow';
import { RESULT_TONE } from '../trades/tradeStyle';
import {
  activeFilterCount,
  EMPTY_FILTERS,
  filtersToParams,
  parseFilters,
  sortTrades,
  toggle,
  type ResultFilter,
  type TradeFilters,
} from './filters';
import { SummaryStrip } from './SummaryStrip';
import { useScope } from '../../lib/scope';

const GRADES: Grade[] = ['A+', 'A', 'B', 'C', 'F'];

export function TradeListPage() {
  const [params, setParams] = useSearchParams();
  const [scope, setScope] = useScope();
  const { account } = useScopedAccounts();
  const filters = useMemo(
    () => ({ ...parseFilters(params), mode: scope.mode, account }),
    [params, scope.mode, account],
  );
  const trades = useTradeList(filters);
  const [open, setOpen] = useState(false);
  const active = activeFilterCount(filters);

  function update(patch: Partial<TradeFilters>) {
    const next = { ...filters, ...patch };
    if (next.mode !== filters.mode) setScope({ mode: next.mode });
    if (next.account !== filters.account) setScope({ account: next.account });
    // Mode and account live in the shared scope, not the URL.
    setParams(filtersToParams({ ...next, mode: 'live', account: null }), { replace: true });
  }

  const byLogged = filters.mode === 'backtest' && filters.byLogged;
  const sorted = useMemo(
    () => sortTrades(trades.data ?? [], filters.sort, byLogged),
    [trades.data, filters.sort, byLogged],
  );
  const summary = useMemo(() => summarize(sorted), [sorted]);

  return (
    <>
      <PageHeader
        title="Trades"
        actions={
          <Segmented
            label="Live or backtest"
            value={filters.mode}
            onChange={(mode) => update({ mode })}
            options={[
              { value: 'live', label: 'Live' },
              { value: 'backtest', label: 'Backtest' },
            ]}
          />
        }
      />

      <div className="mb-4 flex items-center gap-2 lg:hidden">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
        >
          Filters{active ? ` (${active})` : ''}
        </Button>
        {active > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => update({ ...EMPTY_FILTERS, mode: filters.mode })}
          >
            Clear
          </Button>
        )}
      </div>
      <div className={`${open ? 'block' : 'hidden'} mb-6 lg:block`}>
        <FilterBar filters={filters} update={update} active={active} />
      </div>

      {trades.isPending ? (
        <LoadingState />
      ) : trades.isError ? (
        <ErrorState error={trades.error} onRetry={() => void trades.refetch()} />
      ) : sorted.length === 0 ? (
        <EmptyState
          title={active ? 'No trades match these filters' : 'No trades yet'}
          body={active ? 'Loosen a filter or clear them.' : 'Trades you journal show up here.'}
        />
      ) : (
        <div className="flex flex-col gap-6">
          <SummaryStrip s={summary} />
          <TradeGroups trades={sorted} byLogged={byLogged} />
        </div>
      )}
    </>
  );
}

function FilterBar({
  filters,
  update,
  active,
}: {
  filters: TradeFilters;
  update: (p: Partial<TradeFilters>) => void;
  active: number;
}) {
  const accounts = useAccounts();
  const tags = useTags();
  const killzones = tagsOfKind(tags.data, 'killzone');
  const logged = filters.mode === 'backtest' && filters.byLogged;

  return (
    <Card className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select
          aria-label="Account"
          value={filters.account ?? ''}
          onChange={(e) => update({ account: e.target.value || null })}
        >
          <option value="">All accounts</option>
          {accountsForMode(accounts.data ?? [], filters.mode).map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
              {a.archived ? ' (archived)' : ''}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Killzone"
          value={filters.killzone ?? ''}
          onChange={(e) => update({ killzone: e.target.value || null })}
        >
          <option value="">Any killzone</option>
          {killzones.map((k) => (
            <option key={k.id}>{k.label}</option>
          ))}
        </Select>
        <label className="flex items-center gap-2">
          <span className="w-9 text-xs text-muted">From</span>
          <Input
            type="date"
            aria-label="From date"
            className="min-w-0"
            value={filters.from ?? ''}
            onChange={(e) => update({ from: e.target.value || null })}
          />
        </label>
        <label className="flex items-center gap-2">
          <span className="w-9 text-xs text-muted">To</span>
          <Input
            type="date"
            aria-label="To date"
            className="min-w-0"
            value={filters.to ?? ''}
            onChange={(e) => update({ to: e.target.value || null })}
          />
        </label>
        <Select
          aria-label="Sort"
          value={filters.sort}
          onChange={(e) => update({ sort: e.target.value as 'asc' | 'desc' })}
        >
          <option value="desc">{logged ? 'Last logged first' : 'Newest first'}</option>
          <option value="asc">{logged ? 'First logged first' : 'Oldest first'}</option>
        </Select>
      </div>
      {filters.mode === 'backtest' && (
        <div className="flex flex-col gap-0.5">
          <Checkbox
            label="Sort by date logged"
            checked={filters.byLogged}
            onChange={(e) => update({ byLogged: e.target.checked })}
          />
          <p className="text-xs text-muted">
            {filters.byLogged
              ? 'Ordered by when you journaled each backtest trade.'
              : "Ordered by each trade's own date and entry time. Tick to order by when you journaled them."}
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted">Result</span>
        <Chip
          tone="accent"
          selected={filters.results.includes('open')}
          onClick={() => update({ results: toggle(filters.results, 'open') })}
        >
          Open
        </Chip>
        {(Object.keys(RESULTS) as ResultFilter[]).map((r) => (
          <Chip
            key={r}
            tone={RESULT_TONE[r as keyof typeof RESULTS]}
            selected={filters.results.includes(r)}
            onClick={() => update({ results: toggle(filters.results, r) })}
          >
            {RESULTS[r as keyof typeof RESULTS]}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted">Rating</span>
        <Chip
          tone="warn"
          selected={filters.imported}
          onClick={() => update({ imported: !filters.imported })}
          className="order-last"
        >
          Imported only
        </Chip>
        {GRADES.map((g) => (
          <Chip
            key={g}
            selected={filters.ratings.includes(g)}
            onClick={() => update({ ratings: toggle(filters.ratings, g) })}
          >
            {g}
          </Chip>
        ))}
        {active > 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto hidden lg:inline-flex"
            onClick={() => update({ ...EMPTY_FILTERS, mode: filters.mode })}
          >
            Clear filters
          </Button>
        )}
      </div>
    </Card>
  );
}

function TradeGroups({ trades, byLogged }: { trades: TradeListItem[]; byLogged: boolean }) {
  // Grouped by the month the list is ordered by: logged month or trade month.
  const groups = groupByMonth(
    trades.map((t) => ({
      ...t,
      date: byLogged ? dateIn(new Date(t.created_at)) : t.trading_day.date,
    })),
  );
  return (
    <div className="flex flex-col gap-6">
      {groups.map(([month, rows]) => (
        <section key={month} className="flex flex-col gap-2">
          <h2 className="text-xs font-medium tracking-wide text-muted uppercase">{month}</h2>
          <Card flush className="divide-y divide-border">
            {rows.map((t) => (
              <TradeRow
                key={t.id}
                trade={t}
                extra={`${byLogged ? `Logged ${formatDateTimePH(t.created_at)} · Trade ` : ''}${formatDay(t.trading_day.date)} · ${t.opened_at ? formatTimePair(t.opened_at) : 'no time'} · ${t.trading_day.account?.name ?? ''}`}
              />
            ))}
          </Card>
        </section>
      ))}
    </div>
  );
}
