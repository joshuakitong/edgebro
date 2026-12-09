import { describe, expect, it } from 'vitest';
import { compact, niceTicks, padRange, panRange, zoomRange } from './scale';

describe('niceTicks', () => {
  it('covers the range with round steps', () => {
    expect(niceTicks(99985, 101995)).toEqual([99000, 100000, 101000, 102000]);
    expect(niceTicks(-1000, 3000)).toEqual([-1000, 0, 1000, 2000, 3000]);
    expect(niceTicks(0, 1)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });

  it('pads a flat series', () => {
    const t = niceTicks(100000, 100000);
    expect(t[0]).toBeLessThan(100000);
    expect(t.at(-1)).toBeGreaterThan(100000);
  });

  it('writes compact labels only from 10K', () => {
    expect([compact(9500), compact(101500), compact(-2000)]).toEqual(['9,500', '101.5K', '-2,000']);
  });
});

describe('zoomRange / panRange', () => {
  it('zooms in around the anchor and back out to the full range', () => {
    const r = zoomRange({ lo: 0, hi: 100 }, 101, 0.5, 100);
    expect(r).toEqual({ lo: 50, hi: 100 });
    expect(zoomRange(r, 101, 4, 75)).toEqual({ lo: 0, hi: 100 });
  });

  it('stops at four gaps, or the whole curve when it is shorter', () => {
    expect(zoomRange({ lo: 10, hi: 16 }, 101, 0.1, 13)).toEqual({ lo: 11, hi: 15 });
    expect(zoomRange({ lo: 0, hi: 2 }, 3, 0.5, 1)).toEqual({ lo: 0, hi: 2 });
  });

  it('pans without leaving the curve', () => {
    expect(panRange({ lo: 10, hi: 20 }, 101, 5)).toEqual({ lo: 15, hi: 25 });
    expect(panRange({ lo: 10, hi: 20 }, 101, -50)).toEqual({ lo: 0, hi: 10 });
    expect(panRange({ lo: 80, hi: 100 }, 101, 50)).toEqual({ lo: 80, hi: 100 });
  });
});

describe('padRange', () => {
  it('widens by half the span on each side, so 90k–110k becomes 80k–120k', () => {
    expect(padRange(90000, 110000, 0.5)).toEqual([80000, 120000]);
    expect(niceTicks(...padRange(90000, 110000, 0.5))).toEqual([
      80000, 90000, 100000, 110000, 120000,
    ]);
    expect(padRange(5, 10, 0)).toEqual([5, 10]);
  });
});
