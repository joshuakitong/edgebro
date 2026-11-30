import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { EquityPoint } from '../../domain/reports';
import { formatDateTimePH } from '../../domain/time';
import { formatMoney } from '../../lib/format';
import { compact, niceTicks } from './scale';

const HEIGHT = 240;
const PAD = { top: 12, right: 16, bottom: 28, left: 56 };

export function EquityChart({
  points,
  start,
  label,
}: {
  points: EquityPoint[];
  start: number;
  label: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.max(280, entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const series = useMemo(() => [{ index: 0, balance: start }, ...points], [points, start]);
  const values = series.map((p) => p.balance);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  const plotW = width - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) =>
    PAD.left + (series.length > 1 ? (i / (series.length - 1)) * plotW : plotW / 2);
  const y = (v: number) => PAD.top + (1 - (v - yMin) / (yMax - yMin || 1)) * plotH;

  const line = series
    .map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.balance).toFixed(1)}`)
    .join('');
  const area = `${line}L${x(series.length - 1).toFixed(1)},${(PAD.top + plotH).toFixed(1)}L${x(0).toFixed(1)},${(PAD.top + plotH).toFixed(1)}Z`;
  const xTicks =
    series.length > 1
      ? [...new Set([0, Math.round((series.length - 1) / 2), series.length - 1])]
      : [0];

  function nearest(clientX: number) {
    const rect = box.current!.getBoundingClientRect();
    const rel = clientX - rect.left - PAD.left;
    const i = Math.round((rel / plotW) * (series.length - 1));
    return Math.min(series.length - 1, Math.max(0, i));
  }

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    setActive((a) => {
      const cur = a ?? series.length - 1;
      return Math.min(series.length - 1, Math.max(0, cur + (e.key === 'ArrowRight' ? 1 : -1)));
    });
  }

  const hovered = active != null ? series[active] : null;
  const point = active != null && active > 0 ? points[active - 1] : null;
  const last = series[series.length - 1];

  return (
    <div ref={box} className="relative w-full">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={`${label}: from ${formatMoney(start)} to ${formatMoney(last.balance)} over ${points.length} trades. Use left and right arrows to read each trade.`}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
        onPointerMove={(e: PointerEvent) => setActive(nearest(e.clientX))}
        onPointerLeave={() => setActive(null)}
        className="block touch-pan-y outline-none focus-visible:outline-2 focus-visible:outline-accent"
      >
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
            textAnchor={i === 0 ? 'start' : i === series.length - 1 ? 'end' : 'middle'}
            className="fill-muted text-[11px] num"
          >
            {i === 0 ? 'Start' : `Trade ${i}`}
          </text>
        ))}
        <path d={area} fill="var(--color-accent)" fillOpacity={0.1} />
        <path
          d={line}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {active == null && (
          <circle
            cx={x(series.length - 1)}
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
              x1={x(active!)}
              x2={x(active!)}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke="var(--color-muted)"
              strokeWidth={1}
            />
            <circle
              cx={x(active!)}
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
          style={{ left: Math.min(Math.max(x(active!) + 12, 0), width - 180), width: 168 }}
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
        </div>
      )}
    </div>
  );
}
