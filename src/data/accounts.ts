import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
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
