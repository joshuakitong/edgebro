import { describe, expect, it } from 'vitest';
import {
  buildReviewInput,
  dayFlipText,
  noTradeDaysText,
  MAX_REVIEW_TRADES,
  parseReview,
  reviewInstructions,
  reviewPrompt,
  type ReviewTrade,
} from './review';

const all = {
  check_bias: true,
  check_poi: true,
  check_entry_model: true,
  check_killzone: true,
  check_rr: true,
};

const trade = (o: Partial<ReviewTrade>): ReviewTrade => ({
  id: 't',
  date: '2026-11-12',
  opened_at: '2026-11-12T13:32:00Z',
  closed_at: null,
  entry: 4000,
  sl: 4010,
  tp: 3980,
  lot_size: 1,
  rating: 'A',
  killzone: 'NY open',
  poi_type: 'FVG',
  followed_plan: false,
  checks: { ...all, check_poi: false },
  tagIds: ['m1'],
  preEmotionIds: ['e1'],
  postEmotionIds: [],
  result: 'full_sl',
  r_multiple: -1,
  pnl: -1000,
  direction: 'sell',
  order_type: 'market',
  pre_journal: 'x'.repeat(500),
  post_journal: null,
  notes: null,
  checkins: ['Moved SL'],
  ...o,
});

const tags: Record<string, { kind: string; label: string }> = {
  m1: { kind: 'mistake', label: 'Chased price' },
  e1: { kind: 'emotion', label: 'FOMO' },
  g1: { kind: 'management', label: 'SL to BE' },
};
const tag = (id: string) => tags[id];

describe('buildReviewInput', () => {
  it('writes one compact block per trade with NY time, misses, tags, emotions and clipped journals', () => {
    const text = buildReviewInput([trade({ tagIds: ['m1', 'g1', 'e1'] })], tag, {
      from: '2026-11-01',
      to: null,
      mode: 'live',
    });
    expect(text).toContain('Period: 2026-11-01 to today · live trades · 1 trades');
    expect(text).toContain(
      '#1 2026-11-12 8:32 AM NY · sell market · result full_sl (-1R) · rating A · killzone NY open · POI FVG',
    );
    expect(text).toContain('missed checks: High-probability POI');
    expect(text).toContain('mistakes: Chased price');
    expect(text).toContain('management: SL to BE');
    expect(text).toContain('pre emotions: FOMO');
    expect(text).toContain('followed plan: no');
    expect(text).toContain('check-in 1: Moved SL');
    expect(text).toMatch(/pre: x{400}…/);
  });

  it("adds each day's end of day after that day's last trade", () => {
    const eod = {
      discipline: 7.5,
      psychology: 6,
      technical: null,
      lessons: 'Wait for the sweep',
      journal: null,
    };
    const text = buildReviewInput(
      [
        trade({ dayId: 'd1', endOfDay: eod, opened_at: '2026-11-12T13:32:00Z' }),
        trade({ dayId: 'd1', endOfDay: eod, opened_at: '2026-11-12T15:00:00Z' }),
        trade({ dayId: 'd2', date: '2026-11-13', endOfDay: { ...eod, discipline: null } }),
      ],
      tag,
      { from: null, to: null, mode: 'live' },
    );
    const block =
      'End of day 2026-11-12\nscores: discipline 7.5/10, psychology 6/10\nlessons: Wait for the sweep';
    expect(text.split(block)).toHaveLength(2);
    expect(text.indexOf(block)).toBeGreaterThan(text.indexOf('#2 '));
    expect(text.indexOf(block)).toBeLessThan(text.indexOf('#3 '));
    expect(text).toMatch(/End of day 2026-11-13\nscores: psychology 6\/10/);
    expect(text.trimEnd().endsWith('lessons: Wait for the sweep')).toBe(true);
  });

  it('keeps only the latest trades when there are too many, oldest first', () => {
    const many = Array.from({ length: MAX_REVIEW_TRADES + 5 }, (_, i) =>
      trade({
        date: `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`,
      }),
    );
    const text = buildReviewInput(many, tag, { from: null, to: null, mode: 'live' });
    expect(text).toContain(`(latest ${MAX_REVIEW_TRADES} of ${MAX_REVIEW_TRADES + 5})`);
    expect(text).not.toContain('2026-01-01');
  });
});

describe('parseReview', () => {
  const ok = {
    summary: 's',
    repeated_mistakes: [{ title: 't', evidence: 'e', suggestion: 'g' }],
    blind_spots: [],
    strengths: ['patience'],
    focus_next: 'f',
  };

  it('accepts the shape, with or without a code fence and text around it', () => {
    expect(parseReview(JSON.stringify(ok))).toEqual(ok);
    const fence = '`'.repeat(3);
    const fenced = `Here you go:\n${fence}json\n${JSON.stringify(ok, null, 2)}\n${fence}\n`;
    expect(parseReview(fenced)).toEqual(ok);
  });

  it('rejects anything else', () => {
    expect(() => parseReview(JSON.stringify({ ...ok, strengths: [1] }))).toThrow(/review's shape/);
    expect(() => parseReview('not json')).toThrow(/JSON object/);
    expect(() => parseReview('{ nope }')).toThrow(/valid JSON/);
  });
});

describe('reviewPrompt', () => {
  it('puts the instructions and the reply format before the trades', () => {
    const text = reviewPrompt([trade({})], tag, {
      from: '2026-11-01',
      to: '2026-11-07',
      mode: 'live',
    });
    expect(text.indexOf('Find what repeats')).toBeLessThan(text.indexOf('Period: 2026-11-01'));
    expect(text).toContain('"focus_next": "string"');
  });
});

describe('backtest review', () => {
  const eod = { discipline: 7, psychology: 6, technical: 8, lessons: 'Wait', journal: null };

  it('asks about setups only, without emotions or the end of day', () => {
    const live = reviewInstructions('live');
    const backtest = reviewInstructions('backtest');
    expect(live).toContain('emotion tags');
    expect(live).toContain('end-of-day review');
    expect(backtest).toContain('backtesting journal');
    expect(backtest).not.toContain('emotion tags');
    expect(backtest).not.toContain('end-of-day');
    expect(backtest).not.toContain('FTMO');
    expect(backtest).toContain('"focus_next": "string"');
  });

  it('leaves emotions and end-of-day blocks out of backtest trades', () => {
    const t = trade({ dayId: 'd1', endOfDay: eod });
    const text = reviewPrompt([t], tag, { from: null, to: null, mode: 'backtest' });
    expect(text).toContain('backtesting journal');
    expect(text).not.toContain('pre emotions');
    expect(text).not.toContain('End of day');
    const liveText = buildReviewInput([t], tag, { from: null, to: null, mode: 'live' });
    expect(liveText).toContain('pre emotions');
    expect(liveText).toContain('End of day');
  });
});

describe('prompt after the journal changes', () => {
  it('explains the derived checklist and A+-only entry, and says extra confluence', () => {
    for (const mode of ['live', 'backtest'] as const) {
      const text = reviewInstructions(mode);
      expect(text).toContain('works out from the trade itself');
      expect(text).toContain('only lets me add a trade when every check is met');
      expect(text).toContain('extra confluence');
      expect(text).toContain('no trade days');
    }
  });

  it("shows the POI timeframe, the trade's trend bias and the day's", () => {
    const text = buildReviewInput(
      [
        trade({
          poiTf: '15m',
          tradeBias: 'bullish',
          dayBiases: ['HTF 4h bullish', 'LTF 15m bearish'],
        }),
      ],
      tag,
      { from: null, to: null, mode: 'live' },
    );
    expect(text).toContain('POI FVG 15m');
    expect(text).toContain('trend bias bullish (day: HTF 4h bullish, LTF 15m bearish)');
  });

  it("adds the day's trend flip after its morning biases", () => {
    const text = buildReviewInput(
      [
        trade({
          tradeBias: 'bearish',
          dayBiases: ['HTF 4h bullish', 'LTF 15m bullish'],
          dayFlip: 'from NY noon: LTF 15m bearish',
        }),
      ],
      tag,
      { from: null, to: null, mode: 'live' },
    );
    expect(text).toContain(
      'trend bias bearish (day: HTF 4h bullish, LTF 15m bullish → from NY noon: LTF 15m bearish)',
    );
  });

  it('describes a flip by the biases that changed', () => {
    const day = {
      id: 'd',
      date: '2026-11-12',
      eod_discipline: null,
      eod_psychology: null,
      eod_technical: null,
      eod_lessons: null,
      eod_journal: null,
      htf_bias: 'bullish',
      mtf_bias: null,
      ltf_bias: 'bullish',
      htf_tf: '4h',
      mtf_tf: '1h',
      ltf_tf: '15m',
      trend_flipped: true,
      flip_killzone: 'NY noon',
      flip_htf_bias: 'bullish',
      flip_mtf_bias: null,
      flip_ltf_bias: 'bearish',
    };
    expect(dayFlipText(day)).toBe('from NY noon: LTF 15m bearish');
    expect(dayFlipText({ ...day, flip_ltf_bias: 'bullish' })).toBe(
      'from NY noon: HTF 4h bullish, LTF 15m bullish',
    );
    expect(dayFlipText({ ...day, trend_flipped: false })).toBe('');
    expect(dayFlipText({ ...day, flip_killzone: null })).toBe('');
    // The flipped set's own timeframes show, and a timeframe change alone counts as a change.
    expect(dayFlipText({ ...day, flip_htf_tf: '1h', flip_mtf_tf: '15m', flip_ltf_tf: '5m' })).toBe(
      'from NY noon: HTF 1h bullish, LTF 5m bearish',
    );
  });

  it('lists no trade days at the end with their reasons', () => {
    const text = buildReviewInput([trade({})], tag, {
      from: null,
      to: null,
      mode: 'backtest',
      noTradeDays: [
        { date: '2026-11-14', reason: 'Others', note: 'Power outage' },
        { date: '2026-11-13', reason: 'High impact news', note: null },
      ],
    });
    expect(
      text
        .trimEnd()
        .endsWith('No trade days\n2026-11-13: High impact news\n2026-11-14: Power outage'),
    ).toBe(true);
    expect(noTradeDaysText([])).toBe('');
  });
});

describe('day note in the prompt', () => {
  const ctx = { from: null, to: null, mode: 'live' as const };

  it("shows the day note once, on the day's first trade", () => {
    const text = buildReviewInput(
      [
        trade({ id: 'a', dayNote: 'FOMC at 2pm NY' }),
        trade({ id: 'b', opened_at: '2026-11-12T17:05:00Z', dayNote: 'FOMC at 2pm NY' }),
      ],
      tag,
      ctx,
    );
    expect(text.match(/day note: FOMC at 2pm NY/g)).toHaveLength(1);
    expect(text.indexOf('day note')).toBeLessThan(text.indexOf('#2 '));
  });

  it('adds the day note to a no trade day', () => {
    expect(
      noTradeDaysText([
        { date: '2026-11-13', reason: 'High impact news', note: null, dayNote: 'NFP' },
      ]),
    ).toBe('No trade days\n2026-11-13: High impact news · day note: NFP');
  });

  it('says only NY open and NY noon are traded', () => {
    for (const mode of ['live', 'backtest'] as const) {
      const text = reviewInstructions(mode);
      expect(text).toContain('NY open and NY noon');
      expect(text).toContain("I don't trade NY lunch");
    }
  });
});

describe('multiple POIs in the prompt', () => {
  it('joins every POI on the trade line', () => {
    const text = buildReviewInput([trade({ poiTf: '15m', extraPois: ['OB 5m', 'BSLQ'] })], tag, {
      from: null,
      to: null,
      mode: 'live',
    });
    expect(text).toContain('POI FVG 15m + OB 5m + BSLQ');
  });

  it('says a no-POI trade rode the trend on the open', () => {
    const ctx = { from: null, to: null, mode: 'live' as const };
    expect(buildReviewInput([trade({ openMomentum: true })], tag, ctx)).toContain(
      'POI none (riding the trend on the open)',
    );
  });

  it('marks a flip zone POI', () => {
    const ctx = { from: null, to: null, mode: 'live' as const };
    expect(buildReviewInput([trade({ poiTf: '15m', poiFlipZone: true })], tag, ctx)).toContain(
      'POI FVG 15m (flip zone)',
    );
    expect(buildReviewInput([trade({ poiTf: '15m' })], tag, ctx)).not.toContain('flip zone');
    expect(
      buildReviewInput([trade({ poiTf: '15m', extraPois: ['OB 5m (flip zone)'] })], tag, ctx),
    ).toContain('POI FVG 15m + OB 5m (flip zone)');
  });
});
