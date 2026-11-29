import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { removeScreenshotFiles } from '../../data/screenshots';
import { useDayTrades } from '../../data/trades';
import { useDeleteDay, useTradingDay, useUpdateDay } from '../../data/tradingDays';
import type { TradingDay, TradingDayPatch } from '../../data/types';
import { formatDay } from '../../domain/time';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Field, Input, Textarea } from '../../ui/fields';
import { EmptyState, ErrorState, LoadingState } from '../../ui/states';
import { TradeRow } from '../trades/TradeRow';
import { BiasPicker } from './BiasPicker';

export function DayPage() {
  const { dayId } = useParams();
  const day = useTradingDay(dayId);

  if (day.isPending) return <LoadingState />;
  if (day.isError) return <ErrorState error={day.error} onRetry={() => void day.refetch()} />;
  return <DayView key={day.data.id} day={day.data} />;
}

function DayView({ day }: { day: TradingDay }) {
  const update = useUpdateDay(day.id);
  const remove = useDeleteDay();
  const navigate = useNavigate();
  const [draft, setDraft] = useState<TradingDayPatch>({});
  const merged = { ...day, ...draft };
  const dirty = Object.keys(draft).length > 0;

  function set<K extends keyof TradingDayPatch>(key: K, value: TradingDayPatch[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  async function save() {
    await update.mutateAsync({ ...draft, day_note: (merged.day_note ?? '').trim() || null });
    setDraft({});
  }

  async function del() {
    if (!window.confirm('Delete this day and every trade under it? This cannot be undone.')) return;
    await removeScreenshotFiles({ dayId: day.id });
    await remove.mutateAsync(day.id);
    navigate(day.is_backtest ? '/?view=backtest' : '/');
  }

  const rows = [
    { tfKey: 'htf_tf', biasKey: 'htf_bias', name: 'HTF' },
    { tfKey: 'mtf_tf', biasKey: 'mtf_bias', name: 'MTF' },
    { tfKey: 'ltf_tf', biasKey: 'ltf_bias', name: 'LTF' },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to={day.is_backtest ? '/?view=backtest' : '/'}
            className="text-xs text-muted hover:text-text"
          >
            ← Journal
          </Link>
          <h1 className="mt-1 text-xl font-semibold">{formatDay(day.date)}</h1>
          <p className="text-muted">
            {day.account?.name}
            {day.is_backtest && (
              <span className="ml-2 rounded-full bg-warn/15 px-2 py-0.5 text-xs text-warn">
                Backtest
              </span>
            )}
          </p>
        </div>
        <Button variant="danger" size="sm" onClick={() => void del()}>
          Delete day
        </Button>
      </div>

      <Card className="flex flex-col gap-5">
        <h2 className="font-semibold">Trend bias</h2>
        <div className="flex flex-col gap-4">
          {rows.map((r) => (
            <div key={r.name} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex items-center gap-2 sm:w-36">
                <span className="w-9 text-xs font-medium text-muted">{r.name}</span>
                <Input
                  aria-label={`${r.name} timeframe`}
                  value={merged[r.tfKey]}
                  onChange={(e) => set(r.tfKey, e.target.value)}
                  className="h-8 w-16 text-center"
                />
              </div>
              <BiasPicker
                label={`${r.name} bias`}
                value={merged[r.biasKey]}
                onChange={(b) => set(r.biasKey, b)}
              />
            </div>
          ))}
        </div>
        <Field label="Day note" hint="e.g. bank holiday, FOMC at 2pm NY.">
          {(id) => (
            <Textarea
              id={id}
              value={merged.day_note ?? ''}
              onChange={(e) => set('day_note', e.target.value)}
            />
          )}
        </Field>
        <div className="flex items-center justify-end gap-3">
          {update.error && <p className="text-sm text-loss">{update.error.message}</p>}
          {dirty && (
            <Button variant="ghost" onClick={() => setDraft({})}>
              Discard
            </Button>
          )}
          <Button onClick={() => void save()} disabled={!dirty || update.isPending}>
            {update.isPending ? 'Saving…' : dirty ? 'Save day' : 'Saved'}
          </Button>
        </div>
      </Card>

      <DayTrades day={day} />
    </div>
  );
}

function DayTrades({ day }: { day: TradingDay }) {
  const trades = useDayTrades(day.id);
  const navigate = useNavigate();
  const add = () => navigate(`/days/${day.id}/trades/new`);

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Trades</h2>
        <Button size="sm" onClick={add}>
          Add trade
        </Button>
      </div>
      {trades.isPending ? (
        <LoadingState />
      ) : trades.isError ? (
        <ErrorState error={trades.error} onRetry={() => void trades.refetch()} />
      ) : trades.data.length === 0 ? (
        <EmptyState
          title="No trades yet"
          body="Add the setup you took, or the one you planned and cancelled."
        />
      ) : (
        <Card flush className="divide-y divide-border">
          {trades.data.map((t) => (
            <TradeRow key={t.id} trade={t} />
          ))}
        </Card>
      )}
    </section>
  );
}
