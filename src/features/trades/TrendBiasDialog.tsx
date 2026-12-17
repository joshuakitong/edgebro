import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useUpdateDay } from '../../data/tradingDays';
import type { TradingDay } from '../../data/types';
import { BIASES } from '../../domain/trade';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, Textarea } from '../../ui/fields';
import { BIAS_ROWS, useDayDraft } from '../journal/dayDraft';
import { TrendFlip } from '../journal/TrendFlip';

/**
 * The day's trend flip and note, editable from the trade page: when the trend reverses mid-entry,
 * flip it here and the trade's bias check follows without leaving the trade.
 */
export function TrendBiasButton({ day }: { day: TradingDay }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Trend bias{day.trend_flipped && <span className="text-warn"> · flipped</span>}
      </Button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Trend bias" wide>
        <TrendBiasForm day={day} onDone={() => setOpen(false)} />
      </Dialog>
    </>
  );
}

function TrendBiasForm({ day, onDone }: { day: TradingDay; onDone: () => void }) {
  const update = useUpdateDay(day.id);
  const qc = useQueryClient();
  const { merged, dirty, set, setTimeframe, setFlipped, patch } = useDayDraft(day);
  const morning = BIAS_ROWS.filter((r) => day[r.biasKey]).map(
    (r) => `${r.name} ${day[r.tfKey]} ${BIASES[day[r.biasKey]!].toLowerCase()}`,
  );

  async function save() {
    await update.mutateAsync(patch());
    // A saved trade carries its day inside it: refetch so its checks see the flip.
    await qc.invalidateQueries({ queryKey: ['trades'] });
    onDone();
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">
        Morning: {morning.length ? morning.join(' · ') : 'no biases set'}
      </p>
      <TrendFlip
        merged={merged}
        rows={BIAS_ROWS}
        onFlipped={setFlipped}
        set={set}
        setTimeframe={setTimeframe}
      />
      <Field label="Day note">
        {(id) => (
          <Textarea
            id={id}
            value={merged.day_note ?? ''}
            onChange={(e) => set('day_note', e.target.value)}
          />
        )}
      </Field>
      <div className="flex items-center justify-end gap-3">
        {update.error && <p className="text-sm text-loss">{update.error.message}</p>}
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button onClick={() => void save()} disabled={!dirty || update.isPending}>
          {update.isPending ? 'Saving…' : 'Save day'}
        </Button>
      </div>
    </div>
  );
}
