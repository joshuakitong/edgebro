import { cn } from './cn';
import type { HTMLAttributes } from 'react';

export function Card({
  className = '',
  flush = false,
  ...rest
}: HTMLAttributes<HTMLDivElement> & { flush?: boolean }) {
  return (
    <div
      className={cn('rounded-lg border border-border bg-surface', !flush && 'p-6', className)}
      {...rest}
    />
  );
}
