import type { ReactNode } from 'react';
import { useAuth } from '../auth/useAuth';
import { Button } from '../ui/Button';

export function AppLayout({ nav, children }: { nav?: ReactNode; children: ReactNode }) {
  const { email, signOut } = useAuth();

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-300 items-center gap-6 px-4 sm:px-8">
          <span className="text-base font-semibold">EdgeBro</span>
          <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">{nav}</nav>
          <span className="hidden truncate text-muted sm:block">{email}</span>
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-300 flex-1 px-4 py-6 sm:px-8 sm:py-8">{children}</main>
    </div>
  );
}
