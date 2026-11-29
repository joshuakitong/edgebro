import { describe, expect, it } from 'vitest';
import type { Tag } from '../../data/types';
import { parseKeepNote } from '../../domain/keep/parse';
import { derive, toColumns } from '../trades/tradeDraft';
import { draftFromKeep } from './toDraft';

const tags: Tag[] = [
  { id: 'lq', kind: 'confluence', label: 'Liquidity sweep', sort: 1, archived: false },
  { id: 'ms', kind: 'confluence', label: 'Market shift', sort: 2, archived: false },
  { id: 'fvg', kind: 'poi_type', label: 'FVG', sort: 1, archived: false },
  { id: 'ny', kind: 'killzone', label: 'NY open', sort: 1, archived: false },
];

const NOTE = `Trade:
- O: Sell Limit
- LS: 1
- E: 4012.5
- SL: 10
- TP: 20
- POI: 15m FVG, FGZ 0.618
- EM: LQ + MS
- HTFC: yes
- KZ: ny open
Result: Cancelled`;

describe('draftFromKeep', () => {
  const parsed = parseKeepNote('Nov 12', NOTE, new Date('2026-11-12T00:00:00Z'));
  const day = { id: 'd', date: '2026-11-12', is_backtest: false };
  const draft = draftFromKeep(parsed.trades[0], day, tags);

  it('turns Keep distances into prices through the same derivation as the form', () => {
    const x = derive(draft);
    expect([x.direction, x.sl, x.tp, x.rr]).toEqual(['sell', 4022.5, 3992.5, 2]);
  });

  it('links known tags, canonicalises labels, and keeps unknown ones in notes', () => {
    expect(draft.confluenceIds).toEqual(['lq', 'ms']);
    expect(draft.killzone).toBe('NY open');
    expect(draft.poiType).toBe('FVG');
    expect(draft.secondaryPoiIds).toEqual([]);
    expect(draft.notes).toBe('Secondary POI: FGZ 0.618');
  });

  it('auto-grades from the Keep fields (bias aligned, killzone, RR 2)', () => {
    const cols = toColumns(draft, day);
    expect([cols.check_bias, cols.check_killzone, cols.check_rr, cols.rating, cols.result]).toEqual(
      [true, true, true, 'B', 'cancelled'],
    );
  });
});
