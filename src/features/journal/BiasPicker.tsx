import { BIASES, type Bias } from '../../domain/trade';
import { Chip } from '../../ui/Chip';
import { BIAS_ICON, BIAS_TONE } from './bias';

export function BiasPicker({
  value,
  onChange,
  label,
  options = Object.keys(BIASES) as Bias[],
}: {
  options?: Bias[];
  value: Bias | null;
  onChange: (b: Bias | null) => void;
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((b) => (
        <Chip
          key={b}
          tone={BIAS_TONE[b]}
          selected={value === b}
          onClick={() => onChange(value === b ? null : b)}
        >
          <span aria-hidden className="mr-1.5 text-[10px]">
            {BIAS_ICON[b]}
          </span>
          {BIASES[b]}
        </Chip>
      ))}
    </div>
  );
}

export function BiasBadge({ bias, tf }: { bias: Bias | null; tf: string }) {
  const tone = bias === 'bullish' ? 'text-profit' : bias === 'bearish' ? 'text-loss' : 'text-muted';
  return (
    <span className="inline-flex items-center gap-1 text-xs whitespace-nowrap">
      <span className="text-muted">{tf}</span>
      <span className={tone}>
        {bias ? (
          <>
            <span aria-hidden>{BIAS_ICON[bias]}</span> {BIASES[bias]}
          </>
        ) : (
          '-'
        )}
      </span>
    </span>
  );
}
