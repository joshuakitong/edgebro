import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useAccounts } from '../../data/accounts';
import { saveKeepEntry, type ReviewEntry } from '../../data/keepImport';
import { useTags } from '../../data/tags';
import { parseKeepNote, parseTakeoutNote, type ParsedEntry } from '../../domain/keep/parse';
import { formatDay } from '../../domain/time';
import { BIASES, ORDER_TYPES, RESULTS, type OrderType, type Result } from '../../domain/trade';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { cn } from '../../ui/cn';
import { Checkbox, Field, Input, Select, Textarea } from '../../ui/fields';
import { PageHeader } from '../../ui/states';
import { GradeBadge } from '../trades/TradeBadges';
import { derive, validate, type TradeDraft } from '../trades/tradeDraft';
import { draftFromKeep } from './toDraft';

let seq = 0;

export function KeepImportPage() {
  const accounts = useAccounts();
  const tags = useTags();
  const qc = useQueryClient();
  const active = (accounts.data ?? []).filter((a) => !a.archived);
  const [accountId, setAccountId] = useState<string | null>(null);
  const account = accountId ?? active[0]?.id ?? null;
  // Backtest notes go to backtest accounts: the flag follows the chosen account's type.
  const backtest = active.find((a) => a.id === account)?.type === 'backtest';
  const [entries, setEntries] = useState<ReviewEntry[]>([]);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const [done, setDone] = useState<{ title: string; dayId: string; trades: number }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const files = useRef<HTMLInputElement>(null);

  function add(parsed: ParsedEntry) {
    const date = parsed.date ?? '';
    setEntries((list) => [
      ...list,
      {
        key: `k${++seq}`,
        include: true,
        date,
        parsed,
        trades: parsed.trades.map((t) => ({
          include: true,
          draft: draftFromKeep(
            t,
            { date: date || '2000-01-01', is_backtest: backtest },
            tags.data ?? [],
          ),
          checkins: t.checkins.map((c) => c.body),
        })),
      },
    ]);
  }

  async function readFiles(list: FileList | null) {
    for (const f of Array.from(list ?? [])) {
      try {
        const text = await f.text();
        if (f.name.endsWith('.json')) {
          const parsed = parseTakeoutNote(JSON.parse(text));
          if (parsed && (parsed.trades.length || parsed.htf || parsed.mtf || parsed.ltf))
            add(parsed);
        } else {
          add(parseKeepNote(f.name.replace(/\.\w+$/, ''), text));
        }
      } catch {
        setError(`Couldn't read ${f.name}.`);
      }
    }
  }

  function update(key: string, patch: Partial<ReviewEntry>) {
    setEntries((list) => list.map((e) => (e.key === key ? { ...e, ...patch } : e)));
  }

  function updateTrade(key: string, i: number, patch: Partial<TradeDraft> | { include: boolean }) {
    setEntries((list) =>
      list.map((e) =>
        e.key !== key
          ? e
          : {
              ...e,
              trades: e.trades.map((t, j) =>
                j !== i
                  ? t
                  : 'include' in patch
                    ? { ...t, include: patch.include }
                    : { ...t, draft: { ...t.draft, ...patch } },
              ),
            },
      ),
    );
  }

  const selected = entries.filter((e) => e.include);
  const blocking = selected.flatMap((e) => [
    ...(!e.date ? [`${e.parsed.title || 'Untitled'}: pick a date`] : []),
    ...e.trades
      .filter((t) => t.include)
      .flatMap((t, i) =>
        validate(t.draft).map((p) => `${e.parsed.title || e.date} trade ${i + 1}: ${p}`),
      ),
  ]);

  async function saveAll() {
    if (!account) return;
    setError(null);
    const results: typeof done = [];
    for (const e of selected) {
      setSaving(e.key);
      try {
        const r = await saveKeepEntry(e, account, backtest);
        results.push({ title: e.parsed.title || formatDay(e.date), ...r });
      } catch (err) {
        setError(`${e.parsed.title || e.date}: ${(err as Error).message}`);
        break;
      }
    }
    setSaving(null);
    setDone((d) => [...d, ...results]);
    setEntries((list) =>
      list.filter((e) => !results.some((r) => r.title === (e.parsed.title || formatDay(e.date)))),
    );
    void qc.invalidateQueries();
  }

  return (
    <>
      <PageHeader
        title="Import Keep notes"
        actions={
          <Link to="/import" className="text-sm text-muted hover:text-text">
            ← FTMO CSV import
          </Link>
        }
      />
      <p className="mb-6 max-w-2xl text-muted">
        Paste a Keep journal note, or upload notes from Google Takeout (Keep → the .json files).
        Each note is read into a trading day and its trades for you to check before anything is
        saved. Anything the reader doesn't recognise lands in the trade's notes, so nothing is lost.
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-[22rem_1fr]">
        <Card className="flex flex-col gap-4">
          <Field label="Account">
            {(id) => (
              <Select id={id} value={account ?? ''} onChange={(e) => setAccountId(e.target.value)}>
                {active.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Checkbox label="These are backtest notes" checked={backtest} disabled readOnly />
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <Input
              placeholder="Note title, e.g. Nov 12"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-label="Note title"
            />
            <Textarea
              placeholder={'Trend bias:\nHTF(4h)-bias: Bearish\n…\nTrade:\n - O: Sell Limit\n…'}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="min-h-40 font-mono text-xs"
              aria-label="Note text"
            />
            <Button
              variant="secondary"
              disabled={!text.trim()}
              onClick={() => {
                add(parseKeepNote(title, text));
                setTitle('');
                setText('');
              }}
            >
              Read note
            </Button>
          </div>
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <Button variant="secondary" onClick={() => files.current?.click()}>
              Upload Takeout .json or .txt files
            </Button>
            <input
              ref={files}
              type="file"
              multiple
              accept=".json,.txt,application/json,text/plain"
              hidden
              onChange={(e) => {
                void readFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          {done.length > 0 && (
            <Card className="flex flex-col gap-1">
              <p className="font-semibold">Saved</p>
              {done.map((d) => (
                <Link
                  key={d.dayId + d.title}
                  to={`/days/${d.dayId}`}
                  className="text-sm text-accent hover:underline"
                >
                  {d.title} · {d.trades} trade{d.trades === 1 ? '' : 's'} →
                </Link>
              ))}
            </Card>
          )}
          {entries.length === 0 && done.length === 0 && (
            <Card>
              <p className="text-muted">Read a note to review it here.</p>
            </Card>
          )}
          {entries.map((e) => (
            <EntryCard
              key={e.key}
              entry={e}
              busy={saving === e.key}
              onChange={(p) => update(e.key, p)}
              onTrade={(i, p) => updateTrade(e.key, i, p)}
              onRemove={() => setEntries((l) => l.filter((x) => x.key !== e.key))}
            />
          ))}
          {entries.length > 0 && (
            <Card className="flex flex-col gap-2">
              {blocking.length > 0 && (
                <ul className="text-xs text-warn">
                  {blocking.map((b) => (
                    <li key={b}>⚠ {b}</li>
                  ))}
                </ul>
              )}
              {error && <p className="text-sm text-loss">{error}</p>}
              <Button
                disabled={
                  !account || blocking.length > 0 || selected.length === 0 || saving !== null
                }
                onClick={() => void saveAll()}
              >
                {saving
                  ? 'Saving…'
                  : `Save ${selected.length} note${selected.length === 1 ? '' : 's'}`}
              </Button>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function EntryCard({
  entry,
  busy,
  onChange,
  onTrade,
  onRemove,
}: {
  entry: ReviewEntry;
  busy: boolean;
  onChange: (p: Partial<ReviewEntry>) => void;
  onTrade: (i: number, p: Partial<TradeDraft> | { include: boolean }) => void;
  onRemove: () => void;
}) {
  const p = entry.parsed;
  return (
    <Card className={cn('flex flex-col gap-4', !entry.include && 'opacity-60')}>
      <div className="flex flex-wrap items-center gap-3">
        <Checkbox
          label={<span className="font-semibold">{p.title || 'Untitled note'}</span>}
          checked={entry.include}
          onChange={(e) => onChange({ include: e.target.checked })}
        />
        <Input
          type="date"
          aria-label="Day"
          className="h-8 w-auto"
          value={entry.date}
          onChange={(e) => onChange({ date: e.target.value })}
        />
        {busy && <span className="text-xs text-muted">Saving…</span>}
        <Button variant="ghost" size="sm" className="ml-auto" onClick={onRemove}>
          Remove
        </Button>
      </div>
      {p.warnings.length > 0 && (
        <ul className="text-xs text-warn">
          {p.warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {(['htf', 'mtf', 'ltf'] as const).map((k) => (
          <span key={k}>
            <span className="text-muted">
              {p[k]?.tf ?? { htf: '4h', mtf: '1h', ltf: '15m' }[k]}
            </span>{' '}
            {p[k]?.bias ? BIASES[p[k]!.bias!] : '-'}
          </span>
        ))}
        {p.dayNote && <span className="text-muted">Note: {p.dayNote}</span>}
      </div>
      {entry.trades.length === 0 ? (
        <p className="text-muted">No trades found in this note.</p>
      ) : (
        <div className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {entry.trades.map((t, i) => (
            <TradeReview key={i} index={i} trade={t} onChange={(patch) => onTrade(i, patch)} />
          ))}
        </div>
      )}
    </Card>
  );
}

function TradeReview({
  index,
  trade,
  onChange,
}: {
  index: number;
  trade: ReviewEntry['trades'][number];
  onChange: (p: Partial<TradeDraft> | { include: boolean }) => void;
}) {
  const d = trade.draft;
  const x = derive(d);
  return (
    <div className={cn('flex flex-col gap-2 p-3', !trade.include && 'opacity-60')}>
      <div className="flex flex-wrap items-center gap-2">
        <Checkbox
          label={`Trade ${index + 1}`}
          checked={trade.include}
          onChange={(e) => onChange({ include: e.target.checked })}
        />
        <Select
          aria-label="Order type"
          className="h-8 w-auto"
          value={d.orderType}
          onChange={(e) => onChange({ orderType: e.target.value as OrderType })}
        >
          {(Object.keys(ORDER_TYPES) as OrderType[]).map((o) => (
            <option key={o} value={o}>
              {ORDER_TYPES[o]}
            </option>
          ))}
        </Select>
        {d.orderType === 'market' && (
          <Select
            aria-label="Direction"
            className="h-8 w-auto"
            value={d.chosenDirection ?? ''}
            onChange={(e) =>
              onChange({
                chosenDirection: (e.target.value || null) as TradeDraft['chosenDirection'],
              })
            }
          >
            <option value="">Buy or sell?</option>
            <option value="buy">Buy</option>
            <option value="sell">Sell</option>
          </Select>
        )}
        <Input
          aria-label="Entry"
          className="h-8 w-24 num"
          placeholder="Entry"
          value={d.entry}
          onChange={(e) => onChange({ entry: e.target.value })}
        />
        <Select
          aria-label="Result"
          className="h-8 w-auto"
          value={d.result ?? ''}
          onChange={(e) => onChange({ result: (e.target.value || null) as Result | null })}
        >
          <option value="">Open</option>
          {(Object.keys(RESULTS) as Result[]).map((r) => (
            <option key={r} value={r}>
              {RESULTS[r]}
            </option>
          ))}
        </Select>
        <GradeBadge grade={x.rating} className="ml-auto" />
      </div>
      <p className="text-xs text-muted num">
        SL {x.sl ?? '-'} · TP {x.tp ?? '-'} · RR {x.rr ?? '-'}
        {d.killzone && ` · ${d.killzone}`}
        {d.poiType && ` · ${d.poiTf} ${d.poiType}`}
        {trade.checkins.length > 0 &&
          ` · ${trade.checkins.length} check-in${trade.checkins.length === 1 ? '' : 's'}`}
      </p>
      {d.notes && <p className="text-xs whitespace-pre-wrap text-muted">Notes: {d.notes}</p>}
    </div>
  );
}
