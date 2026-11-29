import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { NAV } from './nav';

export function AppLayout() {
  const { email, signOut } = useAuth();
  const [menu, setMenu] = useState(false);

  const link = ({ isActive }: { isActive: boolean }) =>
    cn(
      'rounded-md px-3 py-1.5 whitespace-nowrap transition-colors',
      isActive ? 'bg-surface-raised text-text' : 'text-muted hover:text-text',
    );

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-300 items-center gap-4 px-4 sm:gap-6 sm:px-8">
          <NavLink to="/" className="text-base font-semibold">
            EdgeBro
          </NavLink>
          <nav className="hidden min-w-0 flex-1 items-center gap-1 lg:flex">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={link}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex-1 lg:hidden" />
          <span className="hidden truncate text-muted xl:block">{email}</span>
          <Button
            variant="ghost"
            size="sm"
            className="hidden lg:inline-flex"
            onClick={() => void signOut()}
          >
            Sign out
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="lg:hidden"
            aria-expanded={menu}
            aria-controls="mobile-nav"
            onClick={() => setMenu((m) => !m)}
          >
            {menu ? 'Close' : 'Menu'}
          </Button>
        </div>
        {menu && (
          <nav
            id="mobile-nav"
            className="flex flex-col gap-1 border-t border-border px-4 py-3 lg:hidden"
          >
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={link}
                onClick={() => setMenu(false)}
              >
                {item.label}
              </NavLink>
            ))}
            <div className="mt-2 flex items-center justify-between border-t border-border pt-3">
              <span className="truncate text-xs text-muted">{email}</span>
              <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                Sign out
              </Button>
            </div>
          </nav>
        )}
      </header>
      <main className="mx-auto w-full max-w-300 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
