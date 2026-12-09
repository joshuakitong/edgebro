import type { Account } from './types';

/**
 * The account a new entry starts on: the one the account filter is set to, or with "All
 * accounts" the first account of the mode being shown (then the first account at all).
 */
export function pickDefaultAccountId(
  accounts: Pick<Account, 'id' | 'archived' | 'type'>[],
  mode: 'live' | 'backtest',
  filterAccountId: string | null,
): string | null {
  const active = accounts.filter((a) => !a.archived);
  if (filterAccountId && active.some((a) => a.id === filterAccountId)) return filterAccountId;
  const ofMode = active.filter((a) => (a.type === 'backtest') === (mode === 'backtest'));
  return ofMode[0]?.id ?? active[0]?.id ?? null;
}
