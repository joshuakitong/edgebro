import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { setScope, useScope } from './scope';

describe('useScope', () => {
  it('shares one live/backtest and account choice across hooks and stores it', () => {
    const a = renderHook(() => useScope());
    const b = renderHook(() => useScope());
    act(() => setScope({ mode: 'backtest', account: 'acc-1' }));
    expect(a.result.current[0]).toEqual({ mode: 'backtest', account: 'acc-1' });
    expect(b.result.current[0]).toEqual({ mode: 'backtest', account: 'acc-1' });
    expect(JSON.parse(localStorage.getItem('edgebro.scope')!)).toEqual({
      mode: 'backtest',
      account: 'acc-1',
    });
    act(() => b.result.current[1]({ account: null }));
    expect(a.result.current[0]).toEqual({ mode: 'backtest', account: null });
  });
});
