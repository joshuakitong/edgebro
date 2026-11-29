import type { Bias } from '../../domain/trade';
import type { ChipTone } from '../../ui/Chip';

export const BIAS_TONE: Record<Bias, ChipTone> = {
  bullish: 'profit',
  bearish: 'loss',
  consolidating: 'neutral',
};

export const BIAS_ICON: Record<Bias, string> = {
  bullish: '▲',
  bearish: '▼',
  consolidating: '◆',
};
