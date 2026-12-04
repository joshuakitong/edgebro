import { describe, expect, it } from 'vitest';
import {
  CHART_TIMEFRAMES,
  fitWithin,
  imageFromClipboard,
  lowerTimeframes,
  pasteTarget,
  storagePath,
} from './image';

describe('image helpers', () => {
  it('downscales only images larger than the max edge, keeping aspect ratio', () => {
    expect(fitWithin(3840, 2160)).toEqual({ width: 2560, height: 1440 });
    expect(fitWithin(1200, 3000)).toEqual({ width: 1024, height: 2560 });
    expect(fitWithin(1920, 1080)).toEqual({ width: 1920, height: 1080 });
  });

  it('builds paths inside the user folder', () => {
    expect(storagePath('u1', 't1', 'htf', 123)).toBe('u1/t1/htf-123.webp');
  });

  it('pastes into the focused slot, then the hovered one, then the first empty', () => {
    const filled = new Set(['htf', 'mtf'] as const);
    expect(pasteTarget('outcome', 'ltf', new Set(filled))).toBe('outcome');
    expect(pasteTarget(null, 'htf', new Set(filled))).toBe('htf');
    expect(pasteTarget(null, null, new Set(filled))).toBe('ltf');
    expect(pasteTarget(null, null, new Set(['htf', 'mtf', 'ltf', 'outcome'] as const))).toBeNull();
  });

  it('finds an image in clipboard data and ignores text', () => {
    const png = new File(['x'], 'chart.png', { type: 'image/png' });
    const withImage = {
      items: [
        { kind: 'string', type: 'text/plain', getAsFile: () => null },
        { kind: 'file', type: 'image/png', getAsFile: () => png },
      ],
      files: [],
    } as unknown as DataTransfer;
    expect(imageFromClipboard(withImage)).toBe(png);
    expect(imageFromClipboard({ items: [], files: [] } as unknown as DataTransfer)).toBeNull();
    expect(imageFromClipboard(null)).toBeNull();
  });
});

describe('slotLabel', () => {
  it('names a slot with its timeframe', async () => {
    const { slotLabel } = await import('./image');
    expect(slotLabel('htf', '4h')).toBe('HTF · 4h');
    expect(slotLabel('outcome', '15m')).toBe('Outcome · 15m');
    expect(slotLabel('ltf', null)).toBe('LTF');
  });
});

describe('lowerTimeframes', () => {
  it('steps the MTF and LTF down from the HTF', () => {
    expect(lowerTimeframes('1h')).toEqual({ mtf: '15m', ltf: '5m' });
    expect(lowerTimeframes('D')).toEqual({ mtf: '4h', ltf: '1h' });
    expect(lowerTimeframes('4h')).toEqual({ mtf: '1h', ltf: '15m' });
    expect(lowerTimeframes('W')).toEqual({ mtf: 'D', ltf: '4h' });
    expect(lowerTimeframes('30m')).toBeNull();
  });

  it('stops at 1m', () => {
    expect(lowerTimeframes('5m')).toEqual({ mtf: '1m', ltf: '1m' });
    expect(lowerTimeframes('1m')).toBeNull();
    expect(lowerTimeframes('2h')).toBeNull();
  });
});

describe('CHART_TIMEFRAMES', () => {
  it('has no 30m', () => {
    expect(CHART_TIMEFRAMES).toEqual(['1m', '5m', '15m', '1h', '4h', 'D', 'W']);
  });
});
