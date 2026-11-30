import { useEffect, useRef, useState, type DragEvent } from 'react';
import {
  useDeleteScreenshot,
  useScreenshots,
  useSetScreenshotTimeframe,
  useUploadScreenshot,
  type Screenshot,
} from '../../data/screenshots';
import type { TradingDay } from '../../data/types';
import { cn } from '../../ui/cn';
import { Select } from '../../ui/fields';
import { Spinner } from '../../ui/Spinner';
import { Section } from '../trades/TradeForm';
import { ChartViewer } from './ChartViewer';
import { imageFromClipboard, pasteTarget, slotLabel, SLOTS, type Slot } from './image';

const TIMEFRAMES = ['1m', '5m', '15m', '30m', '1h', '4h', 'D', 'W'];

export function ChartSlots({ tradeId, day }: { tradeId: string | null; day: TradingDay }) {
  if (!tradeId) {
    return (
      <Section title="Charts">
        <p className="text-muted">
          Add the trade first, then paste or drop your HTF, MTF, LTF and outcome charts here.
        </p>
      </Section>
    );
  }
  return <Slots tradeId={tradeId} day={day} />;
}

function Slots({ tradeId, day }: { tradeId: string; day: TradingDay }) {
  const shots = useScreenshots(tradeId);
  const upload = useUploadScreenshot(tradeId);
  const setTf = useSetScreenshotTimeframe(tradeId);
  const [focused, setFocused] = useState<Slot | null>(null);
  const [hovered, setHovered] = useState<Slot | null>(null);
  const [busy, setBusy] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<Slot | null>(null);
  const [outcomeTf, setOutcomeTf] = useState('15m');
  const bySlot = new Map((shots.data ?? []).map((s) => [s.slot, s]));
  const state = useRef({ focused, hovered, bySlot });
  useEffect(() => {
    state.current = { focused, hovered, bySlot };
  });

  async function put(slot: Slot, file: Blob) {
    setError(null);
    setBusy(slot);
    try {
      const existing = state.current.bySlot.get(slot);
      const timeframe =
        slot === 'outcome' ? (existing?.timeframe ?? outcomeTf) : day[`${slot}_tf` as const];
      await upload.mutateAsync({ slot, file, timeframe, replacing: existing?.storage_path });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }
  const putRef = useRef(put);
  useEffect(() => {
    putRef.current = put;
  });

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, [contenteditable="true"]')) return;
      const file = imageFromClipboard(e.clipboardData);
      if (!file) return;
      const { focused, hovered, bySlot } = state.current;
      const slot = pasteTarget(focused, hovered, new Set(bySlot.keys()));
      if (!slot) return;
      e.preventDefault();
      void putRef.current(slot, file);
    }
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);

  const filled = SLOTS.filter((s) => bySlot.get(s)?.url);

  return (
    <Section
      title="Charts"
      aside={
        <span className="hidden text-xs text-muted sm:block">Click a slot, then Ctrl/⌘+V</span>
      }
    >
      <div className="grid grid-cols-3 gap-2">
        {(['htf', 'mtf', 'ltf'] as const).map((slot) => (
          <SlotTile
            key={slot}
            slot={slot}
            label={slotLabel(slot, day)}
            shot={bySlot.get(slot)}
            busy={busy === slot}
            focused={focused === slot}
            onFocus={setFocused}
            onHover={setHovered}
            onFile={(f) => void put(slot, f)}
            onOpen={() => setViewing(slot)}
            tradeId={tradeId}
          />
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted">Outcome timeframe</span>
          <Select
            aria-label="Outcome timeframe"
            className="h-8 w-20"
            value={bySlot.get('outcome')?.timeframe ?? outcomeTf}
            onChange={(e) => {
              const shot = bySlot.get('outcome');
              if (shot) setTf.mutate({ id: shot.id, timeframe: e.target.value });
              else setOutcomeTf(e.target.value);
            }}
          >
            {TIMEFRAMES.map((tf) => (
              <option key={tf}>{tf}</option>
            ))}
          </Select>
        </div>
        <SlotTile
          slot="outcome"
          label={`Outcome · ${bySlot.get('outcome')?.timeframe ?? outcomeTf}`}
          shot={bySlot.get('outcome')}
          busy={busy === 'outcome'}
          focused={focused === 'outcome'}
          onFocus={setFocused}
          onHover={setHovered}
          onFile={(f) => void put('outcome', f)}
          onOpen={() => setViewing('outcome')}
          tradeId={tradeId}
          wide
        />
      </div>
      {error && <p className="text-sm text-loss">{error}</p>}
      {viewing && (
        <ChartViewer
          shots={filled.map((s) => ({
            slot: s,
            label:
              s === 'outcome' ? `Outcome · ${bySlot.get(s)?.timeframe ?? ''}` : slotLabel(s, day),
            url: bySlot.get(s)!.url!,
          }))}
          start={viewing}
          onClose={() => setViewing(null)}
        />
      )}
    </Section>
  );
}

function SlotTile({
  slot,
  label,
  shot,
  busy,
  focused,
  onFocus,
  onHover,
  onFile,
  onOpen,
  tradeId,
  wide = false,
}: {
  slot: Slot;
  label: string;
  shot: Screenshot | undefined;
  busy: boolean;
  focused: boolean;
  onFocus: (s: Slot | null) => void;
  onHover: (s: Slot | null) => void;
  onFile: (f: File) => void;
  onOpen: () => void;
  tradeId: string;
  wide?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const remove = useDeleteScreenshot(tradeId);
  const [over, setOver] = useState(false);

  function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (file) onFile(file);
  }

  return (
    <div
      className="group flex min-w-0 flex-col gap-1"
      onMouseEnter={() => onHover(slot)}
      onMouseLeave={() => onHover(null)}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-xs text-muted">{label}</span>
        {shot && (
          <div className="flex shrink-0 gap-0.5 sm:hidden sm:group-focus-within:flex sm:group-hover:flex">
            <button
              type="button"
              className="rounded px-1 text-xs text-muted hover:text-text"
              onClick={() => input.current?.click()}
            >
              Replace
            </button>
            <button
              type="button"
              className="rounded px-1 text-xs text-muted hover:text-loss"
              onClick={() => {
                if (window.confirm('Remove this chart?')) remove.mutate(shot);
              }}
            >
              Remove
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        aria-label={shot ? `Open ${label} chart` : `Add ${label} chart`}
        onFocus={() => onFocus(slot)}
        onBlur={() => onFocus(null)}
        onClick={() => (shot?.url ? onOpen() : input.current?.click())}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={cn(
          'relative grid place-items-center overflow-hidden rounded-lg border border-dashed border-border bg-bg text-xs text-muted transition-colors hover:border-muted',
          wide ? 'aspect-[21/9]' : 'aspect-[4/3]',
          shot?.url && 'border-solid',
          (focused || over) && 'border-accent text-accent',
        )}
      >
        {busy ? (
          <Spinner label="Uploading" />
        ) : shot?.url ? (
          <img src={shot.url} alt={`${label} chart`} className="size-full object-cover" />
        ) : (
          <span className="px-2 text-center">
            {focused ? 'Paste now' : over ? 'Drop to add' : 'Paste, drop or click'}
          </span>
        )}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}
