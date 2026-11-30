import type { Tag } from '../../data/types';
import type { ParsedTrade } from '../../domain/keep/parse';
import { newDraft, type Level, type TradeDraft } from '../trades/tradeDraft';

function level(l: ParsedTrade['sl']): Level {
  if (!l) return { price: '', dist: '', unit: '$', source: 'price' };
  return l.kind === 'dist'
    ? { price: '', dist: String(l.value), unit: '$', source: 'dist' }
    : { price: String(l.value), dist: '', unit: '$', source: 'price' };
}

/** Maps a parsed Keep trade onto the trade form's draft; labels with no matching tag go to notes. */
export function draftFromKeep(
  t: ParsedTrade,
  day: { date: string; is_backtest: boolean },
  tags: Tag[],
): TradeDraft {
  const notes = [...t.notes];
  const find = (kind: Tag['kind'], label: string) =>
    tags.find((x) => x.kind === kind && x.label.toLowerCase() === label.toLowerCase());
  const ids = (kind: Tag['kind'], labels: string[], what: string) =>
    labels.flatMap((l) => {
      const tag = find(kind, l);
      if (!tag) notes.push(`${what}: ${l}`);
      return tag ? [tag.id] : [];
    });
  const label = (kind: Tag['kind'], value: string | null) =>
    value ? (find(kind, value)?.label ?? value) : null;

  return {
    ...newDraft(day, '$', new Date(0)),
    orderType: t.orderType ?? 'market',
    chosenDirection: t.direction,
    lot: t.lot != null ? String(t.lot) : '',
    entry: t.entry != null ? String(t.entry) : '',
    sl: level(t.sl),
    tp: level(t.tp),
    tradeBias: t.bias,
    poiTf: t.poiTf ?? '',
    poiType: label('poi_type', t.poiType),
    poiNote: t.poiNote ?? '',
    secondaryPoiIds: ids('secondary_poi', t.secondaryPoi, 'Secondary POI'),
    confluenceIds: ids('confluence', t.confluences, 'Confluence'),
    entryModel: t.entryModel ?? '',
    entriesExits: t.entriesExits ?? '',
    killzone: label('killzone', t.killzone),
    checkBias: t.biasAligned === true,
    preJournal: t.preJournal ?? '',
    postJournal: t.postJournal ?? '',
    result: t.result,
    notes: notes.join('\n'),
  };
}
