import { useState } from 'react';
import { useScopedAccounts } from '../../data/accounts';
import { useScope } from '../../lib/scope';
import {
  prepareReview,
  useAiReviews,
  useSaveReview,
  type PreparedReview,
} from '../../data/aiReviews';
import type { AiReview } from '../../data/types';
import { formatDateTimePH, todayPH } from '../../domain/time';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { cn } from '../../ui/cn';
import { Field, Input, Select, Textarea } from '../../ui/fields';
import { Segmented } from '../../ui/Segmented';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../ui/states';

function daysAgo(today: string, n: number) {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

export function ReviewPage() {
  const today = todayPH();
  const reviews = useAiReviews();
  const save = useSaveReview();
  const [{ mode }, setScope] = useScope();
  const { options: accountOptions, account } = useScopedAccounts();
  const [from, setFrom] = useState(daysAgo(today, 6));
  const [to, setTo] = useState(today);
  const [selected, setSelected] = useState<string | null>(null);
  const [prepared, setPrepared] = useState<PreparedReview | null>(null);
  const [copied, setCopied] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [prepError, setPrepError] = useState<string | null>(null);
  const [reply, setReply] = useState('');

  const list = reviews.data ?? [];
  const current = list.find((r) => r.id === selected) ?? list[0] ?? null;

  async function copyForClaude() {
    setPreparing(true);
    setPrepError(null);
    try {
      const next = await prepareReview({ from, to, mode, account });
      setPrepared(next);
      setReply('');
      save.reset();
      try {
        await navigator.clipboard.writeText(next.prompt);
        setCopied(true);
      } catch {
        setCopied(false);
      }
    } catch (e) {
      setPrepared(null);
      setPrepError(e instanceof Error ? e.message : String(e));
    } finally {
      setPreparing(false);
    }
  }

  async function saveReply() {
    if (!prepared) return;
    const id = await save.mutateAsync({ prepared, reply });
    setSelected(id);
    setPrepared(null);
    setReply('');
  }

  return (
    <>
      <PageHeader title="AI review" />
      <p className="mb-6 max-w-2xl text-muted">
        Copy a period's trades (checklist misses, tags, emotions, journals and check-ins) for
        Claude, paste them into a Claude chat, then paste its reply back here. Claude points out
        what keeps repeating, what you may not be seeing, and one thing to focus on next. It runs on
        your Claude plan, with no API key.
      </p>

      <div className="grid items-start gap-4 lg:grid-cols-[20rem_1fr]">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <Segmented
              label="Live or backtest"
              value={mode}
              onChange={(v) => setScope({ mode: v })}
              className="self-start"
              options={[
                { value: 'live', label: 'Live' },
                { value: 'backtest', label: 'Backtest' },
              ]}
            />
            <Field label="Account">
              {(id) => (
                <Select
                  id={id}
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
              )}
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="From">
                {(id) => (
                  <Input
                    id={id}
                    type="date"
                    className="min-w-0"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                  />
                )}
              </Field>
              <Field label="To">
                {(id) => (
                  <Input
                    id={id}
                    type="date"
                    className="min-w-0"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                  />
                )}
              </Field>
            </div>
            <div className="flex flex-wrap gap-1">
              {[
                ['Last 7 days', 6],
                ['Last 30 days', 29],
                ['Last 90 days', 89],
              ].map(([label, n]) => (
                <Button
                  key={label}
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFrom(daysAgo(today, n as number));
                    setTo(today);
                  }}
                >
                  {label}
                </Button>
              ))}
            </div>
            <Button onClick={() => void copyForClaude()} disabled={preparing || !from || !to}>
              {preparing ? 'Preparing…' : 'Copy for Claude'}
            </Button>
            {prepError && <p className="text-sm text-loss">{prepError}</p>}
          </Card>

          {prepared && (
            <Card className="flex flex-col gap-3">
              {copied ? (
                <p className="text-sm">
                  Copied {prepared.tradeCount} trades. Paste them into a new Claude chat, then paste
                  Claude's reply below.
                </p>
              ) : (
                <Field label="Copy this into a new Claude chat">
                  {(id) => (
                    <Textarea
                      id={id}
                      readOnly
                      rows={4}
                      value={prepared.prompt}
                      onFocus={(e) => e.currentTarget.select()}
                    />
                  )}
                </Field>
              )}
              <Field label="Claude's reply">
                {(id) => (
                  <Textarea
                    id={id}
                    rows={6}
                    value={reply}
                    placeholder="Paste the json code block here"
                    onChange={(e) => setReply(e.target.value)}
                  />
                )}
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void saveReply()} disabled={save.isPending || !reply.trim()}>
                  {save.isPending ? 'Saving…' : 'Save review'}
                </Button>
                {copied && (
                  <Button
                    variant="ghost"
                    onClick={() => void navigator.clipboard.writeText(prepared.prompt)}
                  >
                    Copy again
                  </Button>
                )}
                <Button variant="ghost" onClick={() => setPrepared(null)}>
                  Cancel
                </Button>
              </div>
              {save.error && <p className="text-sm text-loss">{save.error.message}</p>}
            </Card>
          )}

          {list.length > 0 && (
            <Card flush className="divide-y divide-border">
              <p className="px-4 py-3 text-xs font-medium tracking-wide text-muted uppercase">
                Past reviews
              </p>
              {list.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelected(r.id)}
                  className={cn(
                    'flex w-full flex-col items-start px-4 py-2.5 text-left transition-colors hover:bg-surface-raised',
                    current?.id === r.id && 'bg-surface-raised',
                  )}
                >
                  <span className="text-sm">
                    {r.period_from ?? 'start'} → {r.period_to ?? 'today'}
                  </span>
                  <span className="text-xs text-muted">
                    {r.trade_count} trades · {r.is_backtest ? 'backtest' : 'live'} ·{' '}
                    {formatDateTimePH(r.created_at)}
                  </span>
                </button>
              ))}
            </Card>
          )}
        </div>

        <div className="min-w-0">
          {reviews.isPending ? (
            <LoadingState />
          ) : reviews.isError ? (
            <ErrorState error={reviews.error} onRetry={() => void reviews.refetch()} />
          ) : !current ? (
            <EmptyState
              title="No reviews yet"
              body="Pick a period with at least 3 trades and copy it for Claude."
            />
          ) : (
            <ReviewView review={current} />
          )}
        </div>
      </div>
    </>
  );
}

function ReviewView({ review }: { review: AiReview }) {
  const c = review.content;
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-2">
        <p className="text-xs text-muted">
          {review.period_from ?? 'start'} → {review.period_to ?? 'today'} · {review.trade_count}{' '}
          trades · {review.model}
        </p>
        <p className="leading-relaxed">{c.summary}</p>
      </Card>
      <Card className="flex flex-col gap-1 border-accent/40">
        <p className="text-xs font-medium tracking-wide text-accent uppercase">Focus next</p>
        <p className="leading-relaxed">{c.focus_next}</p>
      </Card>
      <PointList
        title="Repeated mistakes"
        points={c.repeated_mistakes}
        empty="Nothing repeated in this period."
      />
      <PointList title="Blind spots" points={c.blind_spots} empty="No blind spots stood out." />
      {c.strengths.length > 0 && (
        <Card className="flex flex-col gap-2">
          <h2 className="font-semibold">Keep doing</h2>
          <ul className="flex list-disc flex-col gap-1 pl-5 marker:text-profit">
            {c.strengths.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function PointList({
  title,
  points,
  empty,
}: {
  title: string;
  points: AiReview['content']['repeated_mistakes'];
  empty: string;
}) {
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-semibold">{title}</h2>
      {points.length === 0 ? (
        <p className="text-muted">{empty}</p>
      ) : (
        points.map((p) => (
          <div key={p.title} className="flex flex-col gap-1 border-l-2 border-border pl-4">
            <p className="font-medium">{p.title}</p>
            <p className="text-muted">{p.evidence}</p>
            <p>
              <span className="text-accent">Try: </span>
              {p.suggestion}
            </p>
          </div>
        ))
      )}
    </Card>
  );
}
