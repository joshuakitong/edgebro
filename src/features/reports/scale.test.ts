import { describe, expect, it } from 'vitest';
import { compact, niceTicks } from './scale';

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
