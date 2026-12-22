import { useEffect, useMemo, useState } from 'react';
import { useNavState, type NavState } from '../../lib/backLink';
import { Link, useNavigate, useParams } from 'react-router';
import { initialLevel, useCheckins } from '../../data/checkins';
import { removeScreenshotFiles } from '../../data/screenshots';
import { tagsOfKind, useTags } from '../../data/tags';
import { useDeleteTrade, useSaveTrade, useTrade, useTradeNeighbors } from '../../data/trades';
import { findDayId, useTradingDay } from '../../data/tradingDays';
import type { TradeDetail, TradingDay } from '../../data/types';
import { formatDay, todayPH } from '../../domain/time';
import { dayBiasesAt } from '../../domain/trendFlip';
import { ORDER_TYPES } from '../../domain/trade';
import { Button } from '../../ui/Button';
import { ErrorState, LoadingState } from '../../ui/states';
import { CheckinsSection, type Levels } from '../checkins/CheckinsSection';
import { ChartSection } from '../screenshots/ChartSlots';
import { lowerTimeframes } from '../screenshots/image';
import { OUTCOME_SLOTS, PLAN_SLOTS, useCharts } from '../screenshots/useCharts';
import { GradeBadge, ResultLabel } from './TradeBadges';
import {
  derive,
  draftFromTrade,
  followLtf,
  linkIds,
  newDraft,
  toColumns,
  validate,
  withAutoChecks,
  newTradeErrors,
  type DistUnit,
  type TradeDraft,
} from './tradeDraft';
import { TradeForm } from './TradeForm';
import { NewEntryDialog } from '../journal/NewEntryDialog';
import { TrendBiasButton } from './TrendBiasDialog';
import { loadUnit, saveUnit } from './tradeStyle';

export function NewTradePage() {
  const { dayId } = useParams();
  const day = useTradingDay(dayId);
  const tags = useTags();

  if (day.isPending || tags.isPending) return <LoadingState />;
  if (day.isError) return <ErrorState error={day.error} onRetry={() => void day.refetch()} />;
  return (
    <TradeEditor
      key={`new-${day.data.id}`}
      day={day.data}
      initial={newDraft(day.data, loadUnit())}
    />
  );
}

export function EditTradePage() {
  const { tradeId } = useParams();
  const trade = useTrade(tradeId);
  const tags = useTags();
  const checkins = useCheckins(tradeId);

  if (trade.isPending || tags.isPending) return <LoadingState />;
  if (trade.isError) return <ErrorState error={trade.error} onRetry={() => void trade.refetch()} />;
  return (
    <TradeEditor
      key={trade.data.id}
      day={trade.data.trading_day}
      trade={trade.data}
      initial={draftFromTrade(trade.data, tags.data ?? [], loadUnit())}
      initialSl={initialLevel(
        (checkins.data ?? []).flatMap((c) => c.trade_adjustments),
        'sl',
        trade.data.sl,
      )}
    />
  );
}

export function TradeEditor({
  day,
  trade,
  initial,
  initialSl = null,
}: {
  day: TradingDay;
  trade?: TradeDetail;
  initial: TradeDraft;
  initialSl?: number | null;
}) {
  const [draft, setDraft] = useState(initial);
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial));
  const [errors, setErrors] = useState<string[]>([]);
  const save = useSaveTrade();
  const remove = useDeleteTrade();
  const navigate = useNavigate();
  const nav = useNavState();
  const goBack = () => {
    const { to, state } = backTarget(day, nav);
    navigate(to, { state });
  };
  const tags = useTags();
  const killzoneOrder = useMemo(
    () =>
      tagsOfKind(tags.data, 'killzone', true)
        .sort((a, b) => a.sort - b.sort)
        .map((t) => t.label),
    [tags.data],
  );
  const checked = useMemo(
    () => withAutoChecks(draft, dayBiasesAt(day, draft.killzone, killzoneOrder)),
    [draft, day, killzoneOrder],
  );
  const derived = useMemo(() => derive(checked, initialSl), [checked, initialSl]);
  const charts = useCharts(
    trade?.id ?? null,
    { htf: draft.htfTf, mtf: draft.mtfTf, ltf: draft.ltfTf, outcome: draft.outcomeTf },
    (slot, tf) => {
      const lower = slot === 'htf' ? lowerTimeframes(tf) : null;
      set({
        [`${slot}Tf`]: tf,
        ...(lower && { mtfTf: lower.mtf, ltfTf: lower.ltf }),
      } as Partial<TradeDraft>);
    },
  );
  const dirty = JSON.stringify(draft) !== baseline || charts.staged > 0;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function set(patch: Partial<TradeDraft>) {
    setDraft((d) => ({ ...d, ...followLtf(d, patch) }));
    setErrors([]);
  }

  function applyLevels(levels: Partial<Levels>) {
    const patch: Partial<TradeDraft> = {};
    const level = (p: number) => ({
      price: String(p),
      dist: '',
      unit: draft.sl.unit,
      source: 'price' as const,
    });
    if (levels.entry != null) patch.entry = String(levels.entry);
    if (levels.sl != null) patch.sl = level(levels.sl);
    if (levels.tp != null) patch.tp = { ...level(levels.tp), unit: draft.tp.unit };
    setDraft((d) => ({ ...d, ...patch }));
    setBaseline((b) => JSON.stringify({ ...(JSON.parse(b) as TradeDraft), ...patch }));
  }

  function onUnitChange(unit: DistUnit) {
    saveUnit(unit);
  }

  async function submit() {
    const problems = [...validate(checked), ...(trade ? [] : newTradeErrors(checked))];
    if (problems.length) {
      setErrors(problems);
      return;
    }
    const links = linkIds(draft, day.is_backtest);
    const id = await save.mutateAsync({
      id: trade?.id,
      columns: toColumns(checked, day, initialSl),
      tagIds: links.tagIds,
      pre: links.pre,
      post: links.post,
    });
    setBaseline(JSON.stringify(draft));
    if (trade) {
      await charts.syncTimeframes();
    } else {
      try {
        await charts.flush(id);
      } catch (e) {
        window.alert(
          `The trade was saved, but a chart failed to upload: ${e instanceof Error ? e.message : String(e)}`,
        );
      }
      navigate(`/trades/${id}`, { replace: true, state: nav });
    }
  }

  async function del() {
    if (!trade || !window.confirm('Delete this trade and its charts? This cannot be undone.'))
      return;
    await removeScreenshotFiles({ tradeId: trade.id });
    await remove.mutateAsync(trade.id);
    goBack();
  }

  return (
    <div className="flex flex-col gap-6 pb-24">
      <TradeHeader day={day} trade={trade} draft={draft} grade={derived.rating} dirty={dirty} />
      <TradeForm
        draft={draft}
        set={set}
        derived={derived}
        dayDate={day.date}
        isBacktest={day.is_backtest}
        isNew={!trade}
        onUnitChange={onUnitChange}
        balance={day.account?.starting_balance ?? null}
        planCharts={<ChartSection charts={charts} slots={PLAN_SLOTS} title="Charts" />}
        outcomeCharts={<ChartSection charts={charts} slots={OUTCOME_SLOTS} title="Outcome chart" />}
        checkins={
          trade && (
            <CheckinsSection
              trade={trade}
              isBacktest={day.is_backtest}
              current={{ entry: derived.entry, sl: derived.sl, tp: derived.tp }}
              onLevelsMoved={applyLevels}
            />
          )
        }
      />
      <div className="fixed inset-x-0 bottom-0 z-10 border-t border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-300 flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
          {trade && (
            <Button variant="danger" size="sm" onClick={() => void del()}>
              Delete
            </Button>
          )}
          <div className="min-w-0 flex-1 truncate text-sm">
            {errors.length > 0 ? (
              <span className="text-loss">{errors.join(' ')}</span>
            ) : save.error ? (
              <span className="text-loss">{save.error.message}</span>
            ) : (
              <span className="text-muted">{dirty ? 'Unsaved' : trade ? 'Saved' : ''}</span>
            )}
          </div>
          <Button variant="ghost" onClick={goBack}>
            {dirty ? 'Cancel' : 'Back'}
          </Button>
          <Button onClick={() => void submit()} disabled={save.isPending || (!!trade && !dirty)}>
            {save.isPending ? 'Saving…' : trade ? 'Save trade' : 'Add trade'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function TradeHeader({
  day,
  trade,
  draft,
  grade,
  dirty,
}: {
  day: TradingDay;
  trade?: TradeDetail;
  draft: TradeDraft;
  grade: ReturnType<typeof derive>['rating'];
  dirty: boolean;
}) {
  const direction = derive(draft).direction;
  const neighbors = useTradeNeighbors(trade);
  const nav = useNavState();
  const back = backTarget(day, nav);

  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <Link to={back.to} state={back.state} className="text-xs text-muted hover:text-text">
          ← {nav.back ? nav.back.label : `${formatDay(day.date)} · ${day.account?.name ?? ''}`}
        </Link>
        <h1 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-semibold">
          {trade ? (
            <>
              <span className={direction === 'buy' ? 'text-profit' : 'text-loss'}>
                {direction === 'buy' ? 'Buy' : 'Sell'}
              </span>
              <span>{draft.symbol}</span>
              <span className="text-sm font-normal text-muted">{ORDER_TYPES[draft.orderType]}</span>
            </>
          ) : (
            'New trade'
          )}
          {trade && <GradeBadge grade={grade} />}
          {day.is_backtest && (
            <span className="rounded-full bg-warn/15 px-2 py-0.5 text-xs font-normal text-warn">
              Backtest
            </span>
          )}
        </h1>
        {trade && (
          <div className="mt-1">
            <ResultLabel result={trade.result} />
          </div>
        )}
      </div>
      {/* Right-aligned, also when it wraps under the title on a phone. */}
      <div className="ml-auto flex flex-col items-end gap-1">
        {/* Only while adding: a saved trade's day is edited on the day page. */}
        {!trade && <TrendBiasButton day={day} />}
        {trade && (
          <>
            <div className="flex items-center gap-1">
              <NavButton
                to={tradePath(neighbors.data?.prev?.id)}
                label="← Previous"
                dirty={dirty}
              />
              <NavButton to={tradePath(neighbors.data?.next?.id)} label="Next →" dirty={dirty} />
            </div>
            {/* The account's latest trade (nothing logged after it) can start another on its day;
                an older one starts a new entry instead. */}
            {neighbors.data &&
              (neighbors.data.next ? (
                <NewEntryButton day={day} dirty={dirty} />
              ) : (
                <NavButton to={`/days/${day.id}/trades/new`} label="+ Add trade" dirty={dirty} />
              ))}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * "+ New entry" from an older trade: straight to the account's day for today when it's open
 * already, otherwise the New entry dialog on that account and today's date.
 */
function NewEntryButton({ day, dirty }: { day: TradingDay; dirty: boolean }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function start() {
    if (dirty && !window.confirm('Leave this trade? Unsaved changes will be lost.')) return;
    setBusy(true);
    try {
      const existing = await findDayId(day.account_id, todayPH());
      if (existing) navigate(`/days/${existing}`);
      else setOpen(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => void start()} disabled={busy}>
        + New entry
      </Button>
      <NewEntryDialog
        open={open}
        onClose={() => setOpen(false)}
        defaultBacktest={day.is_backtest}
        defaultAccountId={day.account_id}
      />
    </>
  );
}

const tradePath = (id: string | undefined) => id && `/trades/${id}`;

/**
 * A step to another trade page (the trade logged before or after, or a new one); asks first when
 * there are unsaved changes.
 */
function NavButton({
  to,
  label,
  dirty,
}: {
  to: string | undefined;
  label: string;
  dirty: boolean;
}) {
  const nav = useNavState();
  if (!to)
    return (
      <Button variant="ghost" size="sm" disabled>
        {label}
      </Button>
    );
  return (
    <Link
      to={to}
      state={nav}
      onClick={(e) => {
        if (dirty && !window.confirm('Leave this trade? Unsaved changes will be lost.'))
          e.preventDefault();
      }}
      className="inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium text-muted hover:bg-surface-raised hover:text-text"
    >
      {label}
    </Link>
  );
}

/**
 * Where leaving the trade goes: back to the list it was opened from, else its day (which gets
 * its own back link again, e.g. the calendar).
 */
function backTarget(day: TradingDay, nav: NavState): { to: string; state: NavState | undefined } {
  if (nav.back) return { to: nav.back.to, state: undefined };
  return { to: `/days/${day.id}`, state: nav.dayBack ? { back: nav.dayBack } : undefined };
}
