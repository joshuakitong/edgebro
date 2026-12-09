import { useState, type FormEvent } from 'react';
import { useSaveAccount } from '../../data/accounts';
import { ACCOUNT_TYPES, type Account, type AccountType } from '../../data/types';
import { parseNumber } from '../../lib/format';
import { Button } from '../../ui/Button';
import { Field, Input, Select } from '../../ui/fields';

const OBJECTIVES = [
  { key: 'profit_target_pct', label: 'Profit target' },
  { key: 'max_daily_loss_pct', label: 'Max daily loss' },
  { key: 'max_loss_pct', label: 'Max loss' },
] as const;

type ObjectiveKey = (typeof OBJECTIVES)[number]['key'];

export function AccountForm({ account, onDone }: { account?: Account; onDone: () => void }) {
  const save = useSaveAccount();
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'ftmo_phase1');
  const [platform, setPlatform] = useState(account?.platform ?? 'MT5');
  const [balance, setBalance] = useState(account?.starting_balance?.toString() ?? '');
  const [currency, setCurrency] = useState(account?.currency ?? 'USD');
  const [objectives, setObjectives] = useState<Record<ObjectiveKey, string>>({
    profit_target_pct: account?.profit_target_pct?.toString() ?? '',
    max_daily_loss_pct: account?.max_daily_loss_pct?.toString() ?? '',
    max_loss_pct: account?.max_loss_pct?.toString() ?? '',
  });
  const [nameError, setNameError] = useState<string | null>(null);
  const objectiveError = (key: ObjectiveKey) => {
    const text = objectives[key].trim();
    if (!text) return null;
    const n = parseNumber(text);
    return n == null || n <= 0 || n > 100 ? 'Enter a % from 0 to 100.' : null;
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('Give the account a name.');
      return;
    }
    if (OBJECTIVES.some((o) => objectiveError(o.key))) return;
    await save.mutateAsync({
      id: account?.id,
      input: {
        name: name.trim(),
        type,
        platform: platform.trim() || 'MT5',
        starting_balance: parseNumber(balance),
        currency: currency.trim().toUpperCase() || 'USD',
        profit_target_pct: parseNumber(objectives.profit_target_pct),
        max_daily_loss_pct: parseNumber(objectives.max_daily_loss_pct),
        max_loss_pct: parseNumber(objectives.max_loss_pct),
      },
    });
    onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Name" error={nameError}>
        {(id) => (
          <Input
            id={id}
            value={name}
            autoFocus
            placeholder="FTMO 100k Phase 1"
            onChange={(e) => {
              setName(e.target.value);
              setNameError(null);
            }}
          />
        )}
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Type">
          {(id) => (
            <Select id={id} value={type} onChange={(e) => setType(e.target.value as AccountType)}>
              {Object.entries(ACCOUNT_TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Platform">
          {(id) => <Input id={id} value={platform} onChange={(e) => setPlatform(e.target.value)} />}
        </Field>
        <Field label="Starting balance">
          {(id) => (
            <Input
              id={id}
              value={balance}
              inputMode="decimal"
              placeholder="100000"
              className="num"
              onChange={(e) => setBalance(e.target.value)}
            />
          )}
        </Field>
        <Field label="Currency">
          {(id) => (
            <Input
              id={id}
              value={currency}
              maxLength={3}
              onChange={(e) => setCurrency(e.target.value)}
            />
          )}
        </Field>
      </div>
      <div className="flex flex-col gap-3">
        <div>
          <h3 className="text-sm font-semibold">Trading objectives</h3>
          <p className="text-xs text-muted">
            % of the starting balance, e.g. 10 / 5 / 10 on FTMO (10 is 110,000 on a 100,000
            account). Shown as lines on the Reports chart.
          </p>
        </div>
        <div className="grid grid-cols-3 gap-4">
          {OBJECTIVES.map((o) => (
            <Field key={o.key} label={o.label} error={objectiveError(o.key)}>
              {(id) => (
                <Input
                  id={id}
                  value={objectives[o.key]}
                  inputMode="decimal"
                  placeholder="%"
                  className="num"
                  onChange={(e) => setObjectives((v) => ({ ...v, [o.key]: e.target.value }))}
                />
              )}
            </Field>
          ))}
        </div>
      </div>
      {save.error && <p className="text-sm text-loss">{save.error.message}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {account ? 'Save' : 'Add account'}
        </Button>
      </div>
    </form>
  );
}
