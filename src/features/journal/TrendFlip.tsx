import { tagsOfKind, useTags } from '../../data/tags';
import type { TradingDay, TradingDayPatch } from '../../data/types';
import { Checkbox, Select } from '../../ui/fields';
import { TimeframeSelect } from '../screenshots/TimeframeSelect';
import { BiasPicker } from './BiasPicker';
import { FLIP_DEFAULT_KZ, type BiasRow, type TfKey } from './dayDraft';

/** "Trend flipped": from the picked killzone on, trades are checked against a second bias set. */
export function TrendFlip({
  merged,
  rows,
  onFlipped,
  set,
  setTimeframe,
}: {
  merged: TradingDay;
  rows: readonly BiasRow[];
  onFlipped: (on: boolean) => void;
  set: <K extends keyof TradingDayPatch>(key: K, value: TradingDayPatch[K]) => void;
  setTimeframe: (key: TfKey, tf: string) => void;
}) {
  const tags = useTags();
  const killzones = tagsOfKind(tags.data, 'killzone')
    .slice()
    .sort((a, b) => a.sort - b.sort)
    .map((t) => t.label);
  if (merged.flip_killzone && !killzones.includes(merged.flip_killzone))
    killzones.push(merged.flip_killzone);
  // The flip starts at NY open (else the first killzone) until another one is picked.
  const defaultKz = killzones.includes(FLIP_DEFAULT_KZ) ? FLIP_DEFAULT_KZ : (killzones[0] ?? null);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Checkbox
          label="Trend flipped"
          checked={merged.trend_flipped}
          onChange={(e) => {
            onFlipped(e.target.checked);
            if (e.target.checked && !merged.flip_killzone) set('flip_killzone', defaultKz);
          }}
        />
        {merged.trend_flipped && (
          <Select
            aria-label="Flipped from"
            className="w-44"
            value={merged.flip_killzone ?? defaultKz ?? ''}
            onChange={(e) => set('flip_killzone', e.target.value || null)}
          >
            {killzones.map((k) => (
              <option key={k} value={k}>
                From {k}
              </option>
            ))}
          </Select>
        )}
      </div>
      {merged.trend_flipped && (
        <div className="flex flex-col gap-4 border-l-2 border-border pl-4">
          {rows.map((r) => (
            <div key={r.name} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex items-center gap-2 sm:min-w-36">
                <span className="w-9 text-xs font-medium text-muted">{r.name}</span>
                <TimeframeSelect
                  label={`Flipped ${r.name} timeframe`}
                  value={merged[r.flipTfKey] || merged[r.tfKey]}
                  onChange={(tf) => setTimeframe(r.flipTfKey, tf)}
                  className="h-8 w-24"
                  inputClassName="h-8"
                />
              </div>
              <BiasPicker
                label={`Flipped ${r.name} bias`}
                value={merged[r.flipKey]}
                onChange={(b) => set(r.flipKey, b)}
              />
            </div>
          ))}
          <p className="text-xs text-muted">
            Trades from {merged.flip_killzone ?? defaultKz} on are checked against these biases.
          </p>
        </div>
      )}
    </div>
  );
}
