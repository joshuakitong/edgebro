import { useState } from 'react';
import { useCheckins, useDeleteCheckin, useSaveCheckin } from '../../data/checkins';
import { useTags } from '../../data/tags';
import type { Checkin, TradeDetail } from '../../data/types';
import { dateIn, formatTimePair, timeIn, todayPH, zonedToUtc } from '../../domain/time';
import { ordinal, parseNumber } from '../../lib/format';
import { Button } from '../../ui/Button';
import { Checkbox, Field, Input, Textarea } from '../../ui/fields';
import { TagPicker } from '../tags/TagPicker';
import { Section } from '../trades/TradeForm';

export interface Levels {
  entry: number | null;
  sl: number | null;
  tp: number | null;
}

const FIELD_LABEL = { entry: 'Entry', sl: 'SL', tp: 'TP' } as const;

export function CheckinsSection({
  trade,
  isBacktest,
  current,
  onLevelsMoved,
}: {
  trade: TradeDetail;
  isBacktest: boolean;
  current: Levels;
  onLevelsMoved: (levels: Partial<Levels>) => void;
}) {
  const checkins = useCheckins(trade.id);
  const [editing, setEditing] = useState<Checkin | 'new' | null>(null);
  const list = checkins.data ?? [];

  return (
    <Section
      title="Check-ins"
      aside={
        editing === null && (
          <Button size="sm" variant="secondary" onClick={() => setEditing('new')}>
            Add check-in
          </Button>
        )
      }
    >
      {list.length === 0 && editing === null && (
        <p className="text-muted">No check-ins yet. Log one each time you look at the trade.</p>
      )}
      <ol className="flex flex-col gap-4">
        {list.map((c, i) =>
          editing !== 'new' && editing?.id === c.id ? (
            <li key={c.id}>
              <CheckinForm
                trade={trade}
                isBacktest={isBacktest}
                current={current}
                checkin={c}
                title={`${ordinal(i + 1)} check-in`}
                onDone={() => setEditing(null)}
                onLevelsMoved={onLevelsMoved}
              />
            </li>
          ) : (
            <CheckinItem
              key={c.id}
              checkin={c}
              index={i}
              isBacktest={isBacktest}
              onEdit={() => setEditing(c)}
            />
          ),
        )}
      </ol>
      {editing === 'new' && (
        <CheckinForm
          trade={trade}
          isBacktest={isBacktest}
          current={current}
          title={`${ordinal(list.length + 1)} check-in`}
          onDone={() => setEditing(null)}
          onLevelsMoved={onLevelsMoved}
        />
      )}
    </Section>
  );
}

function CheckinItem({
  checkin,
  index,
  isBacktest,
  onEdit,
}: {
  checkin: Checkin;
  index: number;
  isBacktest: boolean;
  onEdit: () => void;
}) {
  const tags = useTags();
  const remove = useDeleteCheckin();
  const label = (id: string) => tags.data?.find((t) => t.id === id)?.label ?? '';

  async function del() {
    const moved = checkin.trade_adjustments.length > 0;
    const msg = moved
      ? 'Delete this check-in? The levels it moved go back to what they were.'
      : 'Delete this check-in?';
    if (!window.confirm(msg)) return;
    await remove.mutateAsync({ checkinId: checkin.id, tradeId: checkin.trade_id });
  }

  return (
    <li className="group flex flex-col gap-1.5 border-l-2 border-border pl-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs">
          <span className="font-medium">{ordinal(index + 1)} check-in</span>
          <span className="text-muted"> · {formatTimePair(checkin.at)}</span>
        </p>
        <div className="flex gap-1 sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100">
          <Button variant="ghost" size="sm" onClick={onEdit}>
            Edit
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void del()}>
            Delete
          </Button>
        </div>
      </div>
      {checkin.body && <p className="whitespace-pre-wrap">{checkin.body}</p>}
      {checkin.trade_adjustments.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 text-xs">
          {checkin.trade_adjustments.map((a) => (
            <li key={a.id} className="text-warn num">
              {FIELD_LABEL[a.field]} {a.old_value ?? '—'} → {a.new_value ?? '—'}
            </li>
          ))}
        </ul>
      )}
      {!isBacktest && checkin.journal_emotions.length > 0 && (
        <p className="text-xs text-accent">
          {checkin.journal_emotions.map((e) => label(e.tag_id)).join(' · ')}
        </p>
      )}
    </li>
  );
}

function CheckinForm({
  trade,
  isBacktest,
  current,
  checkin,
  title,
  onDone,
  onLevelsMoved,
}: {
  trade: TradeDetail;
  isBacktest: boolean;
  current: Levels;
  checkin?: Checkin;
  title: string;
  onDone: () => void;
  onLevelsMoved: (levels: Partial<Levels>) => void;
}) {
  const save = useSaveCheckin();
  const now = new Date();
  const startDate = checkin
    ? dateIn(new Date(checkin.at))
    : isBacktest
      ? trade.trading_day.date
      : todayPH(now);
  const [date, setDate] = useState(startDate);
  const [time, setTime] = useState(
    checkin ? timeIn(new Date(checkin.at)) : isBacktest ? '' : timeIn(now),
  );
  const [body, setBody] = useState(checkin?.body ?? '');
  const [emotions, setEmotions] = useState(checkin?.journal_emotions.map((e) => e.tag_id) ?? []);
  const [moved, setMoved] = useState(false);
  const str = (n: number | null) => (n == null ? '' : String(n));
  const [entry, setEntry] = useState(str(current.entry));
  const [sl, setSl] = useState(str(current.sl));
  const [tp, setTp] = useState(str(current.tp));

  async function submit() {
    const changed = (text: string, now: number | null) => {
      const n = parseNumber(text);
      return moved && n != null && n !== now ? n : null;
    };
    const next = {
      entry: changed(entry, current.entry),
      sl: changed(sl, current.sl),
      tp: changed(tp, current.tp),
    };
    await save.mutateAsync({
      tradeId: trade.id,
      checkinId: checkin?.id,
      at: zonedToUtc(date, time || '00:00'),
      body,
      emotions: isBacktest ? [] : emotions,
      newEntry: checkin ? null : next.entry,
      newSl: checkin ? null : next.sl,
      newTp: checkin ? null : next.tp,
    });
    if (!checkin) {
      const patch = Object.fromEntries(Object.entries(next).filter(([, v]) => v != null));
      if (Object.keys(patch).length) onLevelsMoved(patch);
    }
    onDone();
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-bg p-4">
      <p className="text-xs font-medium">{title}</p>
      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
        <Input
          type="date"
          aria-label="Check-in date"
          className="min-w-0"
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Input
          type="time"
          aria-label="Check-in time (PHT)"
          className="min-w-0"
          value={time}
          onChange={(e) => setTime(e.target.value)}
        />
      </div>
      <Textarea
        aria-label="Check-in journal"
        placeholder="What changed since the last look?"
        value={body}
        autoFocus
        onChange={(e) => setBody(e.target.value)}
      />
      {!isBacktest && (
        <TagPicker
          kind="emotion"
          label="Check-in emotions"
          selected={emotions}
          onChange={setEmotions}
        />
      )}
      {!checkin && (
        <>
          <Checkbox
            label="Moved exit level(s)"
            checked={moved}
            onChange={(e) => setMoved(e.target.checked)}
          />
          {moved && (
            <div className="grid grid-cols-3 gap-2">
              <Field label="New entry">
                {(id) => (
                  <Input
                    id={id}
                    className="num"
                    inputMode="decimal"
                    value={entry}
                    onChange={(e) => setEntry(e.target.value)}
                  />
                )}
              </Field>
              <Field label="New SL">
                {(id) => (
                  <Input
                    id={id}
                    className="num"
                    inputMode="decimal"
                    value={sl}
                    onChange={(e) => setSl(e.target.value)}
                  />
                )}
              </Field>
              <Field label="New TP">
                {(id) => (
                  <Input
                    id={id}
                    className="num"
                    inputMode="decimal"
                    value={tp}
                    onChange={(e) => setTp(e.target.value)}
                  />
                )}
              </Field>
            </div>
          )}
        </>
      )}
      {save.error && <p className="text-sm text-loss">{save.error.message}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onDone}>
          Cancel
        </Button>
        <Button size="sm" onClick={() => void submit()} disabled={save.isPending}>
          {checkin ? 'Save check-in' : 'Log check-in'}
        </Button>
      </div>
    </div>
  );
}
