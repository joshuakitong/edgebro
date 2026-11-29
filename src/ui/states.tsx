import type { ReactNode } from 'react';
import { Button } from './Button';
import { Card } from './Card';
import { Spinner } from './Spinner';

export function PageHeader({ title, actions }: { title: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-semibold">{title}</h1>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function LoadingState() {
  return (
    <div className="grid place-items-center py-16">
      <Spinner />
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Card className="flex flex-col items-start gap-3">
      <p className="font-medium text-loss">Something went wrong</p>
      <p className="text-muted">{error instanceof Error ? error.message : String(error)}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </Card>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-start gap-2">
      <p className="font-medium">{title}</p>
      {body && <p className="text-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </Card>
  );
}
