import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { useAccounts } from '../../data/accounts';
import { pickDefaultAccountId } from '../../data/defaultAccount';
import { useOpenDay } from '../../data/tradingDays';
import { useScope } from '../../lib/scope';
import { todayPH } from '../../domain/time';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, Input, Select } from '../../ui/fields';

export function NewEntryDialog({
  open,
  onClose,
  defaultBacktest = false,
  defaultAccountId = null,
}: {
  open: boolean;
  onClose: () => void;
  defaultBacktest?: boolean;
  /** Start on this account instead of the account filter's. */
  defaultAccountId?: string | null;
}) {
  return (
    <Dialog open={open} onClose={onClose} title="New entry">
      {open && (
        <NewEntryForm
          onClose={onClose}
          defaultBacktest={defaultBacktest}
          defaultAccountId={defaultAccountId}
        />
      )}
    </Dialog>
  );
}

function NewEntryForm({
  onClose,
  defaultBacktest,
  defaultAccountId,
}: {
  onClose: () => void;
  defaultBacktest: boolean;
  defaultAccountId: string | null;
}) {
  const accounts = useAccounts();
  const [scope] = useScope();
  const openDay = useOpenDay();
  const navigate = useNavigate();
  const [accountId, setAccountId] = useState<string | null>(defaultAccountId);
  const [date, setDate] = useState(todayPH());

  const unarchived = (accounts.data ?? []).filter((a) => !a.archived);
  // Start on the account filter's account (first of the mode with "All accounts"); the user can
  // pick any account.
  const chosen =
    (accountId && unarchived.some((a) => a.id === accountId) ? accountId : null) ??
    pickDefaultAccountId(unarchived, defaultBacktest ? 'backtest' : 'live', scope.account);
  // Backtest entries go on backtest accounts and live entries on the rest: never chosen by hand.
  const backtest = unarchived.find((a) => a.id === chosen)?.type === 'backtest';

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
      <Field label="Account">
        {(id) => (
          <Select id={id} value={chosen ?? ''} onChange={(e) => setAccountId(e.target.value)}>
            {unarchived.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>
        )}
      </Field>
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
