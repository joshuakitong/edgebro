import { useState } from 'react';
import type { TradingDay, TradingDayPatch } from '../../data/types';
import { lowerTimeframes } from '../screenshots/image';

export const FLIP_DEFAULT_KZ = 'NY open';

export type TfKey = 'htf_tf' | 'mtf_tf' | 'ltf_tf' | 'flip_htf_tf' | 'flip_mtf_tf' | 'flip_ltf_tf';

export type BiasRow = {
  tfKey: 'htf_tf' | 'mtf_tf' | 'ltf_tf';
  flipKey: 'flip_htf_bias' | 'flip_mtf_bias' | 'flip_ltf_bias';
  flipTfKey: 'flip_htf_tf' | 'flip_mtf_tf' | 'flip_ltf_tf';
  name: string;
};

/** The HTF/MTF/LTF rows of the trend bias card, morning and flipped keys side by side. */
export const BIAS_ROWS = [
  {
    tfKey: 'htf_tf',
    biasKey: 'htf_bias',
    flipKey: 'flip_htf_bias',
    flipTfKey: 'flip_htf_tf',
    name: 'HTF',
  },
  {
    tfKey: 'mtf_tf',
    biasKey: 'mtf_bias',
    flipKey: 'flip_mtf_bias',
    flipTfKey: 'flip_mtf_tf',
    name: 'MTF',
  },
  {
    tfKey: 'ltf_tf',
    biasKey: 'ltf_bias',
    flipKey: 'flip_ltf_bias',
    flipTfKey: 'flip_ltf_tf',
    name: 'LTF',
  },
] as const;

/**
 * Unsaved edits to a day: the day page's trend bias card and the trade page's trend dialog share
 * it, so a flip behaves the same in both.
 */
export function useDayDraft(day: TradingDay) {
  const [draft, setDraft] = useState<TradingDayPatch>({});
  const merged = { ...day, ...draft };
  const dirty = Object.keys(draft).length > 0;

  function set<K extends keyof TradingDayPatch>(key: K, value: TradingDayPatch[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  /**
   * Picking an HTF steps its MTF and LTF down with it, in the morning set and the flipped set
   * alike; the others change only themselves.
   */
  function setTimeframe(key: TfKey, tf: string) {
    const lower = key === 'htf_tf' || key === 'flip_htf_tf' ? lowerTimeframes(tf) : null;
    const prefix = key.startsWith('flip_') ? 'flip_' : '';
    setDraft((d) => ({
      ...d,
      [key]: tf,
      ...(lower && { [`${prefix}mtf_tf`]: lower.mtf, [`${prefix}ltf_tf`]: lower.ltf }),
    }));
  }

  /** Ticking "Trend flipped" starts the flipped set from the morning's biases and timeframes. */
  function setFlipped(on: boolean) {
    setDraft((d) => {
      const m = { ...day, ...d };
      const empty = !m.flip_htf_bias && !m.flip_mtf_bias && !m.flip_ltf_bias;
      return {
        ...d,
        trend_flipped: on,
        ...(on &&
          empty && {
            flip_htf_bias: m.htf_bias,
            flip_mtf_bias: m.mtf_bias,
            flip_ltf_bias: m.ltf_bias,
          }),
        ...(on &&
          !m.flip_htf_tf && {
            flip_htf_tf: m.htf_tf,
            flip_mtf_tf: m.mtf_tf,
            flip_ltf_tf: m.ltf_tf,
          }),
      };
    });
  }

  /** The edits ready to save: an unflipped day drops its flip, a flipped one gets a killzone. */
  function patch(): TradingDayPatch {
    const flipped = merged.trend_flipped;
    return {
      ...draft,
      ...(flipped && !merged.flip_killzone && { flip_killzone: FLIP_DEFAULT_KZ }),
      ...(!flipped && {
        flip_killzone: null,
        flip_htf_bias: null,
        flip_mtf_bias: null,
        flip_ltf_bias: null,
        flip_htf_tf: null,
        flip_mtf_tf: null,
        flip_ltf_tf: null,
      }),
      day_note: (merged.day_note ?? '').trim() || null,
    };
  }

  return { draft, setDraft, merged, dirty, set, setTimeframe, setFlipped, patch };
}
