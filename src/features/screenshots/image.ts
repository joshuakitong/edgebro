export type Slot = 'htf' | 'mtf' | 'ltf' | 'outcome';
export const SLOTS: Slot[] = ['htf', 'mtf', 'ltf', 'outcome'];
export const MAX_EDGE = 2560;
export const WEBP_QUALITY = 0.85;

export function fitWithin(width: number, height: number, max = MAX_EDGE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export function storagePath(userId: string, tradeId: string, slot: Slot, stamp = Date.now()) {
  return `${userId}/${tradeId}/${slot}-${stamp}.webp`;
}

/** Where a pasted image goes: the focused slot, else the hovered one, else the first empty. */
export function pasteTarget(
  focused: Slot | null,
  hovered: Slot | null,
  filled: Set<Slot>,
): Slot | null {
  if (focused) return focused;
  if (hovered) return hovered;
  return SLOTS.find((s) => !filled.has(s)) ?? null;
}

export function imageFromClipboard(data: DataTransfer | null): File | null {
  if (!data) return null;
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile();
  }
  const file = Array.from(data.files ?? []).find((f) => f.type.startsWith('image/'));
  return file ?? null;
}

export interface Compressed {
  blob: Blob;
  width: number;
  height: number;
}

/** Downscales to MAX_EDGE and re-encodes as WebP in the browser. */
export async function compressImage(file: Blob): Promise<Compressed> {
  const bitmap = await createImageBitmap(file);
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot process images.');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/webp', WEBP_QUALITY),
  );
  if (!blob) throw new Error('Could not encode the image.');
  return { blob, width, height };
}

export const SLOT_NAMES: Record<Slot, string> = {
  htf: 'HTF',
  mtf: 'MTF',
  ltf: 'LTF',
  outcome: 'Outcome',
};

/** The timeframes a chart slot can be set to. */
export const CHART_TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', 'D', 'W'];

export function slotLabel(slot: Slot, timeframe: string | null) {
  return timeframe ? `${SLOT_NAMES[slot]} · ${timeframe}` : SLOT_NAMES[slot];
}

/**
 * The MTF and LTF that follow an HTF one and two steps down the ladder (1h → 15m, 5m;
 * D → 4h, 1h). The LTF stops at 1m. Null when there is nothing lower or the HTF is unknown.
 */
export function lowerTimeframes(htf: string): { mtf: string; ltf: string } | null {
  const rank = CHART_TIMEFRAMES.indexOf(htf);
  if (rank < 1) return null;
  const mtf = CHART_TIMEFRAMES[rank - 1];
  return { mtf, ltf: CHART_TIMEFRAMES[rank - 2] ?? mtf };
}
