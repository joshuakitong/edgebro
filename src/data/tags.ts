import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { unwrap } from './queryClient';
import type { Tag, TagKind } from './types';

const KEY = ['tags'];

async function fetchTags(): Promise<Tag[]> {
  return unwrap(
    await supabase.from('tags').select('id, kind, label, sort, archived').order('sort'),
  ) as Tag[];
}

export function useTags() {
  return useQuery({
    queryKey: KEY,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const tags = await fetchTags();
      if (tags.length > 0) return tags;
      unwrap(await supabase.rpc('ensure_default_tags'));
      return fetchTags();
    },
  });
}

export function tagsOfKind(tags: Tag[] | undefined, kind: TagKind, includeArchived = false) {
  return (tags ?? []).filter((t) => t.kind === kind && (includeArchived || !t.archived));
}

export function useCreateTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ kind, label }: { kind: TagKind; label: string }) => {
      const existing = (qc.getQueryData<Tag[]>(KEY) ?? []).filter((t) => t.kind === kind);
      const sort = Math.max(0, ...existing.map((t) => t.sort)) + 1;
      return unwrap(
        await supabase.from('tags').insert({ kind, label: label.trim(), sort }).select().single(),
      ) as Tag;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateTag() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: { id: string; label?: string; archived?: boolean }) => {
      unwrap(await supabase.from('tags').update(patch).eq('id', id).select().single());
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
