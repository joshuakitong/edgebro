import { useState } from 'react';
import { useSetIngestToken } from '../../data/accounts';
import type { Account } from '../../data/types';
import { formatDateTimePH } from '../../domain/time';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Input } from '../../ui/fields';
import { generateToken, sha256Hex } from './token';

export function SyncDialog({ account, onClose }: { account: Account | null; onClose: () => void }) {
  return (
    <Dialog open={account !== null} onClose={onClose} title="MT5 sync" wide>
      {account && <SyncPanel account={account} />}
    </Dialog>
  );
}

function SyncPanel({ account }: { account: Account }) {
  const setToken = useSetIngestToken();
  const [fresh, setFresh] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const endpoint = `${window.location.origin}/api/mt5/ingest`;
  const hasToken = !!account.ingest_token_hint || !!fresh;

  async function generate() {
    if (
      hasToken &&
      !window.confirm(
        'Replace the current token? The EA stops syncing until you paste the new one.',
      )
    )
      return;
    const token = generateToken();
    await setToken.mutateAsync({
      id: account.id,
      hash: await sha256Hex(token),
      hint: token.slice(-4),
    });
    setFresh(token);
  }

  async function revoke() {
    if (!window.confirm('Revoke the token? The EA stops syncing until you generate a new one.'))
      return;
    await setToken.mutateAsync({ id: account.id, hash: null, hint: null });
    setFresh(null);
  }

  async function copy(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(label);
    } catch {
      setCopied(null);
    }
  }

  return (
    <div className="flex flex-col gap-5 text-sm">
      <p className="text-muted">
        A small read-only Expert Advisor on your MT5 terminal sends opened, closed and cancelled
        orders for <span className="text-text">{account.name}</span> to EdgeBro. It never opens,
        changes or closes a trade.
      </p>

      <div className="flex flex-col gap-2 rounded-lg bg-bg p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-medium">Token</span>
          <span className="text-xs text-muted">
            {account.ingest_last_seen_at
              ? `Last heard from MT5 ${formatDateTimePH(account.ingest_last_seen_at)}`
              : hasToken
                ? 'Not heard from MT5 yet'
                : 'No token yet'}
          </span>
        </div>
        {fresh ? (
          <>
            <div className="flex gap-2">
              <Input
                readOnly
                value={fresh}
                className="num"
                aria-label="New token"
                onFocus={(e) => e.target.select()}
              />
              <Button variant="secondary" onClick={() => void copy('token', fresh)}>
                {copied === 'token' ? 'Copied' : 'Copy'}
              </Button>
            </div>
            <p className="text-xs text-warn">
              Copy it now — it's shown only once. EdgeBro stores just a hash of it.
            </p>
          </>
        ) : account.ingest_token_hint ? (
          <p className="text-muted num">ebt_••••••••••••{account.ingest_token_hint}</p>
        ) : null}
        <div className="flex gap-2">
          <Button size="sm" onClick={() => void generate()} disabled={setToken.isPending}>
            {hasToken ? 'Generate a new token' : 'Generate token'}
          </Button>
          {hasToken && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void revoke()}
              disabled={setToken.isPending}
            >
              Revoke
            </Button>
          )}
        </div>
        {setToken.error && <p className="text-xs text-loss">{setToken.error.message}</p>}
      </div>

      <ol className="flex list-decimal flex-col gap-2 pl-5 text-muted marker:text-muted">
        <li>
          Download <span className="text-text">EdgeBroBridge.mq5</span> from the repo's{' '}
          <span className="text-text num">mt5/</span> folder and copy it to MT5 → File → Open Data
          Folder → <span className="text-text num">MQL5/Experts</span>, then compile it in
          MetaEditor.
        </li>
        <li>
          MT5 → Tools → Options → Expert Advisors → tick “Allow WebRequest for listed URL” and add:
          <div className="mt-1 flex gap-2">
            <Input
              readOnly
              value={window.location.origin}
              className="num"
              aria-label="URL to allow"
            />
            <Button variant="secondary" onClick={() => void copy('origin', window.location.origin)}>
              {copied === 'origin' ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </li>
        <li>
          Drag the EA onto any one chart. In its inputs, paste the token and this endpoint:
          <div className="mt-1 flex gap-2">
            <Input readOnly value={endpoint} className="num" aria-label="Endpoint" />
            <Button variant="secondary" onClick={() => void copy('endpoint', endpoint)}>
              {copied === 'endpoint' ? 'Copied' : 'Copy'}
            </Button>
          </div>
        </li>
        <li>
          Leave it running. On start it back-fills the last 7 days, so trades closed while MT5 was
          off still arrive. Check FTMO support is fine with a read-only journaling EA on a challenge
          account first.
        </li>
      </ol>
      {account.mt5_login ? (
        <p className="text-xs text-muted">
          Events from any MT5 login other than {account.mt5_login} are refused.
        </p>
      ) : (
        <p className="text-xs text-warn">
          Add the MT5 login to this account so EdgeBro can refuse events from the wrong account.
        </p>
      )}
    </div>
  );
}
