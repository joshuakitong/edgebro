export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="size-6 animate-spin rounded-full border-2 border-border border-t-accent"
    />
  );
}
