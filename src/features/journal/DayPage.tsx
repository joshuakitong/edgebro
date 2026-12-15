import { useState } from 'react';
import { useNavState, type NavState } from '../../lib/backLink';
import { Link, useNavigate, useParams } from 'react-router';
import { removeScreenshotFiles } from '../../data/screenshots';
import { tagsOfKind, useTags } from '../../data/tags';
import { useDayTrades } from '../../data/trades';
import { useDeleteDay, useMoveDay, useTradingDay, useUpdateDay } from '../../data/tradingDays';
import type { TradingDay, TradingDayPatch } from '../../data/types';
import { formatDay } from '../../domain/time';
import { parseNumber } from '../../lib/format';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Checkbox, Field, Input, Select, Textarea } from '../../ui/fields';
import { lowerTimeframes } from '../screenshots/image';
import { TimeframeSelect } from '../screenshots/TimeframeSelect';
import { EmptyState, ErrorState, LoadingState } from '../../ui/states';
import { TradeRow } from '../trades/TradeRow';
import { BiasPicker } from './BiasPicker';

function DayDate({ day }: { day: TradingDay }) {
  const move = useMoveDay(day);
  const [editing, setEditing] = useState(false);
  const [date, setDate] = useState(day.date);

  async function save() {
    await move.mutateAsync(date);
    setEditing(false);
  }

  if (!editing)
    return (
      <div className="mt-1 flex items-center gap-1">
        <h1 className="text-xl font-semibold">{formatDay(day.date)}</h1>
        <button
          type="button"
          aria-label="Edit date"
          title="Edit date"
          onClick={() => {
            setDate(day.date);
            move.reset();
            setEditing(true);
          }}
          className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface-raised hover:text-text"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path d="M12 20h9" strokeLinecap="round" />
            <path
              d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    );

  return (
    <div className="mt-1 flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          aria-label="Day date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-44"
        />
        <Button
          size="sm"
          onClick={() => void save()}
          disabled={!date || date === day.date || move.isPending}
        >
          {move.isPending ? 'Saving…' : 'Save date'}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      </div>
      {move.error ? (
        <p className="text-xs text-loss">{move.error.message}</p>
      ) : (
        <p className="text-xs text-muted">Trades and check-ins on this day move with it.</p>
      )}
    </div>
  );
}

const OTHER_REASON = 'Others';

/** Why a day was sat out; "Others" asks for the reason in words. */
const NO_TRADE_REASONS = [
  'High impact news',
  'US bank holiday',
  'Physically tired',
  'Mentally overwhelmed',
  'Emotionally unstable',
  'Spiritually misaligned',
  OTHER_REASON,
];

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
  // Opened from the calendar (or the trade list): the back link returns there.
  const { back } = useNavState();
  const [draft, setDraft] = useState<TradingDayPatch>({});
  const merged = { ...day, ...draft };
  const dirty = Object.keys(draft).length > 0;

  function set<K extends keyof TradingDayPatch>(key: K, value: TradingDayPatch[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  /**
   * Picking an HTF steps its MTF and LTF down with it, in the morning set and the flipped set
   * alike; the others change only themselves.
   */
  function setTimeframe(key: TfKey, tf: string) {
    const lower = key === 'htf_tf' || key === 'flip_htf_tf' ? lowerTimeframes(tf) : null;
    const prefix = key.startsWith('flip_') ? 'flip_' : '';
    setDraft((d) => ({
      ...d,
      [key]: tf,
      ...(lower && { [`${prefix}mtf_tf`]: lower.mtf, [`${prefix}ltf_tf`]: lower.ltf }),
    }));
  }

  /** Ticking "Trend flipped" starts the flipped set from the morning's biases. */
  function setFlipped(on: boolean) {
    setDraft((d) => {
      const m = { ...day, ...d };
      const empty = !m.flip_htf_bias && !m.flip_mtf_bias && !m.flip_ltf_bias;
      return {
        ...d,
        trend_flipped: on,
        ...(on &&
          empty && {
            flip_htf_bias: m.htf_bias,
            flip_mtf_bias: m.mtf_bias,
            flip_ltf_bias: m.ltf_bias,
          }),
        ...(on &&
          !m.flip_htf_tf && {
            flip_htf_tf: m.htf_tf,
            flip_mtf_tf: m.mtf_tf,
            flip_ltf_tf: m.ltf_tf,
          }),
      };
    });
  }

  async function save() {
    const reason = merged.no_trade ? merged.no_trade_reason : null;
    const flipped = merged.trend_flipped;
    await update.mutateAsync({
      ...draft,
      ...(flipped && !merged.flip_killzone && { flip_killzone: FLIP_DEFAULT_KZ }),
      ...(!flipped && {
        flip_killzone: null,
        flip_htf_bias: null,
        flip_mtf_bias: null,
        flip_ltf_bias: null,
        flip_htf_tf: null,
        flip_mtf_tf: null,
        flip_ltf_tf: null,
      }),
      day_note: (merged.day_note ?? '').trim() || null,
      no_trade_reason: reason,
      no_trade_note: reason === OTHER_REASON ? (merged.no_trade_note ?? '').trim() || null : null,
    });
    setDraft({});
  }

  async function del() {
    if (!window.confirm('Delete this day and every trade under it? This cannot be undone.')) return;
    await removeScreenshotFiles({ dayId: day.id });
    await remove.mutateAsync(day.id);
    navigate('/');
  }

  const rows = [
    {
      tfKey: 'htf_tf',
      biasKey: 'htf_bias',
      flipKey: 'flip_htf_bias',
      flipTfKey: 'flip_htf_tf',
      name: 'HTF',
    },
    {
      tfKey: 'mtf_tf',
      biasKey: 'mtf_bias',
      flipKey: 'flip_mtf_bias',
      flipTfKey: 'flip_mtf_tf',
      name: 'MTF',
    },
    {
      tfKey: 'ltf_tf',
      biasKey: 'ltf_bias',
      flipKey: 'flip_ltf_bias',
      flipTfKey: 'flip_ltf_tf',
      name: 'LTF',
    },
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link to={back?.to ?? '/'} className="text-xs text-muted hover:text-text">
            ← {back?.label ?? 'Journal'}
          </Link>
          <DayDate day={day} />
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
              <div className="flex items-center gap-2 sm:min-w-36">
                <span className="w-9 text-xs font-medium text-muted">{r.name}</span>
                <TimeframeSelect
                  label={`${r.name} timeframe`}
                  value={merged[r.tfKey]}
                  onChange={(tf) => setTimeframe(r.tfKey, tf)}
                  className="h-8 w-24"
                  inputClassName="h-8"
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
        <TrendFlip
          merged={merged}
          rows={rows}
          onFlipped={setFlipped}
          set={set}
          setTimeframe={setTimeframe}
        />
        <Field label="Day note" hint="e.g. bank holiday, FOMC at 2pm NY.">
          {(id) => (
            <Textarea
              id={id}
              value={merged.day_note ?? ''}
              onChange={(e) => set('day_note', e.target.value)}
            />
          )}
        </Field>
        <div className="flex flex-wrap items-center gap-3">
          <Checkbox
            label="No trade day"
            checked={merged.no_trade}
            onChange={(e) => set('no_trade', e.target.checked)}
          />
          {merged.no_trade && (
            <Select
              aria-label="No trade reason"
              className="w-56"
              value={merged.no_trade_reason ?? ''}
              onChange={(e) => set('no_trade_reason', e.target.value || null)}
            >
              <option value="">Pick a reason</option>
              {NO_TRADE_REASONS.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </Select>
          )}
          {merged.no_trade && merged.no_trade_reason === OTHER_REASON && (
            <Input
              aria-label="Other reason"
              placeholder="Other reason"
              className="min-w-48 flex-1"
              value={merged.no_trade_note ?? ''}
              onChange={(e) => set('no_trade_note', e.target.value)}
            />
          )}
        </div>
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

      {!merged.no_trade && (
        <DayTrades day={day} beforeAdd={dirty ? save : undefined} saving={update.isPending} />
      )}
      {!day.is_backtest && <EndOfDay day={day} />}
    </div>
  );
}

const FLIP_DEFAULT_KZ = 'NY open';

type TfKey = 'htf_tf' | 'mtf_tf' | 'ltf_tf' | 'flip_htf_tf' | 'flip_mtf_tf' | 'flip_ltf_tf';

type BiasRow = {
  tfKey: 'htf_tf' | 'mtf_tf' | 'ltf_tf';
  flipKey: 'flip_htf_bias' | 'flip_mtf_bias' | 'flip_ltf_bias';
  flipTfKey: 'flip_htf_tf' | 'flip_mtf_tf' | 'flip_ltf_tf';
  name: string;
};

/** "Trend flipped": from the picked killzone on, trades are checked against a second bias set. */
function TrendFlip({
  merged,
  rows,
  onFlipped,
  set,
  setTimeframe,
}: {
  merged: TradingDay;
  rows: readonly BiasRow[];
  onFlipped: (on: boolean) => void;
  set: <K extends keyof TradingDayPatch>(key: K, value: TradingDayPatch[K]) => void;
  setTimeframe: (key: TfKey, tf: string) => void;
}) {
  const tags = useTags();
  const killzones = tagsOfKind(tags.data, 'killzone')
    .slice()
    .sort((a, b) => a.sort - b.sort)
    .map((t) => t.label);
  if (merged.flip_killzone && !killzones.includes(merged.flip_killzone))
    killzones.push(merged.flip_killzone);
  // The flip starts at NY open (else the first killzone) until another one is picked.
  const defaultKz = killzones.includes(FLIP_DEFAULT_KZ) ? FLIP_DEFAULT_KZ : (killzones[0] ?? null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Checkbox
          label="Trend flipped"
          checked={merged.trend_flipped}
          onChange={(e) => {
            onFlipped(e.target.checked);
            if (e.target.checked && !merged.flip_killzone) set('flip_killzone', defaultKz);
          }}
        />
        {merged.trend_flipped && (
          <Select
            aria-label="Flipped from"
            className="w-44"
            value={merged.flip_killzone ?? defaultKz ?? ''}
            onChange={(e) => set('flip_killzone', e.target.value || null)}
          >
            {killzones.map((k) => (
              <option key={k} value={k}>
                From {k}
              </option>
            ))}
          </Select>
        )}
      </div>
      {merged.trend_flipped && (
        <div className="flex flex-col gap-4 border-l-2 border-border pl-4">
          {rows.map((r) => (
            <div key={r.name} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex items-center gap-2 sm:min-w-36">
                <span className="w-9 text-xs font-medium text-muted">{r.name}</span>
                <TimeframeSelect
                  label={`Flipped ${r.name} timeframe`}
                  value={merged[r.flipTfKey] || merged[r.tfKey]}
                  onChange={(tf) => setTimeframe(r.flipTfKey, tf)}
                  className="h-8 w-24"
                  inputClassName="h-8"
                />
              </div>
              <BiasPicker
                label={`Flipped ${r.name} bias`}
                value={merged[r.flipKey]}
                onChange={(b) => set(r.flipKey, b)}
              />
            </div>
          ))}
          <p className="text-xs text-muted">
            Trades from {merged.flip_killzone ?? defaultKz} on are checked against these biases.
          </p>
        </div>
      )}
    </div>
  );
}

function DayTrades({
  day,
  beforeAdd,
  saving = false,
}: {
  day: TradingDay;
  /** Saves the day's unsaved changes first, so the new trade sees its biases. */
  beforeAdd?: () => Promise<void>;
  saving?: boolean;
}) {
  const trades = useDayTrades(day.id);
  const navigate = useNavigate();
  // Handed to the day's trades, so coming back to the day keeps its back link.
  const { back: dayBack } = useNavState();
  const add = async () => {
    if (beforeAdd) {
      try {
        await beforeAdd();
      } catch {
        return; // the day card shows the error
      }
    }
    navigate(`/days/${day.id}/trades/new`, { state: { dayBack } satisfies NavState });
  };

  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Trades</h2>
        <Button size="sm" onClick={() => void add()} disabled={saving}>
          {saving ? 'Saving day…' : 'Add trade'}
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
            <TradeRow key={t.id} trade={t} state={{ dayBack }} />
          ))}
        </Card>
      )}
    </section>
  );
}

const SCORES = [
  { key: 'eod_discipline', label: 'Discipline' },
  { key: 'eod_psychology', label: 'Psychology' },
  { key: 'eod_technical', label: 'Technical' },
] as const;

type ScoreKey = (typeof SCORES)[number]['key'];

/** A 0–10 score as typed: blank is fine, anything else must be a number in range. */
function scoreError(text: string): string | null {
  if (!text.trim()) return null;
  const n = parseNumber(text);
  return n == null || n < 0 || n > 10 ? 'Enter 0 to 10.' : null;
}

function EndOfDay({ day }: { day: TradingDay }) {
  const update = useUpdateDay(day.id);
  const initial = () => ({
    eod_discipline: day.eod_discipline?.toString() ?? '',
    eod_psychology: day.eod_psychology?.toString() ?? '',
    eod_technical: day.eod_technical?.toString() ?? '',
    eod_lessons: day.eod_lessons ?? '',
    eod_journal: day.eod_journal ?? '',
  });
  const [form, setForm] = useState(initial);
  const saved = initial();
  const dirty = (Object.keys(form) as (keyof typeof form)[]).some((k) => form[k] !== saved[k]);
  const invalid = SCORES.some((s) => scoreError(form[s.key]));

  async function save() {
    const score = (k: ScoreKey) => (form[k].trim() ? parseNumber(form[k]) : null);
    const next = await update.mutateAsync({
      eod_discipline: score('eod_discipline'),
      eod_psychology: score('eod_psychology'),
      eod_technical: score('eod_technical'),
      eod_lessons: form.eod_lessons.trim() || null,
      eod_journal: form.eod_journal.trim() || null,
    });
    setForm({
      eod_discipline: next.eod_discipline?.toString() ?? '',
      eod_psychology: next.eod_psychology?.toString() ?? '',
      eod_technical: next.eod_technical?.toString() ?? '',
      eod_lessons: next.eod_lessons ?? '',
      eod_journal: next.eod_journal ?? '',
    });
  }

  return (
    <Card className="flex flex-col gap-5">
      <h2 className="font-semibold">End of day</h2>
      <div className="grid grid-cols-3 gap-3">
        {SCORES.map((s) => (
          <Field key={s.key} label={s.label} error={scoreError(form[s.key])}>
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                placeholder="0–10"
                value={form[s.key]}
                onChange={(e) => setForm((f) => ({ ...f, [s.key]: e.target.value }))}
              />
            )}
          </Field>
        ))}
      </div>
      <Field label="Lessons">
        {(id) => (
          <Textarea
            id={id}
            value={form.eod_lessons}
            onChange={(e) => setForm((f) => ({ ...f, eod_lessons: e.target.value }))}
          />
        )}
      </Field>
      <Field label="Journal">
        {(id) => (
          <Textarea
            id={id}
            value={form.eod_journal}
            onChange={(e) => setForm((f) => ({ ...f, eod_journal: e.target.value }))}
          />
        )}
      </Field>
      <div className="flex items-center justify-end gap-3">
        {update.error && <p className="text-sm text-loss">{update.error.message}</p>}
        {dirty && (
          <Button variant="ghost" onClick={() => setForm(initial())}>
            Discard
          </Button>
        )}
        <Button onClick={() => void save()} disabled={!dirty || invalid || update.isPending}>
          {update.isPending ? 'Saving…' : dirty ? 'Save end of day' : 'Saved'}
        </Button>
      </div>
    </Card>
  );
}
