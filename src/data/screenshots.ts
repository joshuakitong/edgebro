import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { compressImage, storagePath, type Slot } from '../features/screenshots/image';
import { supabase } from '../lib/supabase';
import { unwrap } from './queryClient';

const BUCKET = 'screenshots';

export interface Screenshot {
  id: string;
  trade_id: string;
  slot: Slot;
  timeframe: string | null;
  storage_path: string;
  width: number | null;
  height: number | null;
  url: string | null;
}

export function useScreenshots(tradeId: string | undefined) {
  return useQuery({
    queryKey: ['screenshots', tradeId],
    enabled: !!tradeId,
    staleTime: 45 * 60_000,
    queryFn: async () => {
      const rows = unwrap(
        await supabase.from('screenshots').select('*').eq('trade_id', tradeId!),
      ) as Omit<Screenshot, 'url'>[];
      if (rows.length === 0) return [] as Screenshot[];
      const { data } = await supabase.storage.from(BUCKET).createSignedUrls(
        rows.map((r) => r.storage_path),
        60 * 60,
      );
      const urls = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
      return rows.map((r) => ({ ...r, url: urls.get(r.storage_path) ?? null }));
    },
  });
}

export function useUploadScreenshot(tradeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      slot,
      file,
      timeframe,
      replacing,
    }: {
      slot: Slot;
      file: Blob;
      timeframe: string | null;
      replacing?: string;
    }) => {
      const { data } = await supabase.auth.getSession();
      const userId = data.session?.user.id;
      if (!userId) throw new Error('Not signed in.');
      const image = await compressImage(file);
      const path = storagePath(userId, tradeId, slot);
      const up = await supabase.storage
        .from(BUCKET)
        .upload(path, image.blob, { contentType: image.blob.type || 'image/webp', upsert: false });
      if (up.error) throw new Error(up.error.message);
      unwrap(
        await supabase
          .from('screenshots')
          .upsert(
            {
              trade_id: tradeId,
              slot,
              timeframe,
              storage_path: path,
              width: image.width,
              height: image.height,
              bytes: image.blob.size,
            },
            { onConflict: 'trade_id,slot' },
          )
          .select()
          .single(),
      );
      if (replacing) await supabase.storage.from(BUCKET).remove([replacing]);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['screenshots', tradeId] }),
  });
}

export function useSetScreenshotTimeframe(tradeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, timeframe }: { id: string; timeframe: string }) => {
      unwrap(await supabase.from('screenshots').update({ timeframe }).eq('id', id));
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['screenshots', tradeId] }),
  });
}

export function useDeleteScreenshot(tradeId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (shot: Pick<Screenshot, 'id' | 'storage_path'>) => {
      unwrap(await supabase.from('screenshots').delete().eq('id', shot.id));
      await supabase.storage.from(BUCKET).remove([shot.storage_path]);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['screenshots', tradeId] }),
  });
}

/** Storage files aren't removed by the database cascade, so delete them before their trades. */
export async function removeScreenshotFiles(filter: { tradeId?: string; dayId?: string }) {
  let query = supabase.from('screenshots').select('storage_path, trades!inner(trading_day_id)');
  if (filter.tradeId) query = query.eq('trade_id', filter.tradeId);
  if (filter.dayId) query = query.eq('trades.trading_day_id', filter.dayId);
  const rows = unwrap(await query) as { storage_path: string }[];
  if (rows.length) await supabase.storage.from(BUCKET).remove(rows.map((r) => r.storage_path));
}
