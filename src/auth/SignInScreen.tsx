import { Button } from '../ui/Button';
import { AuthFrame } from './AuthFrame';
import { useAuth } from './useAuth';

export function SignInScreen() {
  const { signInWithGoogle } = useAuth();

  return (
    <AuthFrame>
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">EdgeBro</h1>
        <p className="text-muted">Your trading journal.</p>
      </div>
      <Button onClick={() => void signInWithGoogle()}>Sign in with Google</Button>
    </AuthFrame>
  );
}
