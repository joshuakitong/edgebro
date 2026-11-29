import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../auth/useAuth';
import { Button } from '../ui/Button';

const NAV = [
  { to: '/', label: 'Journal', end: true },
  { to: '/accounts', label: 'Accounts', end: false },
  { to: '/settings', label: 'Settings', end: false },
];

export function AppLayout() {
  const { email, signOut } = useAuth();

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-300 items-center gap-4 px-4 sm:gap-6 sm:px-8">
          <NavLink to="/" className="text-base font-semibold">
            EdgeBro
          </NavLink>
          <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 whitespace-nowrap transition-colors ${
                    isActive ? 'bg-surface-raised text-text' : 'text-muted hover:text-text'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <span className="hidden truncate text-muted sm:block">{email}</span>
          <Button variant="ghost" size="sm" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-300 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}
