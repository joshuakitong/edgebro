import { useId } from 'react';
import type { Direction } from '../../domain/trade';
import { Input } from '../../ui/fields';
import { levelDistText, levelPriceText, switchUnit, type DistUnit, type Level } from './tradeDraft';

export function LevelInput({
  kind,
  level,
  onChange,
  entry,
  direction,
  symbol,
  onUnitChange,
}: {
  kind: 'sl' | 'tp';
  level: Level;
  onChange: (l: Level) => void;
  entry: number | null;
  direction: Direction | null;
  symbol: string;
  onUnitChange: (u: DistUnit) => void;
}) {
  const id = useId();
  const name = kind === 'sl' ? 'SL' : 'TP';
  const other: DistUnit = level.unit === '$' ? 'pips' : '$';

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-price`} className="text-xs font-medium text-muted">
        {name}
      </label>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <Input
          id={`${id}-price`}
          inputMode="decimal"
          placeholder="Price"
          className="num"
          value={levelPriceText(level, kind, entry, direction, symbol)}
          onChange={(e) => onChange({ ...level, price: e.target.value, dist: '', source: 'price' })}
        />
        <span className="text-xs text-muted">or</span>
        <div className="relative">
          <Input
            aria-label={`${name} distance in ${level.unit === '$' ? 'dollars' : 'pips'}`}
            inputMode="decimal"
            placeholder="Distance"
            className="pr-12 num"
            value={levelDistText(level, entry, symbol)}
            onChange={(e) =>
              onChange({ ...level, dist: e.target.value, price: '', source: 'dist' })
            }
          />
          <button
            type="button"
            onClick={() => {
              onChange(switchUnit(level, other, symbol));
              onUnitChange(other);
            }}
            title={`Switch to ${other}`}
            className="absolute inset-y-1 right-1 rounded-md px-2 text-xs text-muted hover:bg-surface-raised hover:text-text"
          >
            {level.unit}
          </button>
        </div>
      </div>
    </div>
  );
}
