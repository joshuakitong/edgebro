import { useEffect, useRef, useState } from 'react';
import type { Slot } from './image';

export interface ViewerShot {
  slot: Slot;
  label: string;
  url: string;
}

export function ChartViewer({
  shots,
  start,
  onClose,
}: {
  shots: ViewerShot[];
  start: Slot;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      shots.findIndex((s) => s.slot === start),
    ),
  );
  const shot = shots[index];

  useEffect(() => {
    ref.current?.showModal?.();
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') setIndex((i) => (i + 1) % shots.length);
      if (e.key === 'ArrowLeft') setIndex((i) => (i - 1 + shots.length) % shots.length);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shots.length]);

  if (!shot) return null;

  return (
    <dialog
      ref={ref}
      aria-label="Chart viewer"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-0 h-svh max-h-none w-screen max-w-none bg-bg/95 p-0 text-text backdrop:bg-bg/80"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm font-medium">
            {shot.label}
            <span className="ml-2 text-xs text-muted">
              {index + 1} / {shots.length} · ← → to move, Esc to close
            </span>
          </span>
          <button
            type="button"
            aria-label="Close viewer"
            onClick={onClose}
            className="rounded-md px-2 text-xl leading-none text-muted hover:text-text"
          >
            ×
          </button>
        </div>
        <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-4">
          <img
            src={shot.url}
            alt={`${shot.label} chart`}
            className="max-h-full max-w-full object-contain"
          />
          {shots.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous chart"
                onClick={() => setIndex((i) => (i - 1 + shots.length) % shots.length)}
                className="absolute top-1/2 left-2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-surface/80 text-lg hover:bg-surface-raised"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Next chart"
                onClick={() => setIndex((i) => (i + 1) % shots.length)}
                className="absolute top-1/2 right-2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-surface/80 text-lg hover:bg-surface-raised"
              >
                ›
              </button>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
