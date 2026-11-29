import { AuthGate } from './auth/AuthGate';
import { AuthProvider } from './auth/AuthProvider';
import { AppLayout } from './layout/AppLayout';
import { Card } from './ui/Card';

function Home() {
  return (
    <Card>
      <h2 className="text-base font-semibold">Nothing journaled yet</h2>
      <p className="mt-1 text-muted">Accounts and trades arrive in the next features.</p>
    </Card>
  );
}

function App() {
  return (
    <AuthProvider>
      <AuthGate>
        <AppLayout>
          <Home />
        </AppLayout>
      </AuthGate>
    </AuthProvider>
  );
}

export default App;
