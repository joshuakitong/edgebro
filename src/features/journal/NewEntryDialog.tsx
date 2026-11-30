import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { accountsForMode, useAccounts } from '../../data/accounts';
import { pickDefaultAccountId } from '../../data/defaultAccount';
import { useLatestEntryAccountId, useOpenDay } from '../../data/tradingDays';
import { todayPH } from '../../domain/time';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Checkbox, Field, Input, Select } from '../../ui/fields';

export function NewEntryDialog({
  open,
  onClose,
  defaultBacktest = false,
}: {
  open: boolean;
  onClose: () => void;
  defaultBacktest?: boolean;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="New entry">
      {open && <NewEntryForm onClose={onClose} defaultBacktest={defaultBacktest} />}
    </Dialog>
  );
}

function NewEntryForm({
  onClose,
  defaultBacktest,
}: {
  onClose: () => void;
  defaultBacktest: boolean;
}) {
  const accounts = useAccounts();
  const latest = useLatestEntryAccountId();
  const openDay = useOpenDay();
  const navigate = useNavigate();
  const [accountId, setAccountId] = useState<string | null>(null);
  const [backtest, setBacktest] = useState(defaultBacktest);
  const [date, setDate] = useState(todayPH());

  const unarchived = (accounts.data ?? []).filter((a) => !a.archived);
  // Backtest entries go on backtest accounts, live entries on every other type.
  const active = accountsForMode(unarchived, backtest ? 'backtest' : 'live');
  const fallback = pickDefaultAccountId(accounts.data ?? [], latest.data ?? null);
  const pick = (id: string | null) => (id && active.some((a) => a.id === id) ? id : null);
  const chosen = pick(accountId) ?? pick(fallback) ?? active[0]?.id ?? null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!chosen || !date) return;
    const day = await openDay.mutateAsync({ account_id: chosen, date, is_backtest: backtest });
    onClose();
    navigate(`/days/${day.id}`);
  }

  if (accounts.isSuccess && unarchived.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-muted">Add an account first. Every entry belongs to one.</p>
        <Button
          onClick={() => {
            onClose();
            navigate('/accounts');
          }}
        >
          Go to accounts
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field
        label="Account"
        error={
          accounts.isSuccess && active.length === 0
            ? `No ${backtest ? 'backtest' : 'live'} accounts yet. Add one under Accounts.`
            : null
        }
      >
        {(id) => (
          <Select
            id={id}
            value={chosen ?? ''}
            disabled={active.length === 0}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {active.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Checkbox
        label="Is this a backtest trade?"
        checked={backtest}
        onChange={(e) => setBacktest(e.target.checked)}
      />
      <Field
        label={backtest ? 'Backtest date' : 'Date'}
        hint={backtest ? 'The day the setup happened on the chart.' : 'Philippine time.'}
      >
        {(id) => (
          <Input
            id={id}
            type="date"
            value={date}
            required
            onChange={(e) => setDate(e.target.value)}
          />
        )}
      </Field>
      {openDay.error && <p className="text-sm text-loss">{openDay.error.message}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!chosen || !date || openDay.isPending}>
          Open day
        </Button>
      </div>
    </form>
  );
}
