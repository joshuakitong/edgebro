import Anthropic from '@anthropic-ai/sdk';
import { createClient } from '@supabase/supabase-js';
import { isAuthorizedEmail } from '../src/auth/allowlist.js';
import { bearerToken } from '../src/server/auth.js';
import {
  buildReviewInput,
  parseReview,
  REVIEW_MODEL,
  REVIEW_SCHEMA,
  REVIEW_SYSTEM,
  type ReviewTrade,
} from '../src/server/review.js';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const DATE = /^\d{4}-\d{2}-\d{2}$/;

interface Row {
  id: string;
  direction: string;
  order_type: string;
  opened_at: string | null;
  closed_at: string | null;
  entry: number | null;
  sl: number | null;
  tp: number | null;
  lot_size: number | null;
  rating: string | null;
  killzone: string | null;
  poi_type: string | null;
  followed_plan: boolean | null;
  result: ReviewTrade['result'];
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
  trading_day: { date: string };
}

export async function POST(request: Request): Promise<Response> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return json(500, { error: 'Server is missing Supabase configuration.' });
  if (!process.env.ANTHROPIC_API_KEY) {
    return json(503, {
      error:
        'AI review is not set up: add ANTHROPIC_API_KEY to Vercel (or .env.local when running locally).',
    });
  }

  const token = bearerToken(request.headers.get('authorization'));
  if (!token) return json(401, { error: 'Sign in first.' });

  let body: { from?: unknown; to?: unknown; mode?: unknown; account?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json(400, { error: 'Body must be JSON.' });
  }
  const from = typeof body.from === 'string' && DATE.test(body.from) ? body.from : null;
  const to = typeof body.to === 'string' && DATE.test(body.to) ? body.to : null;
  const mode = body.mode === 'backtest' ? 'backtest' : 'live';
  const account = typeof body.account === 'string' && body.account ? body.account : null;

  // Every query runs as the signed-in user, so row-level security applies exactly as in the app.
  const db = createClient(url, anonKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: user, error: userError } = await db.auth.getUser(token);
  if (userError || !user.user) return json(401, { error: 'Session expired; sign in again.' });
  if (!isAuthorizedEmail(user.user.email)) return json(403, { error: 'Not authorized.' });

  let q = db
    .from('trades')
    .select(
      '*, trade_tags(tag_id), journal_emotions(tag_id, phase), trade_checkins(body, at), trading_day:trading_days!inner(date, is_backtest, account_id)',
    )
    .eq('trading_day.is_backtest', mode === 'backtest')
    .limit(1000);
  if (account) q = q.eq('trading_day.account_id', account);
  if (from) q = q.gte('trading_day.date', from);
  if (to) q = q.lte('trading_day.date', to);
  const [trades, tags] = await Promise.all([q, db.from('tags').select('id, kind, label')]);
  if (trades.error) return json(500, { error: trades.error.message });
  if (tags.error) return json(500, { error: tags.error.message });

  const rows = (trades.data ?? []) as unknown as Row[];
  if (rows.length < 3) return json(400, { error: 'Pick a period with at least 3 trades.' });
  const tagById = new Map(
    (tags.data ?? []).map((t) => [
      t.id as string,
      { kind: t.kind as string, label: t.label as string },
    ]),
  );

  const reviewTrades: ReviewTrade[] = rows.map((r) => ({
    id: r.id,
    date: r.trading_day.date,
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
  }));
  const input = buildReviewInput(reviewTrades, (id) => tagById.get(id), {
    from,
    to,
    mode,
  });

  const anthropic = new Anthropic();
  let message;
  try {
    // Streamed so a long review isn't cut off by an HTTP timeout; thinking counts toward
    // max_tokens, so it needs room beyond the review itself.
    message = await anthropic.beta.messages
      .stream({
        model: REVIEW_MODEL,
        max_tokens: 64000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: {
          effort: 'high',
          format: { type: 'json_schema', schema: REVIEW_SCHEMA },
        },
        system: REVIEW_SYSTEM,
        messages: [{ role: 'user', content: input }],
      })
      .finalMessage();
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError)
      return json(429, { error: 'Claude is busy; try again in a minute.' });
    if (e instanceof Anthropic.AuthenticationError)
      return json(503, { error: 'ANTHROPIC_API_KEY is invalid.' });
    if (e instanceof Anthropic.APIConnectionError)
      return json(502, { error: 'Could not reach Claude; try again.' });
    if (e instanceof Anthropic.APIError)
      return json(502, { error: `Claude API error ${e.status}: ${e.message}` });
    throw e;
  }

  if (message.stop_reason === 'refusal')
    return json(502, { error: 'Claude declined this review.' });
  if (message.stop_reason === 'max_tokens')
    return json(502, { error: 'The review ran too long; pick a shorter period.' });
  const text = message.content.find((b) => b.type === 'text');
  if (!text || text.type !== 'text') return json(502, { error: 'Claude returned no review.' });

  let review;
  try {
    review = parseReview(text.text);
  } catch (e) {
    return json(502, { error: (e as Error).message });
  }

  const saved = await db
    .from('ai_reviews')
    .insert({
      account_id: account,
      is_backtest: mode === 'backtest',
      period_from: from,
      period_to: to,
      trade_count: rows.length,
      model: message.model,
      content: review,
      usage: message.usage,
    })
    .select('id, created_at')
    .single();
  if (saved.error) return json(500, { error: saved.error.message });

  return json(200, {
    id: saved.data.id,
    created_at: saved.data.created_at,
    review,
    trade_count: rows.length,
  });
}
