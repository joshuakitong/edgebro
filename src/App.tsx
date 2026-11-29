import { AuthGate } from './auth/AuthGate';
import { AuthProvider } from './auth/AuthProvider';
import { useAuth } from './auth/useAuth';

function Shell() {
  const { email, signOut } = useAuth();

  return (
    <main>
      <h1>EdgeBro</h1>
      <p>Phase 0 — foundation</p>
      <p>Signed in as {email}</p>
      <button type="button" onClick={() => void signOut()}>
        Sign out
      </button>
    </main>
  );
}

function App() {
  return (
    <AuthProvider>
      <AuthGate>
        <Shell />
      </AuthGate>
    </AuthProvider>
  );
}

export default App;
