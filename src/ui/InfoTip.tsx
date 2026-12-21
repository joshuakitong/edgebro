import { useId, useRef, useState } from 'react';
import { cn } from './cn';

const TIP_WIDTH = 240;

/**
 * A small "i" beside a label that explains it. Shows on hover or focus (a tap on a phone), and
 * opens towards the side with room so it stays on screen.
 */
export function InfoTip({ text, label }: { text: string; label: string }) {
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);

  function show() {
    const rect = ref.current?.getBoundingClientRect();
    if (rect) setAlignRight(rect.left + TIP_WIDTH > window.innerWidth - 8);
    setOpen(true);
  }

  return (
    <span
      ref={ref}
      className="relative inline-flex align-middle"
      onMouseEnter={show}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={`About ${label}`}
        aria-describedby={open ? id : undefined}
        onFocus={show}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        className="grid size-4 place-items-center rounded-full text-muted/70 hover:text-text focus-visible:text-text"
      >
        <svg
          viewBox="0 0 16 16"
          aria-hidden
          className="size-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
        >
          <circle cx="8" cy="8" r="6.5" />
          <path d="M8 7.25v4" />
          <circle cx="8" cy="4.75" r="0.5" fill="currentColor" />
        </svg>
      </button>
      {open && (
        <span
          id={id}
          role="tooltip"
          style={{ width: TIP_WIDTH }}
          className={cn(
            'absolute top-full z-20 mt-1.5 rounded-lg border border-border bg-surface-raised px-3 py-2 text-left text-xs leading-relaxed font-normal whitespace-normal text-text shadow-lg',
            alignRight ? 'right-0' : 'left-0',
          )}
        >
          {text}
        </span>
      )}
    </span>
  );
}
