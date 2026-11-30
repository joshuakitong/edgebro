import type { Grade, Result } from '../../domain/trade';
import type { ChipTone } from '../../ui/Chip';

export const RESULT_TONE: Record<Result, ChipTone> = {
  full_tp: 'profit',
  partial_tp: 'profit',
  be: 'neutral',
  partial_sl: 'loss',
  full_sl: 'loss',
  cancelled: 'neutral',
};

export const GRADE_CLASS: Record<Grade, string> = {
  'A+': 'bg-profit/15 text-profit',
  'A-': 'bg-profit/15 text-profit',
  B: 'bg-accent/15 text-accent',
  'C+': 'bg-warn/15 text-warn',
  'C-': 'bg-warn/15 text-warn',
  F: 'bg-loss/15 text-loss',
};

export const TONE_TEXT: Record<ChipTone, string> = {
  neutral: 'text-muted',
  accent: 'text-accent',
  profit: 'text-profit',
  loss: 'text-loss',
  warn: 'text-warn',
};

export function rTone(r: number | null | undefined): string {
  if (r == null) return 'text-muted';
  return r > 0 ? 'text-profit' : r < 0 ? 'text-loss' : 'text-muted';
}

const UNIT_KEY = 'edgebro.distUnit';

export function loadUnit(): '$' | 'pips' {
  try {
    return localStorage.getItem(UNIT_KEY) === 'pips' ? 'pips' : '$';
  } catch {
    return '$';
  }
}

export function saveUnit(unit: '$' | 'pips') {
  try {
    localStorage.setItem(UNIT_KEY, unit);
  } catch {
    // Storage can be unavailable (private mode); the toggle still works for this page.
  }
}
