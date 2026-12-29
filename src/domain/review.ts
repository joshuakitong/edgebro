import type { ReportTrade } from './reports.js';
import { CHECKS, OPEN_MOMENTUM_CHECK, checkLabel, type CheckKey, type Result } from './trade.js';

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

/** How the setup checklist and the grade work now; both modes share it. */
const CHECKLIST = `Each trade has a setup checklist that the app works out from the trade itself, so it can't be ticked by hand: bias alignment (the trade's trend bias matches at least one of the day's HTF/MTF/LTF trend biases; when the trend flipped mid-session, shown as "→ from <killzone>: …", trades in that killzone or later are checked against the flipped biases), a POI type picked, an entry model picked, a killzone picked, and an RR of 2 or more. It grades the trade A+ to F. The app only lets me add a trade when every check is met, so recent trades rate A+ and a lower grade means an older trade or a later edit: judge recent trades on their result, tags and journals rather than the grade.`;

const SAT_OUT = `Days I deliberately sat out ("no trade days") are listed at the end with the reason. A day can carry a day note (news, a holiday, anything about the day); it shows on that day's first trade.`;

/** Only NY open and NY noon are in the plan; NY lunch trades were discretionary. */
const KILLZONES = `I don't trade NY lunch: any older trades in the NY lunch killzone were discretionary, not part of my mechanical plan, so treat them as off-plan.`;

const LIVE_INTRO = `Review my XAUUSD trading journal for the period below. I day-trade only two NY killzones, NY open and NY noon, on an FTMO prop account, using limit and market entries off POIs across timeframes with a liquidity sweep plus market shift entry model, set-and-forget with mid-trade check-ins. ${KILLZONES} ${CHECKLIST} Trades also carry entry model, extra confluence, mistake, trade management and emotion tags and free-text notes and journals, before and after the trade. On live days I also write an end-of-day review (discipline, psychology and technical scores out of 10, lessons and a journal); it follows that day's last trade. ${SAT_OUT} "Missed" trades are setups I saw but didn't take; "cancelled" ones were placed but never filled.

Find what repeats. A point belongs in the review only if the trades show it at least twice; cite the trades by their dates (and times when two share a day) in the evidence. Prefer process over outcome: a losing A+ trade that followed the plan is fine, a winning trade that broke it is a warning. Look for links I may not see, such as an emotion that precedes a mistake, a killzone, POI type or POI timeframe that underperforms, trades against one of the day's trend biases, check-ins that lead to moved stops, missed setups that would have worked, low end-of-day scores on the days that went wrong, or the reasons I sit days out.`;

/** Backtests are replayed on past charts: no emotion tags, no end-of-day review, no money at risk. */
const BACKTEST_INTRO = `Review my XAUUSD backtesting journal for the period below. These are backtest trades I took replaying the NY open and NY noon killzones on past charts, not live trades. I use limit and market entries off POIs across timeframes with a liquidity sweep plus market shift entry model, set-and-forget with check-ins. ${KILLZONES} ${CHECKLIST} Trades also carry entry model, extra confluence, mistake and trade management tags and free-text notes and journals, before and after the trade. ${SAT_OUT} "Missed" trades are setups I saw but didn't take; "cancelled" ones were placed but never filled.

Find what repeats. A point belongs in the review only if the trades show it at least twice; cite the trades by their dates (and times when two share a day) in the evidence. Prefer process over outcome: a losing A+ trade that followed the plan is fine, a winning trade that broke it is a warning. Look for links I may not see, such as a killzone, POI type or POI timeframe that underperforms, trades against one of the day's trend biases, check-ins that lead to moved stops, or missed setups that would have worked. Judge the setups and execution only: a backtest records no emotions, so don't comment on psychology.`;

const REVIEW_RULES = `Write in plain, direct second person ("you"). Keep each point to two or three sentences. Suggestions must be concrete rules I could follow tomorrow. If there are too few trades to say something with confidence, say so in the summary and keep the lists short. Never give financial advice about what to buy or sell.

Reply with one ${FENCE}json code block and nothing else. It must be a JSON object of exactly this shape, because I paste it back into my journal app, which shows it as the review:

{
  "summary": "string",
  "repeated_mistakes": [{ "title": "string", "evidence": "string", "suggestion": "string" }],
  "blind_spots": [{ "title": "string", "evidence": "string", "suggestion": "string" }],
  "strengths": ["string"],
  "focus_next": "string"
}`;

/** What Claude is asked to do; the backtest version leaves out emotions and the end of day. */
export function reviewInstructions(mode: 'live' | 'backtest'): string {
  return `${mode === 'live' ? LIVE_INTRO : BACKTEST_INTRO}\n\n${REVIEW_RULES}`;
}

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
  poi_tf: string | null;
  poi_flip_zone?: boolean;
  open_momentum?: boolean;
  extra_pois?: { tf: string | null; type: string | null; flip_zone?: boolean }[];
  trade_bias: string | null;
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
  post_notes?: string | null;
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
    day_note?: string | null;
    htf_bias: string | null;
    mtf_bias: string | null;
    ltf_bias: string | null;
    htf_tf: string;
    mtf_tf: string;
    ltf_tf: string;
    trend_flipped?: boolean;
    flip_killzone?: string | null;
    flip_htf_bias?: string | null;
    flip_mtf_bias?: string | null;
    flip_ltf_bias?: string | null;
    flip_htf_tf?: string | null;
    flip_mtf_tf?: string | null;
    flip_ltf_tf?: string | null;
  };
}

export const REVIEW_SELECT =
  '*, trade_tags(tag_id), journal_emotions(tag_id, phase), trade_checkins(body, at), trading_day:trading_days!inner(id, date, is_backtest, account_id, eod_discipline, eod_psychology, eod_technical, eod_lessons, eod_journal, day_note, htf_bias, mtf_bias, ltf_bias, htf_tf, mtf_tf, ltf_tf, trend_flipped, flip_killzone, flip_htf_bias, flip_mtf_bias, flip_ltf_bias, flip_htf_tf, flip_mtf_tf, flip_ltf_tf)';

/**
 * The day's flip, e.g. "from NY noon: LTF 15m bearish": the flipped biases (with their own
 * timeframes) that differ from the morning's (all of them when none differ), or '' when the day
 * didn't flip.
 */
export function dayFlipText(d: ReviewRow['trading_day']): string {
  if (!d.trend_flipped || !d.flip_killzone) return '';
  const sets = [
    ['HTF', d.htf_tf, d.htf_bias, d.flip_htf_tf || d.htf_tf, d.flip_htf_bias],
    ['MTF', d.mtf_tf, d.mtf_bias, d.flip_mtf_tf || d.mtf_tf, d.flip_mtf_bias],
    ['LTF', d.ltf_tf, d.ltf_bias, d.flip_ltf_tf || d.ltf_tf, d.flip_ltf_bias],
  ] as const;
  const set = sets.filter(([, , , , flip]) => flip);
  const changed = set.filter(([, tf, bias, flipTf, flip]) => flip !== bias || flipTf !== tf);
  const shown = (changed.length ? changed : set).map(
    ([name, , , flipTf, flip]) => `${name} ${flipTf} ${flip}`,
  );
  return shown.length ? `from ${d.flip_killzone}: ${shown.join(', ')}` : '';
}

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
    poiTf: r.poi_tf,
    poiFlipZone: r.poi_flip_zone ?? false,
    openMomentum: r.open_momentum ?? false,
    extraPois: (r.extra_pois ?? [])
      .filter((p) => p.type || p.tf)
      .map(
        (p) =>
          [p.type ?? '?', p.tf].filter(Boolean).join(' ') + (p.flip_zone ? ' (flip zone)' : ''),
      ),
    tradeBias: r.trade_bias,
    dayBiases: (
      [
        ['HTF', d.htf_tf, d.htf_bias],
        ['MTF', d.mtf_tf, d.mtf_bias],
        ['LTF', d.ltf_tf, d.ltf_bias],
      ] as const
    )
      .filter(([, , bias]) => bias)
      .map(([name, tf, bias]) => `${name} ${tf} ${bias}`),
    dayFlip: dayFlipText(d),
    dayNote: d.day_note ?? null,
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
    postNotes: r.post_notes ?? null,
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
  /** Post-trade notes; `notes` are the pre-trade ones. */
  postNotes?: string | null;
  notes: string | null;
  checkins: string[];
  /** The trade's own trend bias and POI timeframe. */
  tradeBias?: string | null;
  poiTf?: string | null;
  /** The POI is a flip zone. */
  poiFlipZone?: boolean;
  /** No POI: the trade rode the momentum off the session open. */
  openMomentum?: boolean;
  /** POIs after the first, e.g. "OB 5m" or "OB 5m (flip zone)". */
  extraPois?: string[];
  /** The day's trend biases the bias check compares against, e.g. "HTF 4h bullish". */
  dayBiases?: string[];
  /** The day's mid-session flip, e.g. "from NY noon: LTF 15m bearish". */
  dayFlip?: string;
  /** The day's own note, e.g. "FOMC at 2pm NY". */
  dayNote?: string | null;
}

/** A day the user sat out on purpose, with why. */
export interface NoTradeDay {
  date: string;
  reason: string | null;
  note: string | null;
  dayNote?: string | null;
}

export interface ReviewContext {
  from: string | null;
  to: string | null;
  mode: 'live' | 'backtest';
  noTradeDays?: NoTradeDay[];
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
  const live = context.mode === 'live';
  const body = rows.map((t, i) => {
    const missed = (Object.keys(CHECKS) as CheckKey[])
      .filter((k) => !t.checks[k])
      .map((k) => checkLabel(k, t.openMomentum));
    const label = (id: string) => tag(id)?.label ?? 'unknown tag';
    const groups = new Map<string, string[]>();
    for (const id of t.tagIds) {
      const tg = tag(id);
      if (!tg || tg.kind === 'emotion') continue;
      const name = KIND_NAMES[tg.kind] ?? 'tags';
      groups.set(name, [...(groups.get(name) ?? []), tg.label]);
    }
    const prev = rows[i - 1];
    const firstOfDay = !prev || (prev.dayId ?? prev.date) !== (t.dayId ?? t.date);
    const lines = [
      `#${i + 1} ${t.date} ${nyTime(t.opened_at)} NY · ${t.direction} ${t.order_type} · result ${t.result ?? 'open'}${
        t.r_multiple != null ? ` (${t.r_multiple}R)` : ''
      } · rating ${t.rating ?? '?'} · killzone ${t.killzone ?? 'none'} · POI ${t.openMomentum ? `none (${OPEN_MOMENTUM_CHECK.toLowerCase()})` : [`${t.poi_type ?? '?'}${t.poiTf ? ` ${t.poiTf}` : ''}${t.poiFlipZone ? ' (flip zone)' : ''}`, ...(t.extraPois ?? [])].join(' + ')}`,
      t.tradeBias || t.dayBiases?.length || t.dayFlip
        ? `trend bias ${t.tradeBias ?? 'none'}${dayBiasText(t)}`
        : '',
      firstOfDay && t.dayNote ? `day note: ${clip(t.dayNote, 300)}` : '',
      missed.length ? `missed checks: ${missed.join(', ')}` : 'all checks ticked',
      ...[...groups].map(([name, labels]) => `${name}: ${labels.join(', ')}`),
      live && t.preEmotionIds.length
        ? `pre emotions: ${t.preEmotionIds.map(label).join(', ')}`
        : '',
      live && t.postEmotionIds.length
        ? `post emotions: ${t.postEmotionIds.map(label).join(', ')}`
        : '',
      t.followed_plan != null ? `followed plan: ${t.followed_plan ? 'yes' : 'no'}` : '',
      t.notes ? `pre notes: ${clip(t.notes, 200)}` : '',
      t.pre_journal ? `pre: ${clip(t.pre_journal, 400)}` : '',
      ...t.checkins.map((c, j) => `check-in ${j + 1}: ${clip(c, 250)}`),
      t.postNotes ? `post notes: ${clip(t.postNotes, 200)}` : '',
      t.post_journal ? `post: ${clip(t.post_journal, 400)}` : '',
    ];
    const block = lines.filter(Boolean).join('\n');
    const next = rows[i + 1];
    const lastOfDay = !next || (next.dayId ?? next.date) !== (t.dayId ?? t.date);
    const eod = live && lastOfDay ? endOfDayText(t.date, t.endOfDay) : '';
    return eod ? `${block}\n\n${eod}` : block;
  });
  const sat = noTradeDaysText(context.noTradeDays ?? []);
  return `${head}\n\n${body.join('\n\n')}${sat ? `\n\n${sat}` : ''}`;
}

/** " (day: HTF 4h bullish → from NY noon: LTF 15m bearish)", or '' with no day biases. */
function dayBiasText(t: ReviewTrade): string {
  const parts = [t.dayBiases?.join(', '), t.dayFlip && `→ ${t.dayFlip}`].filter(Boolean);
  return parts.length ? ` (day: ${parts.join(' ')})` : '';
}

/** The "no trade days" list, oldest first, or '' when there were none. */
export function noTradeDaysText(days: NoTradeDay[]): string {
  if (!days.length) return '';
  const lines = [...days]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      const why = d.reason === 'Others' ? d.note || 'other reason' : d.reason || 'no reason given';
      const note = d.dayNote ? ` · day note: ${clip(d.dayNote, 300)}` : '';
      return `${d.date}: ${clip(why, 200)}${note}`;
    });
  return ['No trade days', ...lines].join('\n');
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
  return `${reviewInstructions(context.mode)}\n\n---\n\n${buildReviewInput(trades, tag, context)}\n`;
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
