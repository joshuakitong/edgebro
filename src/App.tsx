import { QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router';
import { AuthGate } from './auth/AuthGate';
import { AuthProvider } from './auth/AuthProvider';
import { queryClient } from './data/queryClient';
import { AccountsPage } from './features/accounts/AccountsPage';
import { ReviewPage } from './features/aiReview/ReviewPage';
import { CalendarPage } from './features/calendar/CalendarPage';
import { ImportPage } from './features/import/ImportPage';
import { KeepImportPage } from './features/keepImport/KeepImportPage';
import { ReportsPage } from './features/reports/ReportsPage';
import { SettingsPage } from './features/tags/SettingsPage';
import { DayPage } from './features/journal/DayPage';
import { JournalPage } from './features/journal/JournalPage';
import { TradeListPage } from './features/tradeList/TradeListPage';
import { EditTradePage, NewTradePage } from './features/trades/TradePage';
import { AppLayout } from './layout/AppLayout';
import { EmptyState } from './ui/states';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<JournalPage />} />
        <Route path="days/:dayId" element={<DayPage />} />
        <Route path="days/:dayId/trades/new" element={<NewTradePage />} />
        <Route path="trades" element={<TradeListPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="review" element={<ReviewPage />} />
        <Route path="import" element={<ImportPage />} />
        <Route path="import/keep" element={<KeepImportPage />} />
        <Route path="trades/:tradeId" element={<EditTradePage />} />
        <Route path="accounts" element={<AccountsPage />} />
        <Route path="settings" element={<SettingsPage />} />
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
