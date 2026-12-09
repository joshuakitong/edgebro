import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useScope } from '../lib/scope';
import { unwrap } from './queryClient';
import type { Account, AccountInput } from './types';

const KEY = ['accounts'];

export function useAccounts() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('accounts')
          .select(
            'id, name, type, platform, starting_balance, currency, profit_target_pct, max_daily_loss_pct, max_loss_pct, archived, created_at',
          )
          .order('archived')
          .order('created_at', { ascending: true }),
      ) as Account[],
  });
}

export function useSaveAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: AccountInput }) => {
      const query = id
        ? supabase.from('accounts').update(input).eq('id', id)
        : supabase.from('accounts').insert(input);
      unwrap(await query.select().single());
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useSetArchived() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }) => {
      unwrap(await supabase.from('accounts').update({ archived }).eq('id', id).select().single());
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

/** Backtest accounts belong to backtest views; every other type to live views. */
export function accountsForMode<T extends Pick<Account, 'type'>>(
  accounts: T[],
  mode: 'live' | 'backtest',
): T[] {
  return accounts.filter((a) => (a.type === 'backtest') === (mode === 'backtest'));
}

/**
 * The account filter for the current live/backtest scope: the dropdown's options, and the chosen
 * account, or null when the remembered one belongs to the other mode.
 */
export function useScopedAccounts() {
  const accounts = useAccounts();
  const [scope] = useScope();
  const options = accountsForMode(accounts.data ?? [], scope.mode);
  const account =
    !accounts.isSuccess || options.some((a) => a.id === scope.account) ? scope.account : null;
  return { options, account };
}
