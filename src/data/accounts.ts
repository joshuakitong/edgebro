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
          .select('*')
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
