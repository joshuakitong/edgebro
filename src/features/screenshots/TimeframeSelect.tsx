import { useState } from 'react';
import { cn } from '../../ui/cn';
import { Input, Select } from '../../ui/fields';
import { CHART_TIMEFRAMES } from './image';

const OTHER = '__other__';

/**
 * The chart timeframes plus "Others", which opens a small text box for any other timeframe.
 * A saved value outside the list (such as an old 30m) opens in that box.
 */
export function TimeframeSelect({
  value,
  onChange,
  label,
  allowEmpty = false,
  className,
  inputClassName,
}: {
  value: string;
  onChange: (tf: string) => void;
  label: string;
  /** Adds a "-" option for no timeframe. */
  allowEmpty?: boolean;
  className?: string;
  inputClassName?: string;
}) {
  const [picked, setPicked] = useState(false);
  const listed = CHART_TIMEFRAMES.includes(value) || (allowEmpty && value === '');
  const other = !listed && (picked || value !== '');

  return (
    <div className="flex items-center gap-1">
      <Select
        aria-label={label}
        className={className}
        value={other ? OTHER : value}
        onChange={(e) => {
          const next = e.target.value;
          setPicked(next === OTHER);
          onChange(next === OTHER ? '' : next);
        }}
      >
        {allowEmpty && <option value="">-</option>}
        {CHART_TIMEFRAMES.map((tf) => (
          <option key={tf}>{tf}</option>
        ))}
        <option value={OTHER}>Others</option>
      </Select>
      {other && (
        <Input
          aria-label={`${label} (other)`}
          placeholder="e.g. 2h"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={cn('w-16', inputClassName)}
          autoFocus={picked}
        />
      )}
    </div>
  );
}
