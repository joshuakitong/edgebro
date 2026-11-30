import { lazy, Suspense, type ComponentType } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';
import { AuthGate } from './auth/AuthGate';
import { AuthProvider } from './auth/AuthProvider';
import { queryClient } from './data/queryClient';
import { DayPage } from './features/journal/DayPage';
import { JournalPage } from './features/journal/JournalPage';
import { EditTradePage, NewTradePage } from './features/trades/TradePage';
import { AppLayout } from './layout/AppLayout';
import { EmptyState, LoadingState } from './ui/states';

// Daily journaling (journal, day, trade) stays in the main bundle; the rest loads on first visit.
function page<K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) {
  return lazy(() => load().then((m) => ({ default: m[name] })));
}

const TradeListPage = page(() => import('./features/tradeList/TradeListPage'), 'TradeListPage');
const CalendarPage = page(() => import('./features/calendar/CalendarPage'), 'CalendarPage');
const ReportsPage = page(() => import('./features/reports/ReportsPage'), 'ReportsPage');
const ReviewPage = page(() => import('./features/aiReview/ReviewPage'), 'ReviewPage');
const ImportPage = page(() => import('./features/import/ImportPage'), 'ImportPage');
const KeepImportPage = page(() => import('./features/keepImport/KeepImportPage'), 'KeepImportPage');
const AccountsPage = page(() => import('./features/accounts/AccountsPage'), 'AccountsPage');
const SettingsPage = page(() => import('./features/tags/SettingsPage'), 'SettingsPage');

const lazyPage = (Component: ComponentType) => (
  <Suspense fallback={<LoadingState />}>
    <Component />
  </Suspense>
);

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<JournalPage />} />
        <Route path="days/:dayId" element={<DayPage />} />
        <Route path="days/:dayId/trades/new" element={<NewTradePage />} />
        <Route path="trades/:tradeId" element={<EditTradePage />} />
        <Route path="trades" element={lazyPage(TradeListPage)} />
        <Route path="calendar" element={lazyPage(CalendarPage)} />
        <Route path="reports" element={lazyPage(ReportsPage)} />
        <Route path="review" element={lazyPage(ReviewPage)} />
        <Route path="import" element={lazyPage(ImportPage)} />
        <Route path="import/keep" element={lazyPage(KeepImportPage)} />
        <Route path="accounts" element={lazyPage(AccountsPage)} />
        <Route path="settings" element={lazyPage(SettingsPage)} />
        <Route path="*" element={<EmptyState title="Page not found" />} />
      </Route>
    </Routes>
  );
}

function App() {
  return (
    <AuthProvider>
      <AuthGate>
        <QueryClientProvider client={queryClient}>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </QueryClientProvider>
      </AuthGate>
    </AuthProvider>
  );
}

export default App;
