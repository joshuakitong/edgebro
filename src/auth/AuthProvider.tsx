import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { isAuthorizedEmail } from './allowlist';
import { AuthContext, type AuthStatus } from './AuthContext';

function statusFor(session: Session | null): { status: AuthStatus; email: string | null } {
  if (!session) return { status: 'signed-out', email: null };
  const email = session.user.email ?? null;
  return isAuthorizedEmail(email)
    ? { status: 'signed-in', email }
    : { status: 'unauthorized', email: null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [email, setEmail] = useState<string | null>(null);
  const statusRef = useRef<AuthStatus>(status);

  useEffect(() => {
    let active = true;

    function applySession(session: Session | null) {
      const next = statusFor(session);

      // Our own forced sign-out (below) surfaces as a signed-out event; the
      // unauthorized screen should stay up until the user dismisses it.
      if (statusRef.current === 'unauthorized' && next.status === 'signed-out') return;

      statusRef.current = next.status;
      setStatus(next.status);
      setEmail(next.email);

      if (next.status === 'unauthorized') void supabase.auth.signOut();
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active) applySession(session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) applySession(session);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const value = useMemo(
    () => ({
      status,
      email,
      signInWithGoogle: async () => {
        await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: window.location.origin },
        });
      },
      signOut: async () => {
        await supabase.auth.signOut();
      },
      dismissUnauthorized: () => {
        statusRef.current = 'signed-out';
        setStatus('signed-out');
        setEmail(null);
      },
    }),
    [status, email],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
