import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { applyImport, previewImport } from '../domain/import/apply';
import type { Deal } from '../domain/import/match';
import { supabase } from '../lib/supabase';
import { unwrap } from './queryClient';

export interface ImportRun {
  id: string;
  account_id: string;
  source: 'csv' | 'mt5_bridge';
  file_name: string | null;
  started_at: string;
  finished_at: string | null;
  rows: number;
  matched: number;
  created: number;
  updated: number;
  skipped: number;
  error: string | null;
  account: { name: string } | null;
}

export function useImportRuns() {
  return useQuery({
    queryKey: ['imports'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('imports')
          .select('*, account:accounts(name)')
          .order('started_at', { ascending: false })
          .limit(20),
      ) as ImportRun[],
  });
}

export function usePreviewImport(accountId: string | null, deals: Deal[] | null) {
  return useQuery({
    queryKey: ['imports', 'preview', accountId, deals?.map((d) => d.positionId).join(',')],
    enabled: !!accountId && !!deals?.length,
    staleTime: 0,
    queryFn: () => previewImport(supabase, accountId!, deals!),
  });
}

export function useRunImport() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (opts: {
      accountId: string;
      deals: Deal[];
      fileName: string;
      onProgress: (done: number, total: number) => void;
    }) => applyImport(supabase, { ...opts, source: 'csv' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['imports'] });
      void qc.invalidateQueries({ queryKey: ['trades'] });
      void qc.invalidateQueries({ queryKey: ['trading_days'] });
    },
  });
}
