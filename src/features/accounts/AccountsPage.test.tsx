import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Account } from '../../data/types';
import { renderWithProviders } from '../../test/render';
import { AccountsPage } from './AccountsPage';

const state: { data: Account[] | undefined; isPending: boolean } = {
  data: [],
  isPending: false,
};

vi.mock('../../data/accounts', () => ({
  useAccounts: () => ({
    data: state.data,
    isPending: state.isPending,
    isError: false,
    refetch: vi.fn(),
  }),
  useSaveAccount: () => ({ mutateAsync: vi.fn(), isPending: false, error: null }),
  useSetArchived: () => ({ mutate: vi.fn(), isPending: false }),
}));

function account(overrides: Partial<Account>): Account {
  return {
    id: crypto.randomUUID(),
    name: 'FTMO 100k',
    type: 'ftmo_phase1',
    platform: 'MT5',
    starting_balance: 100000,
    currency: 'USD',
    profit_target_pct: null,
    max_daily_loss_pct: null,
    max_loss_pct: null,
    archived: false,
    created_at: '2026-11-30T00:00:00Z',
    ...overrides,
  };
}

describe('AccountsPage', () => {
  beforeEach(() => {
    state.data = [];
    state.isPending = false;
  });

  it('shows the empty state when there are no accounts', () => {
    renderWithProviders(<AccountsPage />);
    expect(screen.getByText('No accounts yet')).toBeInTheDocument();
  });

  it('lists active accounts with type, login and balance', () => {
    state.data = [account({ name: 'FTMO 100k' })];
    renderWithProviders(<AccountsPage />);
    expect(screen.getByText('FTMO 100k')).toBeInTheDocument();
    expect(screen.getByText('FTMO Phase 1 · MT5')).toBeInTheDocument();
    expect(screen.getByText('$100,000')).toBeInTheDocument();
  });

  it('keeps archived accounts in a collapsed section', () => {
    state.data = [account({ name: 'Live' }), account({ name: 'Old challenge', archived: true })];
    renderWithProviders(<AccountsPage />);
    expect(screen.queryByText('Old challenge')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Archived \(1\)/ }));
    expect(screen.getByText('Old challenge')).toBeInTheDocument();
  });
});
