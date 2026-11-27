import { useAuth } from './useAuth';

export function UnauthorizedScreen() {
  const { dismissUnauthorized } = useAuth();

  return (
    <main>
      <h1>You&apos;re not authorized to use EdgeBro</h1>
      <button type="button" onClick={dismissUnauthorized}>
        Back to sign-in
      </button>
    </main>
  );
}
