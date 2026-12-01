import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import {
  deleteScreenshot,
  setScreenshotTimeframe,
  uploadScreenshot,
  useScreenshots,
  type Screenshot,
} from '../../data/screenshots';
import type { TradingDay } from '../../data/types';
import { imageFromClipboard, pasteTarget, slotLabel, type Slot } from './image';

export const PLAN_SLOTS: Slot[] = ['htf', 'mtf', 'ltf'];
export const OUTCOME_SLOTS: Slot[] = ['outcome'];

/** A chart picked before the trade exists; it uploads once the trade is saved. */
interface Staged {
  file: Blob;
  url: string;
  timeframe: string | null;
}

interface SlotView {
  url: string | null;
  timeframe: string | null;
  saved?: Screenshot;
}

/**
 * One controller for all four slots, so a single paste listener serves both the pre-trade and
 * post-trade chart sections. Without a trade id, charts are held in the browser until `flush`.
 */
export function useCharts(
  tradeId: string | null,
  day: TradingDay,
  outcomeTf: string,
  onOutcomeTf: (tf: string) => void,
) {
  const qc = useQueryClient();
  const shots = useScreenshots(tradeId ?? undefined);
  const [staged, setStaged] = useState<Map<Slot, Staged>>(new Map());
  const [focused, setFocused] = useState<Slot | null>(null);
  const [hovered, setHovered] = useState<Slot | null>(null);
  const [busy, setBusy] = useState<Slot | null>(null);
  const [error, setError] = useState<{ slot: Slot; message: string } | null>(null);
  const [viewing, setViewing] = useState<Slot | null>(null);

  const bySlot = new Map<Slot, SlotView>();
  for (const s of shots.data ?? [])
    bySlot.set(s.slot, { url: s.url, timeframe: s.timeframe, saved: s });
  for (const [slot, s] of staged) bySlot.set(slot, { url: s.url, timeframe: s.timeframe });

  // The outcome timeframe is a trade field (saved with the trade); plan slots follow the day.
  const timeframeFor = (slot: Slot) =>
    slot === 'outcome' ? outcomeTf : day[`${slot}_tf` as const];

  const refresh = () => qc.invalidateQueries({ queryKey: ['screenshots', tradeId] });

  async function put(slot: Slot, file: Blob) {
    setError(null);
    if (!tradeId) {
      setStaged((m) => {
        const next = new Map(m);
        const old = next.get(slot);
        if (old) URL.revokeObjectURL(old.url);
        next.set(slot, { file, url: URL.createObjectURL(file), timeframe: timeframeFor(slot) });
        return next;
      });
      return;
    }
    setBusy(slot);
    try {
      const existing = bySlot.get(slot)?.saved;
      await uploadScreenshot(tradeId, {
        slot,
        file,
        timeframe: timeframeFor(slot),
        replacing: existing?.storage_path,
      });
      await refresh();
    } catch (e) {
      setError({ slot, message: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  async function remove(slot: Slot) {
    const saved = bySlot.get(slot)?.saved;
    if (saved) {
      await deleteScreenshot(saved);
      await refresh();
      return;
    }
    setStaged((m) => {
      const next = new Map(m);
      const old = next.get(slot);
      if (old) URL.revokeObjectURL(old.url);
      next.delete(slot);
      return next;
    });
  }

  /** Uploads the charts picked before the trade existed. */
  async function flush(newTradeId: string) {
    for (const [slot, s] of staged) {
      await uploadScreenshot(newTradeId, { slot, file: s.file, timeframe: timeframeFor(slot) });
    }
  }

  /** After the trade is saved, the outcome chart's own record follows the trade's timeframe. */
  async function syncOutcomeTf() {
    const saved = bySlot.get('outcome')?.saved;
    if (!saved || saved.timeframe === outcomeTf) return;
    await setScreenshotTimeframe(saved.id, outcomeTf);
    await refresh();
  }

  // The paste listener and unmount cleanup read the latest state through a ref.
  const latest = useRef({ focused, hovered, bySlot, put, staged });
  useEffect(() => {
    latest.current = { focused, hovered, bySlot, put, staged };
  });

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      const file = imageFromClipboard(e.clipboardData);
      if (!file) return;
      const { focused, hovered, bySlot, put } = latest.current;
      const slot = pasteTarget(focused, hovered, new Set(bySlot.keys()));
      if (!slot) return;
      e.preventDefault();
      void put(slot, file);
    }
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('paste', onPaste);
      for (const s of latest.current.staged.values()) URL.revokeObjectURL(s.url);
    };
  }, []);

  const label = (slot: Slot) =>
    slot === 'outcome' ? `Outcome · ${timeframeFor('outcome')}` : slotLabel(slot, day);

  return {
    bySlot,
    busy,
    error,
    focused,
    viewing,
    staged: staged.size,
    label,
    put,
    remove,
    flush,
    setFocused,
    setHovered,
    setViewing,
    setOutcomeTf: onOutcomeTf,
    syncOutcomeTf,
    timeframeFor,
  };
}

export type Charts = ReturnType<typeof useCharts>;
