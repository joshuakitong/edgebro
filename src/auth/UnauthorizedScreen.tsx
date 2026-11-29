import { Button } from '../ui/Button';
import { AuthFrame } from './AuthFrame';
import { useAuth } from './useAuth';

export function UnauthorizedScreen() {
  const { dismissUnauthorized } = useAuth();

  return (
    <AuthFrame>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">Not authorized</h1>
        <p className="text-muted">
          This journal is private. Sign in with the account it belongs to.
        </p>
      </div>
      <Button variant="secondary" onClick={dismissUnauthorized}>
        Back to sign-in
      </Button>
    </AuthFrame>
  );
}
