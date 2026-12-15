import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { EquityPoint } from '../../domain/reports';
import { formatDateTimePH } from '../../domain/time';
import { formatMoney } from '../../lib/format';
import { Button } from '../../ui/Button';
import { compact, niceTicks, padRange, panRange, zoomRange, type ViewRange } from './scale';

const HEIGHT = 240;
const PAD = { top: 12, right: 16, bottom: 28, left: 56 };
const ZOOM_STEP = 0.6;
/** After the wheel zooms fully out, the page scrolls only once the wheel has rested this long. */
const SCROLL_HOLD_MS = 600;

/** A reference line across the chart: one value, or one per curve point (index 0 = start). */
export interface ChartLine {
  key: string;
  label: string;
  color: string;
  values: number | number[];
}

export function EquityChart({
  points,
  start,
  label,
  lines = [],
}: {
  points: EquityPoint[];
  start: number;
  label: string;
  lines?: ChartLine[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; range: ViewRange } | null>(null);
  // When the wheel last zoomed (or was held at full zoom-out); null when the page may scroll.
  const wheelHeld = useRef<number | null>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);

  const series = useMemo(() => [{ index: 0, balance: start }, ...points], [points, start]);
  const n = series.length;
  const full = useMemo(() => ({ lo: 0, hi: n - 1 }), [n]);
  const [view, setView] = useState<ViewRange>(full);
  // A new curve (other period or account) starts zoomed out.
  const curveKey = `${start}:${n}:${points[0]?.tradeId}:${points[n - 2]?.tradeId}`;
  const [viewFor, setViewFor] = useState(curveKey);
  if (viewFor !== curveKey) {
    setViewFor(curveKey);
    setView(full);
  }
  const zoomed = view.lo > 0 || view.hi < n - 1;

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const span = view.hi - view.lo;

  /** The point index under a screen x, unclamped to the view. */
  const indexAt = (clientX: number) => {
    const rect = svg.current!.getBoundingClientRect();
    const rel = (clientX - rect.left - PAD.left) / plotW;
    return view.lo + rel * span;
  };

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY === 0) return;
      const out = e.deltaY > 0;
      if (out && !zoomed) {
        // Fully out: hold the page while the wheel keeps going, so zooming out doesn't run on
        // into scrolling. A fresh scroll after a short rest moves the page.
        const held = wheelHeld.current;
        if (held != null && e.timeStamp - held < SCROLL_HOLD_MS) {
          wheelHeld.current = e.timeStamp;
          e.preventDefault();
        } else {
          wheelHeld.current = null;
        }
        return;
      }
      e.preventDefault();
      wheelHeld.current = e.timeStamp;
      const anchor = Math.min(n - 1, Math.max(0, Math.round(indexAt(e.clientX))));
      setView((v) => zoomRange(v, n, out ? 1 / ZOOM_STEP : ZOOM_STEP, anchor));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  const at = (values: number | number[], i: number) =>
    typeof values === 'number' ? values : values[i];
  const visible = series.slice(view.lo, view.hi + 1);
  const values = [
    ...visible.map((p) => p.balance),
    ...lines.flatMap((l) => visible.map((_, j) => at(l.values, view.lo + j))),
  ];
  // With objective lines on, leave headroom so they don't sit on the chart's edges.
  // The range is exactly the padded one (ticks inside it), not rounded out to the next tick.
  const padded = lines.length > 0;
  const [lo, hi] = padRange(Math.min(...values), Math.max(...values), padded ? 0.1 : 0);
  const nice = niceTicks(lo, hi);
  const ticks = padded ? nice.filter((t) => t >= lo && t <= hi) : nice;
  const yMin = padded ? lo : nice[0];
  const yMax = padded ? hi : nice[nice.length - 1];
  const x = (i: number) => PAD.left + (span > 0 ? ((i - view.lo) / span) * plotW : plotW / 2);
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;

  const idx = visible.map((_, j) => view.lo + j);
  const line = idx
    .map((i, j) => `${j ? 'L' : 'M'}${x(i).toFixed(1)},${y(series[i].balance).toFixed(1)}`)
    .join('');
  const bottom = (PAD.top + plotH).toFixed(1);
  const area = `${line}L${x(view.hi).toFixed(1)},${bottom}L${x(view.lo).toFixed(1)},${bottom}Z`;
  const xTicks =
    span > 0 ? [...new Set([view.lo, view.lo + Math.round(span / 2), view.hi])] : [view.lo];

  /** A stepped path: each value holds until the next point changes it. */
  const linePath = (values: number | number[]) =>
    idx
      .map((i, j) => {
        const yy = y(at(values, i)).toFixed(1);
        if (!j) return `M${x(i).toFixed(1)},${yy}`;
        const prev = y(at(values, idx[j - 1])).toFixed(1);
        return `L${x(i).toFixed(1)},${prev}L${x(i).toFixed(1)},${yy}`;
      })
      .join('');

  function zoom(factor: number) {
    const anchor = active ?? Math.round((view.lo + view.hi) / 2);
    setView((v) => zoomRange(v, n, factor, anchor));
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === '+' || e.key === '=') return zoom(ZOOM_STEP);
    if (e.key === '-') return zoom(1 / ZOOM_STEP);
    if (e.key === '0') return setView(full);
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const step = e.key === 'ArrowRight' ? 1 : -1;
    const next = Math.min(n - 1, Math.max(0, (active ?? view.hi) + step));
    setActive(next);
    if (next < view.lo || next > view.hi) setView((v) => panRange(v, n, step));
  }

  function onPointerDown(e: PointerEvent<SVGSVGElement>) {
    if (!zoomed || e.button !== 0) return;
    drag.current = { x: e.clientX, range: view };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent) {
    const d = drag.current;
    if (d) {
      const delta = Math.round(((d.x - e.clientX) / plotW) * (d.range.hi - d.range.lo));
      setView(panRange(d.range, n, delta));
      setActive(null);
      return;
    }
    setActive(Math.min(view.hi, Math.max(view.lo, Math.round(indexAt(e.clientX)))));
  }

  const shown = active != null && active >= view.lo && active <= view.hi ? active : null;
  const hovered = shown != null ? series[shown] : null;
  const point = shown != null && shown > 0 ? points[shown - 1] : null;
  const last = series[n - 1];

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-end gap-1">
        <span className="mr-auto hidden text-xs text-muted sm:block">
          {zoomed
            ? `Trades ${Math.max(1, view.lo)}–${view.hi} of ${n - 1} · drag to pan`
            : 'Scroll or use + / − to zoom'}
        </span>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Zoom out"
          title="Zoom out"
          disabled={!zoomed}
          onClick={() => zoom(1 / ZOOM_STEP)}
        >
          −
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Zoom in"
          title="Zoom in"
          disabled={span <= Math.min(4, n - 1)}
          onClick={() => zoom(ZOOM_STEP)}
        >
          +
        </Button>
        <Button variant="ghost" size="sm" disabled={!zoomed} onClick={() => setView(full)}>
          Reset
        </Button>
      </div>
      <div ref={box} className="relative w-full">
        <svg
          ref={svg}
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={`${label}: from ${formatMoney(start)} to ${formatMoney(last.balance)} over ${points.length} trades. Use left and right arrows to read each trade, plus and minus to zoom.`}
          tabIndex={0}
          onKeyDown={onKey}
          onBlur={() => setActive(null)}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onPointerLeave={() => !drag.current && setActive(null)}
          className={`block touch-pan-y outline-none select-none focus-visible:outline-2 focus-visible:outline-accent ${zoomed ? 'cursor-grab active:cursor-grabbing' : ''}`}
        >
          <defs>
            <clipPath id="equity-plot">
              <rect x={PAD.left} y={PAD.top} width={plotW} height={plotH} />
            </clipPath>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(t)}
                y2={y(t)}
                stroke="var(--color-border)"
                strokeWidth={1}
              />
              <text
                x={PAD.left - 8}
                y={y(t)}
                dy="0.32em"
                textAnchor="end"
                className="fill-muted text-[11px] num"
              >
                {compact(t)}
              </text>
            </g>
          ))}
          {xTicks.map((i) => (
            <text
              key={i}
              x={x(i)}
              y={HEIGHT - 8}
              textAnchor={i === view.lo ? 'start' : i === view.hi ? 'end' : 'middle'}
              className="fill-muted text-[11px] num"
            >
              {i === 0 ? 'Start' : `Trade ${i}`}
            </text>
          ))}
          <g clipPath="url(#equity-plot)">
            <path d={area} fill="var(--color-accent)" fillOpacity={0.1} />
            {lines.map((l) => (
              <path
                key={l.key}
                d={linePath(l.values)}
                fill="none"
                stroke={l.color}
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
            ))}
            <path
              d={line}
              fill="none"
              stroke="var(--color-accent)"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </g>
          {hovered == null && view.hi === n - 1 && (
            <circle
              cx={x(n - 1)}
              cy={y(last.balance)}
              r={4}
              fill="var(--color-accent)"
              stroke="var(--color-surface)"
              strokeWidth={2}
            />
          )}
          {hovered && (
            <>
              <line
                x1={x(shown!)}
                x2={x(shown!)}
                y1={PAD.top}
                y2={PAD.top + plotH}
                stroke="var(--color-muted)"
                strokeWidth={1}
              />
              <circle
                cx={x(shown!)}
                cy={y(hovered.balance)}
                r={4}
                fill="var(--color-accent)"
                stroke="var(--color-surface)"
                strokeWidth={2}
              />
            </>
          )}
        </svg>
        {hovered && (
          <div
            className="pointer-events-none absolute top-2 z-10 rounded-md border border-border bg-surface-raised px-3 py-2 text-xs shadow-lg"
            style={{ left: Math.min(Math.max(x(shown!) + 12, 0), width - 200), width: 188 }}
          >
            <p className="text-muted">
              {point ? `Trade ${point.index} · ${formatDateTimePH(point.at)}` : 'Starting balance'}
            </p>
            <p className="mt-0.5 font-semibold text-text num">{formatMoney(hovered.balance)}</p>
            {point && (
              <p className="text-muted num">
                {point.pnl >= 0 ? '+' : '−'}
                {formatMoney(Math.abs(point.pnl))} this trade
              </p>
            )}
            {lines.map((l) => (
              <p key={l.key} className="flex items-center gap-1.5 text-muted num">
                <span aria-hidden className="h-0.5 w-3" style={{ background: l.color }} />
                {l.label} {formatMoney(at(l.values, shown!))}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
