import type { Account } from './types';

export function pickDefaultAccountId(
  accounts: Pick<Account, 'id' | 'archived'>[],
  latestEntryAccountId: string | null,
): string | null {
  const active = accounts.filter((a) => !a.archived);
  if (latestEntryAccountId && active.some((a) => a.id === latestEntryAccountId)) {
    return latestEntryAccountId;
  }
  return active[0]?.id ?? null;
}
