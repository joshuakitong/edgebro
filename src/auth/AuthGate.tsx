import type { ReactNode } from 'react';
import { Spinner } from '../ui/Spinner';
import { SignInScreen } from './SignInScreen';
import { UnauthorizedScreen } from './UnauthorizedScreen';
import { useAuth } from './useAuth';

export function AuthGate({ children }: { children: ReactNode }) {
  const { status } = useAuth();

  switch (status) {
    case 'loading':
      return (
        <main className="grid min-h-svh place-items-center">
          <Spinner />
        </main>
      );
    case 'signed-out':
      return <SignInScreen />;
    case 'unauthorized':
      return <UnauthorizedScreen />;
    case 'signed-in':
      return <>{children}</>;
  }
}
