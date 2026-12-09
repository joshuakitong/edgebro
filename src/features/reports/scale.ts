/** Clean axis ticks (1, 2, 2.5, 5 × 10ⁿ) spanning [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  if (min === max) {
    const pad = Math.abs(min) * 0.01 || 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.5; v += step) ticks.push(Math.round(v / step) * step);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

export function compact(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 10_000)
    return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(
      n,
    );
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(n);
}

/** A visible slice of the curve: first and last point index, inclusive. */
export interface ViewRange {
  lo: number;
  hi: number;
}

/** The fewest gaps between points the chart zooms in to. */
const MIN_SPAN = 4;

/**
 * Zooms the range by `factor` (below 1 zooms in) around `anchor`, a point index that stays put
 * on screen. `n` is the number of points; the range never leaves 0..n-1.
 */
export function zoomRange(r: ViewRange, n: number, factor: number, anchor: number): ViewRange {
  const max = Math.max(0, n - 1);
  const span = r.hi - r.lo;
  const next = Math.min(max, Math.max(Math.min(MIN_SPAN, max), Math.round(span * factor)));
  if (next === span) return r;
  const ratio = span ? (anchor - r.lo) / span : 0.5;
  const lo = Math.round(anchor - ratio * next);
  return clampRange({ lo, hi: lo + next }, n);
}

/** Moves the range by `delta` points, keeping its width. */
export function panRange(r: ViewRange, n: number, delta: number): ViewRange {
  return clampRange({ lo: r.lo + delta, hi: r.hi + delta }, n);
}

function clampRange(r: ViewRange, n: number): ViewRange {
  const max = Math.max(0, n - 1);
  const span = Math.min(max, r.hi - r.lo);
  const lo = Math.min(Math.max(0, r.lo), max - span);
  return { lo, hi: lo + span };
}

/** Widens [min, max] by `ratio` of its span on each side. */
export function padRange(min: number, max: number, ratio: number): [number, number] {
  const pad = (max - min) * ratio;
  return [min - pad, max + pad];
}
