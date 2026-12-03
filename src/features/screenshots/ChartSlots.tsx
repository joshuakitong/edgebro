import { useRef, useState, type DragEvent } from 'react';
import { cn } from '../../ui/cn';
import { Select } from '../../ui/fields';
import { Spinner } from '../../ui/Spinner';
import { Section } from '../trades/TradeForm';
import { ChartViewer } from './ChartViewer';
import { CHART_TIMEFRAMES, SLOT_NAMES, SLOTS, type Slot } from './image';
import type { Charts } from './useCharts';

export function ChartSection({
  charts,
  slots,
  title,
}: {
  charts: Charts;
  slots: Slot[];
  title: string;
}) {
  const isOutcome = slots.includes('outcome');
  const filled = SLOTS.filter((s) => charts.bySlot.get(s)?.url);

  return (
    <Section
      title={title}
      aside={<span className="hidden text-xs text-muted sm:block">Click a slot, then Ctrl+V</span>}
    >
      {isOutcome && (
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted">Outcome timeframe</span>
          <Select
            aria-label="Outcome timeframe"
            className="h-8 w-20"
            value={charts.timeframeFor('outcome')}
            onChange={(e) => charts.setTimeframe('outcome', e.target.value)}
          >
            {CHART_TIMEFRAMES.map((tf) => (
              <option key={tf}>{tf}</option>
            ))}
          </Select>
        </div>
      )}
      <div className={cn('grid gap-2', !isOutcome && 'grid-cols-3')}>
        {slots.map((slot) => (
          <SlotTile key={slot} slot={slot} charts={charts} wide={slot === 'outcome'} />
        ))}
      </div>
      {charts.error && slots.includes(charts.error.slot) && (
        <p className="text-sm text-loss">{charts.error.message}</p>
      )}
      {charts.viewing && slots.includes(charts.viewing) && (
        <ChartViewer
          shots={filled.map((s) => ({
            slot: s,
            label: charts.label(s),
            url: charts.bySlot.get(s)!.url!,
          }))}
          start={charts.viewing}
          onClose={() => charts.setViewing(null)}
        />
      )}
    </Section>
  );
}

function SlotTile({ slot, charts, wide }: { slot: Slot; charts: Charts; wide: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const shot = charts.bySlot.get(slot);
  const label = charts.label(slot);
  const busy = charts.busy === slot;
  const focused = charts.focused === slot;

  function drop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    const file = Array.from(e.dataTransfer.files).find((f) => f.type.startsWith('image/'));
    if (file) void charts.put(slot, file);
  }

  return (
    <div
      className="group flex min-w-0 flex-col gap-1"
      onMouseEnter={() => charts.setHovered(slot)}
      onMouseLeave={() => charts.setHovered(null)}
    >
      <div className="flex items-center justify-between gap-1">
        {wide ? (
          <span className="truncate text-xs text-muted">{label}</span>
        ) : (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="text-xs text-muted">{SLOT_NAMES[slot]}</span>
            <Select
              aria-label={`${SLOT_NAMES[slot]} timeframe`}
              className="h-7 w-16 px-2 pr-6 text-xs"
              value={charts.timeframeFor(slot)}
              onChange={(e) => charts.setTimeframe(slot, e.target.value)}
            >
              {CHART_TIMEFRAMES.map((tf) => (
                <option key={tf}>{tf}</option>
              ))}
            </Select>
          </div>
        )}
        {shot && (
          <div className="flex shrink-0 gap-0.5 sm:hidden sm:group-focus-within:flex sm:group-hover:flex">
            <button
              type="button"
              aria-label={`Replace ${label} chart`}
              title="Replace"
              className="grid size-6 place-items-center rounded text-muted hover:bg-surface-raised hover:text-text"
              onClick={() => input.current?.click()}
            >
              <ReplaceIcon />
            </button>
            <button
              type="button"
              aria-label={`Remove ${label} chart`}
              title="Remove"
              className="grid size-6 place-items-center rounded text-muted hover:bg-surface-raised hover:text-loss"
              onClick={() => {
                if (window.confirm('Remove this chart?')) void charts.remove(slot);
              }}
            >
              <TrashIcon />
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        aria-label={shot ? `Open ${label} chart` : `Add ${label} chart`}
        onFocus={() => charts.setFocused(slot)}
        onBlur={() => charts.setFocused(null)}
        onClick={() => (shot?.url ? charts.setViewing(slot) : input.current?.click())}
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
          if (f) void charts.put(slot, f);
          e.target.value = '';
        }}
      />
    </div>
  );
}

const iconProps = {
  width: 14,
  height: 14,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

/** Two arrows in a circle: swap the chart for another image. */
function ReplaceIcon() {
  return (
    <svg {...iconProps}>
      <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
      <path d="M3 21v-5h5" />
      <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="M19 6l-1 14H6L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}
