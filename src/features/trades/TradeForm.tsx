import { useState, type ReactNode } from 'react';
import { tagsOfKind, useTags } from '../../data/tags';
import { formatDay, formatTimePair, zonedToUtc } from '../../domain/time';
import {
  CHECKS,
  checkLabel,
  LOT_QUICK_PICKS,
  ORDER_TYPES,
  RESULTS,
  biasForDirection,
  directionFor,
  TRADE_BIASES,
  SYMBOLS,
  type CheckKey,
  type Direction,
  type OrderType,
  type Result,
} from '../../domain/trade';
import { formatMoney, formatSigned, parseNumber } from '../../lib/format';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Chip } from '../../ui/Chip';
import { cn } from '../../ui/cn';
import { Checkbox, Field, Input, Select, Textarea } from '../../ui/fields';
import { Segmented } from '../../ui/Segmented';
import { BiasPicker } from '../journal/BiasPicker';
import { TagPicker } from '../tags/TagPicker';
import { LevelInput } from './LevelInput';
import { GradeBadge } from './TradeBadges';
import {
  anchorToSl,
  lotForRiskPercent,
  resultFill,
  riskPercentForDollars,
  sizeLevels,
  targetRrFromLevels,
  targetRrOf,
  tpForTargetRr,
  type Derived,
  type DistUnit,
  type TradeDraft,
} from './tradeDraft';
import { TimeframeSelect } from '../screenshots/TimeframeSelect';
import { RESULT_TONE, rTone } from './tradeStyle';

export interface TradeFormProps {
  draft: TradeDraft;
  set: (patch: Partial<TradeDraft>) => void;
  derived: Derived;
  dayDate: string;
  isBacktest: boolean;
  /** Adding a trade: mid- and post-trade sections appear once it's saved. */
  isNew?: boolean;
  onUnitChange: (u: DistUnit) => void;
  /** Account balance that Risk % applies to; null when the account has none. */
  balance: number | null;
  checkins?: ReactNode;
  planCharts?: ReactNode;
  outcomeCharts?: ReactNode;
}

export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </Card>
  );
}

function PhaseHeading({ children }: { children: ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-xs font-semibold tracking-wider text-muted uppercase">
      {children}
      <span className="h-px flex-1 bg-border" />
    </h2>
  );
}

export function TradeForm(props: TradeFormProps) {
  return (
    <div className="flex flex-col gap-4">
      <PhaseHeading>Pre-trade</PhaseHeading>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <OrderSection {...props} />
          <AnalysisSection {...props} />
        </div>
        <div className="flex flex-col gap-4">
          <ChecklistSection {...props} />
          {props.planCharts}
          <JournalSection {...props} phase="pre" />
        </div>
      </div>
      {!props.isNew && !props.isBacktest && props.checkins && (
        <>
          <PhaseHeading>Mid-trade</PhaseHeading>
          {props.checkins}
        </>
      )}
      {!props.isNew && (
        <>
          <PhaseHeading>Post-trade</PhaseHeading>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-4">
              {props.isBacktest && props.checkins}
              <OutcomeSection {...props} />
              <ReviewSection {...props} />
            </div>
            <div className="flex flex-col gap-4">
              {props.outcomeCharts}
              <JournalSection {...props} phase="post" />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function OrderSection({ draft, set, derived, dayDate, onUnitChange, balance }: TradeFormProps) {
  const symbol = draft.symbol;
  // The SL anchors the order: it sizes the lot (from the risk %) and the TP (from the RR). The
  // lot works backwards to SL and TP; a TP typed by hand updates the RR.
  const sized = (patch: Partial<TradeDraft>) =>
    set({ ...patch, ...(sizeLevels({ ...draft, ...patch }, balance) ?? {}) });
  const onSl = (sl: TradeDraft['sl']) => set({ sl, ...anchorToSl({ ...draft, sl }, balance) });
  const onTp = (tp: TradeDraft['tp']) => set({ tp, ...targetRrFromLevels({ ...draft, tp }) });
  const onEntry = (entry: string) => {
    const next = { ...draft, entry };
    // An SL typed as a price is a new distance once the entry moves.
    set({ entry, ...(draft.sl.source === 'price' ? anchorToSl(next, balance) : {}) });
  };
  const pct = parseNumber(draft.riskPercent);
  const [editingPlan, setEditingPlan] = useState(false);
  // Risk can be typed as a % of the balance or as dollars; dollars are converted to the %.
  const [riskUnit, setRiskUnit] = useState<'%' | '$'>('%');
  const [riskDollars, setRiskDollars] = useState('');
  const setRisk = (riskPercent: string) =>
    set({ riskPercent, ...lotForRiskPercent({ ...draft, riskPercent }, balance) });
  const toggleRiskUnit = () => {
    if (riskUnit === '%') {
      setRiskDollars(pct != null && balance != null ? String(Math.round(balance * pct) / 100) : '');
      setRiskUnit('$');
    } else {
      setRiskUnit('%');
    }
  };
  // Picking a side sets the trend bias to match it (buy → bullish, sell → bearish).
  const withSide = (patch: Partial<TradeDraft>): Partial<TradeDraft> => {
    const next = { ...draft, ...patch };
    const bias = biasForDirection(directionFor(next.orderType, next.chosenDirection));
    return bias ? { ...patch, tradeBias: bias } : patch;
  };
  return (
    <Section title="Order">
      <div className="flex flex-wrap items-end gap-3">
        <Segmented<OrderType>
          label="Order type"
          value={draft.orderType}
          onChange={(v) => set(withSide({ orderType: v }))}
          options={(Object.keys(ORDER_TYPES) as OrderType[]).map((v) => ({
            value: v,
            label: ORDER_TYPES[v],
          }))}
        />
        {draft.orderType === 'market' && (
          <Segmented<Direction | ''>
            label="Direction"
            value={draft.chosenDirection ?? ''}
            onChange={(v) => set(withSide({ chosenDirection: v || null }))}
            options={[
              { value: 'buy', label: 'Buy' },
              { value: 'sell', label: 'Sell' },
            ]}
          />
        )}
        {Object.keys(SYMBOLS).length > 1 && (
          <Select
            aria-label="Symbol"
            value={symbol}
            onChange={(e) => set({ symbol: e.target.value })}
            className="w-32"
          >
            {Object.keys(SYMBOLS).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </Select>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Lot size">
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              className="num"
              value={draft.lot}
              onChange={(e) => sized({ lot: e.target.value })}
            />
          )}
        </Field>
        <Field label="Entry price">
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              className="num"
              value={draft.entry}
              onChange={(e) => onEntry(e.target.value)}
            />
          )}
        </Field>
      </div>

      <div className="-mt-2 flex flex-wrap items-center gap-1">
        <span className="mr-1 text-xs text-muted">Lots</span>
        {LOT_QUICK_PICKS.map((l) => (
          <Chip
            key={l}
            selected={derived.lot === l}
            onClick={() => sized({ lot: String(l) })}
            className="h-6 px-2.5 num"
          >
            {l}
          </Chip>
        ))}
      </div>

      <LevelInput
        kind="sl"
        level={draft.sl}
        onChange={onSl}
        entry={derived.entry}
        direction={derived.direction}
        symbol={symbol}
        onUnitChange={onUnitChange}
      />
      <LevelInput
        kind="tp"
        level={draft.tp}
        onChange={onTp}
        entry={derived.entry}
        direction={derived.direction}
        symbol={symbol}
        onUnitChange={onUnitChange}
      />

      <div className="flex items-start gap-3 rounded-lg bg-bg px-4 py-3">
        {editingPlan ? (
          <div className="grid flex-1 grid-cols-2 gap-3">
            <Field label="RR">
              {(id) => (
                <Input
                  id={id}
                  inputMode="decimal"
                  className="h-8 num"
                  value={draft.targetRr}
                  onChange={(e) => {
                    const next = { ...draft, targetRr: e.target.value };
                    set({ targetRr: e.target.value, ...tpForTargetRr(next) });
                  }}
                />
              )}
            </Field>
            <Field label="Risk">
              {(id) => (
                <div className="relative">
                  <Input
                    id={id}
                    inputMode="decimal"
                    className={cn('h-8 num', balance != null && 'pr-10')}
                    value={riskUnit === '%' ? draft.riskPercent : riskDollars}
                    onChange={(e) => {
                      if (riskUnit === '%') return setRisk(e.target.value);
                      setRiskDollars(e.target.value);
                      setRisk(riskPercentForDollars(e.target.value, balance));
                    }}
                  />
                  {balance != null && (
                    <button
                      type="button"
                      onClick={toggleRiskUnit}
                      title={`Switch to ${riskUnit === '%' ? '$' : '%'}`}
                      className="absolute inset-y-1 right-1 rounded-md px-2 text-xs text-muted hover:bg-surface-raised hover:text-text"
                    >
                      {riskUnit}
                    </button>
                  )}
                </div>
              )}
            </Field>
          </div>
        ) : (
          <dl className="grid flex-1 grid-cols-2 gap-3">
            <Stat label="RR">
              <span className={targetRrOf(draft) < 2 ? 'text-warn' : ''}>{targetRrOf(draft)}</span>
            </Stat>
            <Stat label="Risk">
              {pct != null ? `${pct}%` : '-'}
              {pct != null && balance != null && ` (${formatMoney((balance * pct) / 100)})`}
              {balance == null && (
                <span className="block text-xs font-normal text-muted">
                  Add a starting balance to the account to size the lot.
                </span>
              )}
            </Stat>
          </dl>
        )}
        <Button
          variant="ghost"
          size="sm"
          aria-label={editingPlan ? 'Save RR and risk' : 'Edit RR and risk'}
          title={editingPlan ? 'Save' : 'Edit'}
          onClick={() => setEditingPlan((v) => !v)}
        >
          {editingPlan ? <SaveIcon /> : <EditIcon />}
        </Button>
      </div>
      {derived.warnings.length > 0 && (
        <ul className="flex flex-col gap-1 text-xs text-warn">
          {derived.warnings.map((w) => (
            <li key={w}>⚠ {w}</li>
          ))}
        </ul>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Entry time (PHT)"
          hint={
            draft.openedTime
              ? formatTimePair(zonedToUtc(dayDate, draft.openedTime))
              : formatDay(dayDate)
          }
        >
          {(id) => (
            <Input
              id={id}
              type="time"
              value={draft.openedTime}
              onChange={(e) => set({ openedTime: e.target.value })}
            />
          )}
        </Field>
      </div>
    </Section>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 font-medium num">{children}</dd>
    </div>
  );
}

function AnalysisSection({ draft, set }: TradeFormProps) {
  const tags = useTags();
  const killzones = tagsOfKind(tags.data, 'killzone', true);
  const poiTypes = tagsOfKind(tags.data, 'poi_type', true);
  const idOf = (list: typeof killzones, label: string | null) =>
    list.find((t) => t.label === label)?.id;
  const labelOf = (list: typeof killzones, ids: string[]) =>
    list.find((t) => t.id === ids[0])?.label ?? null;
  const kzId = idOf(killzones, draft.killzone);
  const poiId = idOf(poiTypes, draft.poiType);

  return (
    <Section title="Analysis">
      <Field label="Trend bias">
        {() => (
          <BiasPicker
            label="Trend bias"
            options={TRADE_BIASES}
            value={draft.tradeBias}
            onChange={(b) => set({ tradeBias: b })}
          />
        )}
      </Field>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted">Point of interest</span>
          {!draft.openMomentum && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                set({ extraPois: [...draft.extraPois, { tf: '', type: null, flipZone: false }] })
              }
            >
              + Add POI
            </Button>
          )}
        </div>
        <Checkbox
          label="No POI: riding the trend on the open"
          checked={draft.openMomentum}
          onChange={(e) => set({ openMomentum: e.target.checked })}
        />
        {!draft.openMomentum && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <TimeframeSelect
                label="POI timeframe"
                allowEmpty
                value={draft.poiTf}
                onChange={(tf) => set({ poiTf: tf })}
                className="w-24"
              />
              <TagPicker
                kind="poi_type"
                label="POI type"
                single
                allowAdd={false}
                selected={poiId ? [poiId] : []}
                onChange={(ids) => set({ poiType: labelOf(poiTypes, ids) })}
              />
              <Checkbox
                label="Flip zone?"
                checked={draft.poiFlipZone}
                onChange={(e) => set({ poiFlipZone: e.target.checked })}
              />
            </div>
            {draft.extraPois.map((poi, i) => {
              const n = i + 2;
              const typeId = idOf(poiTypes, poi.type);
              const update = (patch: Partial<typeof poi>) =>
                set({
                  extraPois: draft.extraPois.map((p, j) => (j === i ? { ...p, ...patch } : p)),
                });
              return (
                // The fields wrap on their own line; the remove button stays at the top right.
                <div key={i} className="flex items-start gap-2">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <TimeframeSelect
                      label={`POI ${n} timeframe`}
                      allowEmpty
                      value={poi.tf}
                      onChange={(tf) => update({ tf })}
                      className="w-24"
                    />
                    <TagPicker
                      kind="poi_type"
                      label={`POI ${n} type`}
                      single
                      allowAdd={false}
                      selected={typeId ? [typeId] : []}
                      onChange={(ids) => update({ type: labelOf(poiTypes, ids) })}
                    />
                    <Checkbox
                      label="Flip zone?"
                      aria-label={`POI ${n} flip zone`}
                      checked={poi.flipZone}
                      onChange={(e) => update({ flipZone: e.target.checked })}
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove POI ${n}`}
                    title="Remove POI"
                    className="mt-1 grid size-7 shrink-0 place-items-center rounded text-muted hover:bg-surface-raised hover:text-loss"
                    onClick={() => set({ extraPois: draft.extraPois.filter((_, j) => j !== i) })}
                  >
                    ×
                  </button>
                </div>
              );
            })}
          </>
        )}
        <Input
          aria-label="POI note"
          placeholder="POI note (optional)"
          value={draft.poiNote}
          onChange={(e) => set({ poiNote: e.target.value })}
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">Extra confluence</span>
          <TagPicker
            kind="secondary_poi"
            label="Extra confluence"
            allowAdd={false}
            selected={draft.secondaryPoiIds}
            onChange={(ids) => set({ secondaryPoiIds: ids })}
          />
        </div>
      </div>

      <Field label="Entry model">
        {(id) => (
          <div className="flex flex-col gap-2">
            <TagPicker
              kind="confluence"
              label="Entry model"
              allowAdd={false}
              selected={draft.confluenceIds}
              onChange={(ids) => set({ confluenceIds: ids })}
            />
            <Input
              id={id}
              placeholder="Entry model note (optional)"
              value={draft.entryModel}
              onChange={(e) => set({ entryModel: e.target.value })}
            />
          </div>
        )}
      </Field>

      <Field label="Entry and exits notes">
        {(id) => (
          <Textarea
            id={id}
            value={draft.entriesExits}
            onChange={(e) => set({ entriesExits: e.target.value })}
          />
        )}
      </Field>

      <Field label="Killzone">
        {() => (
          <TagPicker
            kind="killzone"
            label="Killzone"
            single
            allowAdd={false}
            selected={kzId ? [kzId] : []}
            onChange={(ids) => set({ killzone: labelOf(killzones, ids) })}
          />
        )}
      </Field>
    </Section>
  );
}

function ChecklistSection({ draft, derived }: TradeFormProps) {
  return (
    <Section
      title="Setup checklist"
      aside={<GradeBadge grade={derived.rating} className="h-7 min-w-10 text-sm" />}
    >
      <div className="flex flex-col gap-2.5">
        {(Object.keys(CHECKS) as CheckKey[]).map((key) => {
          const met = derived.checks[key];
          return (
            <div key={key} className="flex items-center gap-2.5 text-sm">
              <span
                aria-hidden
                className={cn(
                  'grid size-4 place-items-center rounded-full text-[10px] font-bold',
                  met ? 'bg-profit/20 text-profit' : 'bg-surface-raised text-muted',
                )}
              >
                {met ? '✓' : '·'}
              </span>
              <span className={met ? 'text-text' : 'text-muted'}>
                {checkLabel(key, draft.openMomentum)}
                <span className="sr-only">{met ? ' (met)' : ' (not met)'}</span>
              </span>
            </div>
          );
        })}
      </div>
      {derived.missed.length > 0 ? (
        <p className="text-xs text-muted">
          A new trade needs every check (A+ only). Missing: {derived.missed.join(', ')}
        </p>
      ) : (
        <p className="text-xs text-profit">This trade is A+. You can add it.</p>
      )}
    </Section>
  );
}

function JournalSection({
  draft,
  set,
  isBacktest,
  phase,
}: TradeFormProps & { phase: 'pre' | 'post' }) {
  if (phase === 'pre') {
    return (
      <Section title="Pre-trade">
        <Field label="Notes">
          {(id) => (
            <Textarea
              id={id}
              value={draft.notes}
              onChange={(e) => set({ notes: e.target.value })}
            />
          )}
        </Field>
        <Field label="Journal">
          {(id) => (
            <Textarea
              id={id}
              value={draft.preJournal}
              onChange={(e) => set({ preJournal: e.target.value })}
              className="min-h-24"
            />
          )}
        </Field>
        {!isBacktest && (
          <Field label="Emotions">
            {() => (
              <TagPicker
                kind="emotion"
                label="Pre-trade emotions"
                selected={draft.preEmotionIds}
                onChange={(ids) => set({ preEmotionIds: ids })}
              />
            )}
          </Field>
        )}
      </Section>
    );
  }
  return (
    <Section title="Post-trade">
      <Field label="Notes">
        {(id) => (
          <Textarea
            id={id}
            value={draft.postNotes}
            onChange={(e) => set({ postNotes: e.target.value })}
          />
        )}
      </Field>
      <Field label="Journal">
        {(id) => (
          <Textarea
            id={id}
            value={draft.postJournal}
            onChange={(e) => set({ postJournal: e.target.value })}
            className="min-h-24"
          />
        )}
      </Field>
      {!isBacktest && (
        <Field label="Emotions">
          {() => (
            <TagPicker
              kind="emotion"
              label="Post-trade emotions"
              selected={draft.postEmotionIds}
              onChange={(ids) => set({ postEmotionIds: ids })}
            />
          )}
        </Field>
      )}
    </Section>
  );
}

function OutcomeSection({ draft, set, derived, dayDate }: TradeFormProps) {
  return (
    <Section title="Result">
      <div role="group" aria-label="Result" className="flex flex-wrap gap-1.5">
        {(Object.keys(RESULTS) as Result[]).map((r) => (
          <Chip
            key={r}
            tone={RESULT_TONE[r]}
            selected={draft.result === r}
            onClick={() => set(resultFill(draft, draft.result === r ? null : r))}
          >
            {RESULTS[r]}
          </Chip>
        ))}
      </div>
      {draft.result === 'cancelled' || draft.result === 'missed' ? (
        <p className="text-xs text-muted">
          {draft.result === 'missed' ? 'Not taken.' : 'No fill.'} The plan, screenshots and journals
          stay; it counts in the {draft.result} tally, never in win rate.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-3">
            <Field
              label="Exit (PHT)"
              hint={
                draft.closedDate && draft.closedTime
                  ? formatTimePair(zonedToUtc(draft.closedDate, draft.closedTime))
                  : undefined
              }
            >
              {(id) => (
                <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
                  <Input
                    id={id}
                    type="date"
                    aria-label="Exit date"
                    className="min-w-0"
                    value={draft.closedDate}
                    onChange={(e) => set({ closedDate: e.target.value })}
                  />
                  <Input
                    type="time"
                    aria-label="Exit time"
                    value={draft.closedTime}
                    onChange={(e) =>
                      set({ closedTime: e.target.value, closedDate: draft.closedDate || dayDate })
                    }
                    className="min-w-0"
                  />
                </div>
              )}
            </Field>
          </div>
          <Field label="Exit price">
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                className="num"
                value={draft.exitPrice}
                onChange={(e) => set({ exitPrice: e.target.value })}
              />
            )}
          </Field>
          <Field
            label="R"
            hint={
              draft.rOverride !== '' && derived.rComputed != null ? (
                <button
                  type="button"
                  className="text-accent hover:underline"
                  onClick={() => set({ rOverride: '' })}
                >
                  Use computed {formatSigned(derived.rComputed, 2, 'R')}
                </button>
              ) : undefined
            }
          >
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                className={cn('num', draft.rOverride === '' && rTone(derived.rComputed))}
                value={
                  draft.rOverride !== ''
                    ? draft.rOverride
                    : derived.rComputed != null
                      ? String(derived.rComputed)
                      : ''
                }
                onChange={(e) => set({ rOverride: e.target.value })}
              />
            )}
          </Field>
          <Field
            label="P&L ($)"
            hint={
              derived.pnlEstimate != null && draft.pnl === '' ? (
                <button
                  type="button"
                  className="text-accent hover:underline"
                  onClick={() => set({ pnl: String(derived.pnlEstimate) })}
                >
                  Use estimate {formatMoney(derived.pnlEstimate)}
                </button>
              ) : undefined
            }
          >
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                className="num"
                value={draft.pnl}
                onChange={(e) => set({ pnl: e.target.value })}
              />
            )}
          </Field>
          <Field label="Fees ($)">
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                className="num"
                value={draft.fees}
                onChange={(e) => set({ fees: e.target.value })}
              />
            )}
          </Field>
          <Field label="Swap ($)">
            {(id) => (
              <Input
                id={id}
                inputMode="decimal"
                className="num"
                value={draft.swap}
                onChange={(e) => set({ swap: e.target.value })}
              />
            )}
          </Field>
        </div>
      )}
    </Section>
  );
}

function ReviewSection({ draft, set }: TradeFormProps) {
  const hasMistakes = draft.mistakeIds.length > 0;
  return (
    <Section title="Review">
      {/* Following the plan rules out mistakes, and a mistake rules out following the plan. */}
      <Checkbox
        label="I followed my trade plan"
        checked={draft.followedPlan === true && !hasMistakes}
        disabled={hasMistakes}
        onChange={(e) => set({ followedPlan: e.target.checked })}
      />
      <Field label="Trade management">
        {() => (
          <TagPicker
            kind="management"
            label="Trade management"
            selected={draft.managementIds}
            onChange={(ids) => set({ managementIds: ids })}
          />
        )}
      </Field>
      {!(draft.followedPlan === true && !hasMistakes) && (
        <Field label="Mistakes">
          {() => (
            <TagPicker
              kind="mistake"
              label="Mistakes"
              tone="loss"
              selected={draft.mistakeIds}
              onChange={(ids) =>
                set({ mistakeIds: ids, ...(ids.length > 0 && { followedPlan: false }) })
              }
            />
          )}
        </Field>
      )}
    </Section>
  );
}

const iconProps = {
  width: 16,
  height: 16,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

function EditIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  );
}

function SaveIcon() {
  return (
    <svg {...iconProps}>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}
