import { useAuth } from './useAuth';

export function SignInScreen() {
  const { signInWithGoogle } = useAuth();

  return (
    <main>
      <h1>EdgeBro</h1>
      <button type="button" onClick={() => void signInWithGoogle()}>
        Sign in with Google
      </button>
    </main>
  );
}
