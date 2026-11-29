import { useState, type FormEvent } from 'react';
import { useSaveAccount } from '../../data/accounts';
import { ACCOUNT_TYPES, type Account, type AccountType } from '../../data/types';
import { parseNumber } from '../../lib/format';
import { Button } from '../../ui/Button';
import { Field, Input, Select } from '../../ui/fields';

export function AccountForm({ account, onDone }: { account?: Account; onDone: () => void }) {
  const save = useSaveAccount();
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'ftmo_phase1');
  const [platform, setPlatform] = useState(account?.platform ?? 'MT5');
  const [login, setLogin] = useState(account?.mt5_login ?? '');
  const [balance, setBalance] = useState(account?.starting_balance?.toString() ?? '');
  const [currency, setCurrency] = useState(account?.currency ?? 'USD');
  const [nameError, setNameError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('Give the account a name.');
      return;
    }
    await save.mutateAsync({
      id: account?.id,
      input: {
        name: name.trim(),
        type,
        platform: platform.trim() || 'MT5',
        mt5_login: login.trim() || null,
        starting_balance: parseNumber(balance),
        currency: currency.trim().toUpperCase() || 'USD',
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
        <Field label="MT5 login">
          {(id) => (
            <Input
              id={id}
              value={login}
              inputMode="numeric"
              onChange={(e) => setLogin(e.target.value)}
            />
          )}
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
