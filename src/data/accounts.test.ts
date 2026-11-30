import { describe, expect, it, vi } from 'vitest';

vi.mock('../lib/supabase', () => ({ supabase: {} }));
const { accountsForMode } = await import('./accounts');

describe('accountsForMode', () => {
  const list = [
    { id: 'p1', type: 'ftmo_phase1' as const },
    { id: 'bt', type: 'backtest' as const },
    { id: 'pe', type: 'personal' as const },
  ];

  it('keeps backtest accounts for backtest and every other type for live', () => {
    expect(accountsForMode(list, 'backtest').map((a) => a.id)).toEqual(['bt']);
    expect(accountsForMode(list, 'live').map((a) => a.id)).toEqual(['p1', 'pe']);
  });
});
