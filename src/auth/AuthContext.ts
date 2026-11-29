import { createContext } from 'react';

export type AuthStatus = 'loading' | 'signed-out' | 'unauthorized' | 'signed-in';

export interface AuthContextValue {
  status: AuthStatus;
  email: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  dismissUnauthorized: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
