import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AuthGate } from './AuthGate';
import { AuthContext, type AuthContextValue, type AuthStatus } from './AuthContext';

function renderWithStatus(status: AuthStatus) {
  const value: AuthContextValue = {
    status,
    email: status === 'signed-in' ? 'joshuakitong@gmail.com' : null,
    signInWithGoogle: vi.fn(),
    signOut: vi.fn(),
    dismissUnauthorized: vi.fn(),
  };

  return render(
    <AuthContext.Provider value={value}>
      <AuthGate>
        <p>protected content</p>
      </AuthGate>
    </AuthContext.Provider>,
  );
}

describe('AuthGate', () => {
  it('shows a loading state and no content while loading', () => {
    renderWithStatus('loading');
    expect(screen.queryByText('protected content')).not.toBeInTheDocument();
  });

  it('shows the sign-in screen when signed out', () => {
    renderWithStatus('signed-out');
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument();
    expect(screen.queryByText('protected content')).not.toBeInTheDocument();
  });

  it('shows the unauthorized screen when unauthorized', () => {
    renderWithStatus('unauthorized');
    expect(screen.getByText(/not authorized/i)).toBeInTheDocument();
    expect(screen.queryByText('protected content')).not.toBeInTheDocument();
  });

  it('renders children when signed in', () => {
    renderWithStatus('signed-in');
    expect(screen.getByText('protected content')).toBeInTheDocument();
  });
});
