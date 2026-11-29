import type { ReactNode } from 'react';
import { Card } from '../ui/Card';

export function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center p-4">
      <Card className="flex w-full max-w-90 flex-col gap-6">{children}</Card>
    </main>
  );
}
