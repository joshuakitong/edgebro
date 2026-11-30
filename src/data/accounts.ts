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
            'id, name, type, platform, mt5_login, starting_balance, currency, archived, created_at, ingest_token_hint, ingest_last_seen_at',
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

export function useSetIngestToken() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      hash,
      hint,
    }: {
      id: string;
      hash: string | null;
      hint: string | null;
    }) => {
      unwrap(
        await supabase
          .from('accounts')
          .update({ ingest_token_hash: hash, ingest_token_hint: hint })
          .eq('id', id)
          .select('id')
          .single(),
      );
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
