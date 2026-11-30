import type { ButtonHTMLAttributes } from 'react';

export type ChipTone = 'neutral' | 'accent' | 'profit' | 'loss' | 'warn';

const selectedTone: Record<ChipTone, string> = {
  neutral: 'border-muted bg-surface-raised text-text',
  accent: 'border-accent/60 bg-accent/15 text-accent',
  profit: 'border-profit/60 bg-profit/15 text-profit',
  loss: 'border-loss/60 bg-loss/15 text-loss',
  warn: 'border-warn/60 bg-warn/15 text-warn',
};

export function Chip({
  selected = false,
  tone = 'accent',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean; tone?: ChipTone }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`inline-flex h-7 items-center rounded-full border px-3 text-xs transition-colors ${
        selected
          ? selectedTone[tone]
          : 'border-border text-muted hover:border-muted hover:text-text'
      } ${className}`}
      {...rest}
    />
  );
}
