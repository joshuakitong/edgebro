import type { ReportTrade } from './reports.js';
import { CHECKS, type CheckKey, type Result } from './trade.js';

/**
 * The AI review runs in the user's own Claude chat (their plan, no API key): EdgeBro builds the
 * prompt, the user pastes it into Claude, then pastes the JSON reply back to save it.
 */
export const MAX_REVIEW_TRADES = 150;
export const MIN_REVIEW_TRADES = 3;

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

const FENCE = '```';

export const REVIEW_INSTRUCTIONS = `Review my XAUUSD trading journal for the period below. I day-trade the NY session on an FTMO prop account, mostly limit entries off 15m POIs with a liquidity sweep plus market shift entry model, set-and-forget with scheduled check-ins. Each trade carries a setup checklist (bias alignment, POI, entry model, inside a killzone, RR >= 2) that grades it A+ to F, plus entry model, confluence, mistake, trade management and emotion tags and free-text journals. On live days I also write an end-of-day review (discipline, psychology and technical scores out of 10, lessons and a journal); it follows that day's last trade. "Missed" trades are setups I saw but didn't take; "cancelled" ones were placed but never filled.

Find what repeats. A point belongs in the review only if the trades show it at least twice; cite the trades by their dates (and times when two share a day) in the evidence. Prefer process over outcome: a losing A+ trade that followed the plan is fine, a winning trade that broke it is a warning. Look for links I may not see, such as an emotion that precedes a mistake, a killzone or POI type that underperforms, check-ins that lead to moved stops, missed setups that would have worked, or ratings that don't predict results.

Write in plain, direct second person ("you"). Keep each point to two or three sentences. Suggestions must be concrete rules I could follow tomorrow. If there are too few trades to say something with confidence, say so in the summary and keep the lists short. Never give financial advice about what to buy or sell.

Reply with one ${FENCE}json code block and nothing else. It must be a JSON object of exactly this shape, because I paste it back into my journal app, which shows it as the review:

{
  "summary": "string",
  "repeated_mistakes": [{ "title": "string", "evidence": "string", "suggestion": "string" }],
  "blind_spots": [{ "title": "string", "evidence": "string", "suggestion": "string" }],
  "strengths": ["string"],
  "focus_next": "string"
}`;

/** A trade row as the review query returns it: the trade with its links and its day. */
export interface ReviewRow {
  id: string;
  direction: string;
  order_type: string;
  opened_at: string | null;
  closed_at: string | null;
  entry: number | null;
  sl: number | null;
  tp: number | null;
  lot_size: number | null;
  rating: ReportTrade['rating'];
  killzone: string | null;
  poi_type: string | null;
  followed_plan: boolean | null;
  result: Result | null;
  r_multiple: number | null;
  pnl: number | null;
  fees: number | null;
  swap: number | null;
  check_bias: boolean;
  check_poi: boolean;
  check_entry_model: boolean;
  check_killzone: boolean;
  check_rr: boolean;
  pre_journal: string | null;
  post_journal: string | null;
  notes: string | null;
  trade_tags: { tag_id: string }[];
  journal_emotions: { tag_id: string; phase: string }[];
  trade_checkins: { body: string | null; at: string }[];
  trading_day: {
    id: string;
    date: string;
    eod_discipline: number | null;
    eod_psychology: number | null;
    eod_technical: number | null;
    eod_lessons: string | null;
    eod_journal: string | null;
  };
}

export const REVIEW_SELECT =
  '*, trade_tags(tag_id), journal_emotions(tag_id, phase), trade_checkins(body, at), trading_day:trading_days!inner(id, date, is_backtest, account_id, eod_discipline, eod_psychology, eod_technical, eod_lessons, eod_journal)';

export function toReviewTrade(r: ReviewRow): ReviewTrade {
  const d = r.trading_day;
  return {
    id: r.id,
    date: d.date,
    dayId: d.id,
    endOfDay: {
      discipline: d.eod_discipline,
      psychology: d.eod_psychology,
      technical: d.eod_technical,
      lessons: d.eod_lessons,
      journal: d.eod_journal,
    },
    opened_at: r.opened_at,
    closed_at: r.closed_at,
    entry: r.entry,
    sl: r.sl,
    tp: r.tp,
    lot_size: r.lot_size,
    rating: r.rating,
    killzone: r.killzone,
    poi_type: r.poi_type,
    followed_plan: r.followed_plan,
    checks: {
      check_bias: r.check_bias,
      check_poi: r.check_poi,
      check_entry_model: r.check_entry_model,
      check_killzone: r.check_killzone,
      check_rr: r.check_rr,
    },
    tagIds: r.trade_tags.map((t) => t.tag_id),
    preEmotionIds: r.journal_emotions.filter((e) => e.phase === 'pre').map((e) => e.tag_id),
    postEmotionIds: r.journal_emotions.filter((e) => e.phase === 'post').map((e) => e.tag_id),
    result: r.result,
    r_multiple: r.r_multiple,
    pnl: r.pnl,
    fees: r.fees,
    swap: r.swap,
    direction: r.direction,
    order_type: r.order_type,
    pre_journal: r.pre_journal,
    post_journal: r.post_journal,
    notes: r.notes,
    checkins: [...r.trade_checkins]
      .sort((a, b) => a.at.localeCompare(b.at))
      .map((c) => c.body ?? ''),
  };
}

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
  secondary_poi: 'extra confluence',
  mistake: 'mistakes',
  management: 'management',
};

/** The day's own end-of-day review (live days only); every trade of the day carries it. */
export interface EndOfDay {
  discipline: number | null;
  psychology: number | null;
  technical: number | null;
  lessons: string | null;
  journal: string | null;
}

export interface ReviewTrade extends ReportTrade {
  dayId?: string;
  endOfDay?: EndOfDay;
  direction: string;
  order_type: string;
  pre_journal: string | null;
  post_journal: string | null;
  notes: string | null;
  checkins: string[];
}

export interface ReviewContext {
  from: string | null;
  to: string | null;
  mode: 'live' | 'backtest';
}

/** One compact line-block per trade, oldest first, so the model reads the period in order. */
export function buildReviewInput(
  trades: ReviewTrade[],
  tag: (tagId: string) => ReviewTag | undefined,
  context: ReviewContext,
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
    const block = lines.filter(Boolean).join('\n');
    const next = rows[i + 1];
    const lastOfDay = !next || (next.dayId ?? next.date) !== (t.dayId ?? t.date);
    const eod = lastOfDay ? endOfDayText(t.date, t.endOfDay) : '';
    return eod ? `${block}\n\n${eod}` : block;
  });
  return `${head}\n\n${body.join('\n\n')}`;
}

/** The day's end-of-day block, or '' when nothing was filled in. */
export function endOfDayText(date: string, e: EndOfDay | undefined): string {
  if (!e) return '';
  const scores = (
    [
      ['discipline', e.discipline],
      ['psychology', e.psychology],
      ['technical', e.technical],
    ] as const
  )
    .filter(([, v]) => v != null)
    .map(([k, v]) => `${k} ${v}/10`);
  const lines = [
    scores.length ? `scores: ${scores.join(', ')}` : '',
    e.lessons ? `lessons: ${clip(e.lessons, 400)}` : '',
    e.journal ? `journal: ${clip(e.journal, 600)}` : '',
  ].filter(Boolean);
  return lines.length ? [`End of day ${date}`, ...lines].join('\n') : '';
}

/** The whole message to paste into Claude: instructions, then the trades. */
export function reviewPrompt(
  trades: ReviewTrade[],
  tag: (tagId: string) => ReviewTag | undefined,
  context: ReviewContext,
): string {
  return `${REVIEW_INSTRUCTIONS}\n\n---\n\n${buildReviewInput(trades, tag, context)}\n`;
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

/** Reads Claude's reply: the JSON object, with or without a code fence or text around it. */
export function parseReview(text: string): Review {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) {
    throw new Error("Paste Claude's reply: it should contain a JSON object.");
  }
  let v: Review;
  try {
    v = JSON.parse(text.slice(start, end + 1)) as Review;
  } catch {
    throw new Error("That reply isn't valid JSON. Copy the whole code block from Claude.");
  }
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
    throw new Error("The reply doesn't have the review's shape (summary, mistakes, blind spots…).");
  }
  return v;
}
