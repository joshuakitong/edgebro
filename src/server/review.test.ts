import { describe, expect, it } from 'vitest';
import { buildReviewInput, MAX_REVIEW_TRADES, parseReview, type ReviewTrade } from './review';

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

  it('accepts the schema shape', () => {
    expect(parseReview(JSON.stringify(ok))).toEqual(ok);
  });

  it('rejects anything else', () => {
    expect(() => parseReview(JSON.stringify({ ...ok, strengths: [1] }))).toThrow(/expected shape/);
    expect(() => parseReview('not json')).toThrow();
  });
});
