import type { ReportTrade } from '../domain/reports.js';
import { CHECKS, type CheckKey } from '../domain/trade.js';

export const REVIEW_MODEL = 'claude-opus-5-5';
export const MAX_REVIEW_TRADES = 150;

export interface ReviewPoint {
  title: string;
  evidence: string;
  suggestion: string;
}

export interface Review {
  summary: string;
  repeated_mistakes: ReviewPoint[];
  blind_spots: ReviewPoint[];
  strengths: string[];
  focus_next: string;
}

const point = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    evidence: { type: 'string' },
    suggestion: { type: 'string' },
  },
  required: ['title', 'evidence', 'suggestion'],
  additionalProperties: false,
} as const;

export const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    repeated_mistakes: { type: 'array', items: point },
    blind_spots: { type: 'array', items: point },
    strengths: { type: 'array', items: { type: 'string' } },
    focus_next: { type: 'string' },
  },
  required: ['summary', 'repeated_mistakes', 'blind_spots', 'strengths', 'focus_next'],
  additionalProperties: false,
} as const;

export const REVIEW_SYSTEM = `You review a single XAUUSD day-trader's journal. They trade the NY session on an FTMO prop account, mostly limit entries off 15m POIs with a liquidity sweep plus market shift entry model, set-and-forget with scheduled check-ins. Each trade carries a setup checklist (bias alignment, POI, entry model, inside a killzone, RR >= 2) that grades it A+ to F, plus entry model, confluence, mistake, trade management and emotion tags and free-text journals.

Find what repeats. A point belongs in the review only if the trades show it at least twice; cite the trades by their dates (and times when two share a day) in the evidence. Prefer process over outcome: a losing A+ trade that followed the plan is fine, a winning trade that broke it is a warning. Look for links the trader may not see, such as an emotion that precedes a mistake, a killzone or POI type that underperforms, check-ins that lead to moved stops, or ratings that don't predict results.

Write in plain, direct second person ("you"). Keep each point to two or three sentences. Suggestions must be concrete rules the trader could follow tomorrow. If there are too few trades to say something with confidence, say so in the summary and keep the lists short. Never give financial advice about what to buy or sell.`;

const clip = (s: string | null | undefined, n: number) =>
  !s ? '' : s.length > n ? `${s.slice(0, n).trimEnd()}…` : s;

const nyTime = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'America/New_York',
      }).format(new Date(iso))
    : '?';

/** A tag as the prompt shows it; `kind` groups it (entry model, mistakes, management…). */
export interface ReviewTag {
  kind: string;
  label: string;
}

const KIND_NAMES: Record<string, string> = {
  confluence: 'entry model',
  secondary_poi: 'confluences',
  mistake: 'mistakes',
  management: 'management',
};

export interface ReviewTrade extends ReportTrade {
  direction: string;
  order_type: string;
  pre_journal: string | null;
  post_journal: string | null;
  notes: string | null;
  checkins: string[];
}

/** One compact line-block per trade, oldest first, so the model reads the period in order. */
export function buildReviewInput(
  trades: ReviewTrade[],
  tag: (tagId: string) => ReviewTag | undefined,
  context: { from: string | null; to: string | null; mode: 'live' | 'backtest' },
): string {
  const rows = [...trades]
    .sort((a, b) => `${a.date}${a.opened_at ?? ''}`.localeCompare(`${b.date}${b.opened_at ?? ''}`))
    .slice(-MAX_REVIEW_TRADES);
  const head = `Period: ${context.from ?? 'start'} to ${context.to ?? 'today'} · ${context.mode} trades · ${rows.length} trades${
    trades.length > rows.length ? ` (latest ${rows.length} of ${trades.length})` : ''
  }`;
  const body = rows.map((t, i) => {
    const missed = (Object.keys(CHECKS) as CheckKey[])
      .filter((k) => !t.checks[k])
      .map((k) => CHECKS[k]);
    const label = (id: string) => tag(id)?.label ?? 'unknown tag';
    const groups = new Map<string, string[]>();
    for (const id of t.tagIds) {
      const tg = tag(id);
      if (!tg || tg.kind === 'emotion') continue;
      const name = KIND_NAMES[tg.kind] ?? 'tags';
      groups.set(name, [...(groups.get(name) ?? []), tg.label]);
    }
    const lines = [
      `#${i + 1} ${t.date} ${nyTime(t.opened_at)} NY · ${t.direction} ${t.order_type} · result ${t.result ?? 'open'}${
        t.r_multiple != null ? ` (${t.r_multiple}R)` : ''
      } · rating ${t.rating ?? '?'} · killzone ${t.killzone ?? 'none'} · POI ${t.poi_type ?? '?'}`,
      missed.length ? `missed checks: ${missed.join(', ')}` : 'all checks ticked',
      ...[...groups].map(([name, labels]) => `${name}: ${labels.join(', ')}`),
      t.preEmotionIds.length ? `pre emotions: ${t.preEmotionIds.map(label).join(', ')}` : '',
      t.postEmotionIds.length ? `post emotions: ${t.postEmotionIds.map(label).join(', ')}` : '',
      t.followed_plan != null ? `followed plan: ${t.followed_plan ? 'yes' : 'no'}` : '',
      t.pre_journal ? `pre: ${clip(t.pre_journal, 400)}` : '',
      ...t.checkins.map((c, j) => `check-in ${j + 1}: ${clip(c, 250)}`),
      t.post_journal ? `post: ${clip(t.post_journal, 400)}` : '',
      t.notes ? `notes: ${clip(t.notes, 200)}` : '',
    ];
    return lines.filter(Boolean).join('\n');
  });
  return `${head}\n\n${body.join('\n\n')}`;
}

function isPoint(v: unknown): v is ReviewPoint {
  const p = v as ReviewPoint;
  return (
    !!p &&
    typeof p.title === 'string' &&
    typeof p.evidence === 'string' &&
    typeof p.suggestion === 'string'
  );
}

export function parseReview(text: string): Review {
  const v = JSON.parse(text) as Review;
  if (
    typeof v.summary !== 'string' ||
    typeof v.focus_next !== 'string' ||
    !Array.isArray(v.repeated_mistakes) ||
    !v.repeated_mistakes.every(isPoint) ||
    !Array.isArray(v.blind_spots) ||
    !v.blind_spots.every(isPoint) ||
    !Array.isArray(v.strengths) ||
    !v.strengths.every((s) => typeof s === 'string')
  ) {
    throw new Error('Review did not match the expected shape.');
  }
  return v;
}
