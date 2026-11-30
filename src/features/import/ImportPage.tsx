import { useMemo, useRef, useState, type DragEvent } from 'react';
import { Link } from 'react-router';
import { useAccounts } from '../../data/accounts';
import { useImportRuns, usePreviewImport, useRunImport } from '../../data/imports';
import type { ImportSummary } from '../../domain/import/apply';
import {
  FILE_TIME_ZONES,
  parseBrokerCsv,
  type FileTimeZone,
  type ParseResult,
} from '../../domain/import/csv';
import type { Deal, Plan } from '../../domain/import/match';
import { formatDateTimePH } from '../../domain/time';
import { formatMoney } from '../../lib/format';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { cn } from '../../ui/cn';
import { Field, Select } from '../../ui/fields';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../ui/states';

const PLAN_LABEL: Record<Plan['kind'], string> = {
  matched: 'Matches a journaled trade',
  linked: 'Already linked, update',
  create: 'New trade',
  skip: 'Skipped',
};

const PLAN_TONE: Record<Plan['kind'], string> = {
  matched: 'text-profit',
  linked: 'text-accent',
  create: 'text-warn',
  skip: 'text-muted',
};

export function ImportPage() {
  const accounts = useAccounts();
  const active = (accounts.data ?? []).filter((a) => !a.archived && a.type !== 'backtest');
  const [accountId, setAccountId] = useState<string | null>(null);
  const account = accountId ?? active[0]?.id ?? null;
  const [zone, setZone] = useState<FileTimeZone>('server');
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const run = useRunImport();

  const parsed: ParseResult | null = useMemo(
    () => (file ? parseBrokerCsv(file.text, zone) : null),
    [file, zone],
  );
  const deals = useMemo(
    () => (parsed?.rows ?? []).map((r) => r.deal).filter((d): d is Deal => d != null),
    [parsed],
  );
  const preview = usePreviewImport(account, deals.length ? deals : null);

  async function start() {
    if (!account || !file) return;
    setSummary(null);
    const result = await run.mutateAsync({
      accountId: account,
      deals,
      fileName: file.name,
      onProgress: (d, t) => setProgress([d, t]),
    });
    setProgress(null);
    setSummary(result);
    setFile(null);
  }

  return (
    <>
      <PageHeader
        title="Import"
        actions={
          <Link to="/import/keep" className="text-sm text-muted hover:text-text">
            Keep notes →
          </Link>
        }
      />
      <p className="mb-6 max-w-2xl text-muted">
        Upload your FTMO MetriX trading journal (MetriX → Trading Journal → Export → CSV). Each deal
        is matched to a journaled trade on the same account, symbol and direction opened within 5
        minutes. Anything unmatched becomes a new trade marked Imported. Importing the same file
        again never creates duplicates.
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-[22rem_1fr]">
        <Card className="flex flex-col gap-4">
          <Field label="Account">
            {(id) => (
              <Select id={id} value={account ?? ''} onChange={(e) => setAccountId(e.target.value)}>
                {active.length === 0 && <option value="">Add an account first</option>}
                {active.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field
            label="Times in the file are"
            hint="Check one trade against MT5 after importing; change this and re-import if times are off."
          >
            {(id) => (
              <Select
                id={id}
                value={zone}
                onChange={(e) => setZone(e.target.value as FileTimeZone)}
              >
                {(Object.keys(FILE_TIME_ZONES) as FileTimeZone[]).map((z) => (
                  <option key={z} value={z}>
                    {FILE_TIME_ZONES[z]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <FileDrop
            fileName={file?.name ?? null}
            onFile={(name, text) => {
              setSummary(null);
              setFile({ name, text });
            }}
          />
          {parsed?.error && <p className="text-sm text-loss">{parsed.error}</p>}
          {deals.length > 0 && preview.data && (
            <Button onClick={() => void start()} disabled={run.isPending || !account}>
              {run.isPending && progress
                ? `Importing ${progress[0]} / ${progress[1]}…`
                : `Import ${deals.length} deal${deals.length === 1 ? '' : 's'}`}
            </Button>
          )}
          {run.error && <p className="text-sm text-loss">{run.error.message}</p>}
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          {summary && <SummaryCard summary={summary} />}
          {parsed && !parsed.error && (
            <PreviewTable
              parsed={parsed}
              plans={preview.data?.plans}
              loading={preview.isPending && deals.length > 0}
              error={preview.error}
            />
          )}
          {!parsed && !summary && <History />}
        </div>
      </div>
    </>
  );
}

function FileDrop({
  fileName,
  onFile,
}: {
  fileName: string | null;
  onFile: (name: string, text: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  async function read(f: File | undefined) {
    if (f) onFile(f.name, await f.text());
  }

  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e: DragEvent) => {
          e.preventDefault();
          setOver(false);
          void read(e.dataTransfer.files[0]);
        }}
        className={cn(
          'flex min-h-28 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border px-4 text-center text-muted transition-colors hover:border-muted',
          over && 'border-accent text-accent',
        )}
      >
        <span className="text-sm text-text">{fileName ?? 'Drop the CSV here'}</span>
        <span className="text-xs">
          {fileName ? 'Click to choose another' : 'or click to choose a file'}
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept=".csv,text/csv,.txt"
        hidden
        onChange={(e) => {
          void read(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </>
  );
}

function PreviewTable({
  parsed,
  plans,
  loading,
  error,
}: {
  parsed: ParseResult;
  plans: Map<string, Plan> | undefined;
  loading: boolean;
  error: unknown;
}) {
  const counts = { matched: 0, linked: 0, create: 0, skip: 0, errors: 0 };
  for (const r of parsed.rows) {
    if (!r.deal) counts.errors++;
    else {
      const p = plans?.get(r.deal.positionId);
      if (p) counts[p.kind]++;
    }
  }

  return (
    <Card flush className="overflow-hidden">
      <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-border px-4 py-3 text-sm sm:px-6">
        <span>{parsed.rows.length} rows</span>
        <span className="text-profit">{counts.matched} matched</span>
        <span className="text-accent">{counts.linked} already linked</span>
        <span className="text-warn">{counts.create} new trades</span>
        {counts.errors + counts.skip > 0 && (
          <span className="text-loss">{counts.errors + counts.skip} unreadable</span>
        )}
      </div>
      {loading ? (
        <LoadingState />
      ) : error ? (
        <div className="p-4">
          <ErrorState error={error} />
        </div>
      ) : (
        <div className="max-h-[60svh] overflow-auto">
          <table className="w-full min-w-160 text-left text-sm">
            <thead className="sticky top-0 bg-surface text-xs text-muted">
              <tr>
                <th className="px-4 py-2 font-medium sm:px-6">Opened (PHT)</th>
                <th className="px-2 py-2 font-medium">Deal</th>
                <th className="px-2 py-2 text-right font-medium">Open → close</th>
                <th className="px-2 py-2 text-right font-medium">Profit</th>
                <th className="px-4 py-2 font-medium sm:px-6">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {parsed.rows.map((r) => {
                const d = r.deal;
                const plan = d ? plans?.get(d.positionId) : undefined;
                return (
                  <tr key={r.line}>
                    <td className="px-4 py-2 whitespace-nowrap num sm:px-6">
                      {d ? formatDateTimePH(d.openTime) : `Line ${r.line}`}
                    </td>
                    <td className="px-2 py-2 whitespace-nowrap">
                      {d ? (
                        <>
                          <span className={d.side === 'buy' ? 'text-profit' : 'text-loss'}>
                            {d.side.toUpperCase()}
                          </span>{' '}
                          {d.volume} {d.symbol}
                          <span className="ml-1 text-xs text-muted">#{d.positionId}</span>
                        </>
                      ) : (
                        <span className="text-loss">{r.error}</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right whitespace-nowrap num">
                      {d ? `${d.openPrice ?? '-'} → ${d.closePrice ?? '-'}` : ''}
                    </td>
                    <td
                      className={cn(
                        'px-2 py-2 text-right num',
                        (d?.profit ?? 0) > 0
                          ? 'text-profit'
                          : (d?.profit ?? 0) < 0
                            ? 'text-loss'
                            : '',
                      )}
                    >
                      {d?.profit != null ? formatMoney(d.profit) : ''}
                    </td>
                    <td
                      className={cn('px-4 py-2 text-xs sm:px-6', plan ? PLAN_TONE[plan.kind] : '')}
                    >
                      {plan ? (
                        plan.kind === 'matched' || plan.kind === 'linked' ? (
                          <Link to={`/trades/${plan.tradeId}`} className="hover:underline">
                            {PLAN_LABEL[plan.kind]}
                            {plan.kind === 'matched' && ` (${plan.minutesOff} min off)`}
                          </Link>
                        ) : (
                          PLAN_LABEL[plan.kind]
                        )
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function SummaryCard({ summary }: { summary: ImportSummary }) {
  return (
    <Card className="flex flex-col gap-2">
      <p className="font-semibold">Import finished</p>
      <p className="text-muted">
        {summary.rows} deals · {summary.matched} matched · {summary.updated} updated ·{' '}
        {summary.created} new trades · {summary.skipped} skipped
      </p>
      {summary.errors.length > 0 && (
        <ul className="text-xs text-loss">
          {summary.errors.slice(0, 10).map((e) => (
            <li key={e.positionId}>
              #{e.positionId}: {e.message}
            </li>
          ))}
        </ul>
      )}
      {summary.created > 0 && (
        <Link to="/trades?imported=1" className="text-sm text-accent hover:underline">
          See the imported trades →
        </Link>
      )}
    </Card>
  );
}

function History() {
  const runs = useImportRuns();
  if (runs.isPending) return <LoadingState />;
  if (runs.isError) return <ErrorState error={runs.error} onRetry={() => void runs.refetch()} />;
  if (runs.data.length === 0)
    return (
      <EmptyState title="No imports yet" body="Past imports and their results show up here." />
    );
  return (
    <Card flush className="divide-y divide-border">
      <p className="px-4 py-3 text-xs font-medium tracking-wide text-muted uppercase sm:px-6">
        Recent imports
      </p>
      {runs.data.map((r) => (
        <div
          key={r.id}
          className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-4 py-3 text-sm sm:px-6"
        >
          <span className="whitespace-nowrap num">{formatDateTimePH(r.started_at)}</span>
          <span className="text-muted">{r.account?.name}</span>
          <span className="text-xs text-muted">
            {r.source === 'csv' ? (r.file_name ?? 'CSV') : 'MT5 sync'}
          </span>
          <span className="ml-auto text-xs text-muted">
            {r.rows} deals · {r.matched} matched · {r.created} new
            {r.skipped > 0 && <span className="text-loss"> · {r.skipped} skipped</span>}
          </span>
        </div>
      ))}
    </Card>
  );
}
