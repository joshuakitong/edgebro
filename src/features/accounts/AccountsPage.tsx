import { useState } from 'react';
import { useAccounts, useSetArchived } from '../../data/accounts';
import { ACCOUNT_TYPES, type Account } from '../../data/types';
import { formatMoney } from '../../lib/format';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Dialog } from '../../ui/Dialog';
import { EmptyState, ErrorState, LoadingState, PageHeader } from '../../ui/states';
import { AccountForm } from './AccountForm';

type Editing = { mode: 'new' } | { mode: 'edit'; account: Account } | null;

export function AccountsPage() {
  const accounts = useAccounts();
  const [editing, setEditing] = useState<Editing>(null);
  const [showArchived, setShowArchived] = useState(false);

  const all = accounts.data ?? [];
  const active = all.filter((a) => !a.archived);
  const archived = all.filter((a) => a.archived);

  return (
    <>
      <PageHeader
        title="Accounts"
        actions={<Button onClick={() => setEditing({ mode: 'new' })}>New account</Button>}
      />

      {accounts.isPending ? (
        <LoadingState />
      ) : accounts.isError ? (
        <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />
      ) : active.length === 0 && archived.length === 0 ? (
        <EmptyState
          title="No accounts yet"
          body="Add the account you trade on. Every entry is tagged to one."
          action={<Button onClick={() => setEditing({ mode: 'new' })}>New account</Button>}
        />
      ) : (
        <div className="flex flex-col gap-6">
          <AccountList accounts={active} onEdit={(a) => setEditing({ mode: 'edit', account: a })} />
          {archived.length > 0 && (
            <div className="flex flex-col gap-3">
              <button
                type="button"
                className="self-start text-sm text-muted hover:text-text"
                aria-expanded={showArchived}
                onClick={() => setShowArchived((s) => !s)}
              >
                {showArchived ? '▾' : '▸'} Archived ({archived.length})
              </button>
              {showArchived && (
                <AccountList
                  accounts={archived}
                  onEdit={(a) => setEditing({ mode: 'edit', account: a })}
                />
              )}
            </div>
          )}
        </div>
      )}

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.mode === 'edit' ? 'Edit account' : 'New account'}
      >
        {editing && (
          <AccountForm
            account={editing.mode === 'edit' ? editing.account : undefined}
            onDone={() => setEditing(null)}
          />
        )}
      </Dialog>
    </>
  );
}

function AccountList({ accounts, onEdit }: { accounts: Account[]; onEdit: (a: Account) => void }) {
  const setArchived = useSetArchived();
  if (accounts.length === 0) return null;

  return (
    <Card flush className="divide-y divide-border">
      {accounts.map((a) => (
        <div key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
          <div className="min-w-0 flex-1">
            <p className={`truncate font-medium ${a.archived ? 'text-muted' : ''}`}>{a.name}</p>
            <p className="truncate text-xs text-muted">
              {[ACCOUNT_TYPES[a.type], a.platform, a.mt5_login].filter(Boolean).join(' · ')}
            </p>
          </div>
          <span className="text-muted num">{formatMoney(a.starting_balance, a.currency)}</span>
          <div className="flex gap-1">
            <Button variant="ghost" size="sm" onClick={() => onEdit(a)}>
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={setArchived.isPending}
              onClick={() => setArchived.mutate({ id: a.id, archived: !a.archived })}
            >
              {a.archived ? 'Unarchive' : 'Archive'}
            </Button>
          </div>
        </div>
      ))}
    </Card>
  );
}
