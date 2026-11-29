import { describe, expect, it } from 'vitest';
import { fitWithin, imageFromClipboard, pasteTarget, storagePath } from './image';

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
  it('names plan slots by the day timeframes', async () => {
    const { slotLabel } = await import('./image');
    const day = { htf_tf: '4h', mtf_tf: '1h', ltf_tf: '5m' };
    expect(['htf', 'mtf', 'ltf', 'outcome'].map((s) => slotLabel(s as never, day))).toEqual([
      'HTF · 4h',
      'MTF · 1h',
      'LTF · 5m',
      'Outcome',
    ]);
  });
});
