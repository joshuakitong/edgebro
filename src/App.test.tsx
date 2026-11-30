import type { ReactNode } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import App from './App';
import { AuthContext } from './auth/AuthContext';

vi.mock('./auth/AuthProvider', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => (
    <AuthContext.Provider
      value={{
        status: 'signed-in',
        email: 'joshuakitong@gmail.com',
        signInWithGoogle: vi.fn(),
        signOut: vi.fn(),
        dismissUnauthorized: vi.fn(),
      }}
    >
      {children}
    </AuthContext.Provider>
  ),
}));

vi.mock('./data/tradingDays', () => ({
  useTradingDays: () => ({ data: [], isPending: false, isError: false }),
  useLatestEntryAccountId: () => ({ data: null }),
  useOpenDay: () => ({ mutateAsync: vi.fn(), isPending: false, error: null }),
}));

vi.mock('./data/accounts', () => ({
  useAccounts: () => ({ data: [], isSuccess: true }),
  useScopedAccounts: () => ({ options: [], account: null }),
  accountsForMode: () => [],
}));

describe('App', () => {
  it('renders the signed-in home with email and sign-out', () => {
    render(<App />);
    expect(screen.getByText('EdgeBro')).toBeInTheDocument();
    expect(screen.getByText('joshuakitong@gmail.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.getByText('Nothing journaled yet')).toBeInTheDocument();
  });
});
