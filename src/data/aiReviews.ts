import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { unwrap } from './queryClient';
import type { AiReview } from './types';

export function useAiReviews() {
  return useQuery({
    queryKey: ['ai_reviews'],
    queryFn: async () =>
      unwrap(
        await supabase
          .from('ai_reviews')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(30),
      ) as AiReview[],
  });
}

export function useRunReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: {
      from: string | null;
      to: string | null;
      mode: 'live' | 'backtest';
      account: string | null;
    }) => {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('Sign in again.');
      const res = await fetch('/api/review', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const payload = (await res.json().catch(() => null)) as {
        id?: string;
        error?: string;
      } | null;
      if (!res.ok || !payload?.id) {
        throw new Error(
          payload?.error ??
            `Review failed (${res.status}). The review runs on Vercel, not the local dev server.`,
        );
      }
      return payload.id;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['ai_reviews'] }),
  });
}
