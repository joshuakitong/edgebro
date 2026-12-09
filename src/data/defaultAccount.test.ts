import { describe, expect, it } from 'vitest';
import { pickDefaultAccountId } from './defaultAccount';

const live1 = { id: 'l1', archived: false, type: 'ftmo_phase1' as const };
const live2 = { id: 'l2', archived: false, type: 'personal' as const };
const bt = { id: 'b1', archived: false, type: 'backtest' as const };
const archived = { id: 'x', archived: true, type: 'personal' as const };

describe('pickDefaultAccountId', () => {
  it('keeps the account the filter is set to', () => {
    expect(pickDefaultAccountId([live1, live2, bt], 'live', 'l2')).toBe('l2');
  });

  it('takes the first account of the mode with "All accounts"', () => {
    expect(pickDefaultAccountId([live1, live2, bt], 'live', null)).toBe('l1');
    expect(pickDefaultAccountId([live1, live2, bt], 'backtest', null)).toBe('b1');
  });

  it('ignores a filter account that is archived or gone', () => {
    expect(pickDefaultAccountId([archived, live2], 'live', 'x')).toBe('l2');
    expect(pickDefaultAccountId([live1], 'live', 'gone')).toBe('l1');
  });

  it('falls back to any account, or none', () => {
    expect(pickDefaultAccountId([live1], 'backtest', null)).toBe('l1');
    expect(pickDefaultAccountId([archived], 'live', null)).toBeNull();
  });
});
