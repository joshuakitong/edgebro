import type { Bias } from './trade';

export interface DayBiases {
  htf_bias: Bias | null;
  mtf_bias: Bias | null;
  ltf_bias: Bias | null;
  trend_flipped?: boolean;
  flip_killzone?: string | null;
  flip_htf_bias?: Bias | null;
  flip_mtf_bias?: Bias | null;
  flip_ltf_bias?: Bias | null;
}

/** True when the day flipped and the killzone is at or after the flip, in killzone order. */
export function isAfterFlip(
  day: DayBiases,
  killzone: string | null,
  killzoneOrder: string[],
): boolean {
  if (!day.trend_flipped || !day.flip_killzone || !killzone) return false;
  const at = killzoneOrder.indexOf(killzone);
  const flip = killzoneOrder.indexOf(day.flip_killzone);
  return at >= 0 && flip >= 0 && at >= flip;
}

/**
 * The HTF/MTF/LTF biases in force for a trade in this killzone: the flipped set from the flip
 * killzone on, otherwise the morning set (also when the trade has no killzone).
 */
export function dayBiasesAt(
  day: DayBiases,
  killzone: string | null,
  killzoneOrder: string[],
): (Bias | null)[] {
  return isAfterFlip(day, killzone, killzoneOrder)
    ? [day.flip_htf_bias ?? null, day.flip_mtf_bias ?? null, day.flip_ltf_bias ?? null]
    : [day.htf_bias, day.mtf_bias, day.ltf_bias];
}
