import { describe, expect, it } from 'vitest';
import { initialLevel } from './checkins';
import type { Adjustment } from './types';

const adj = (at: string, field: Adjustment['field'], old_value: number, new_value: number) =>
  ({ id: at, trade_id: 't', checkin_id: 'c', at, field, old_value, new_value }) as Adjustment;

describe('initialLevel', () => {
  it('returns the value before the first move of that field', () => {
    const list = [
      adj('2026-11-12T15:00:00Z', 'sl', 4000, 4005),
      adj('2026-11-12T14:00:00Z', 'sl', 3990, 4000),
      adj('2026-11-12T13:00:00Z', 'tp', 4020, 4030),
    ];
    expect(initialLevel(list, 'sl', 4005)).toBe(3990);
    expect(initialLevel(list, 'entry', 4001)).toBe(4001);
  });
});
