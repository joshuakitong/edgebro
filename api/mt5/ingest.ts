import { createHash } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { applyImport } from '../../src/domain/import/apply.js';
import { bearerToken, parseIngestPayload } from '../../src/server/ingest.js';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

export async function POST(request: Request): Promise<Response> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !secret) return json(500, { error: 'Server is missing Supabase configuration.' });

  const token = bearerToken(request.headers.get('authorization'));
  if (!token) return json(401, { error: 'Missing bearer token.' });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'Body must be JSON.' });
  }

  let payload;
  try {
    payload = parseIngestPayload(body);
  } catch (e) {
    return json(400, { error: (e as Error).message });
  }

  const db = createClient(url, secret, { auth: { persistSession: false } });
  const hash = createHash('sha256').update(token).digest('hex');
  const { data: account, error } = await db
    .from('accounts')
    .select('id, user_id, mt5_login, archived')
    .eq('ingest_token_hash', hash)
    .maybeSingle();
  if (error) return json(500, { error: error.message });
  if (!account) return json(401, { error: 'Unknown token.' });
  if (account.archived) return json(403, { error: 'Account is archived.' });
  if (payload.login && account.mt5_login && payload.login !== account.mt5_login) {
    return json(409, {
      error: `This token belongs to MT5 login ${account.mt5_login}, not ${payload.login}.`,
    });
  }

  await db
    .from('accounts')
    .update({ ingest_last_seen_at: new Date().toISOString() })
    .eq('id', account.id);

  if (payload.deals.length === 0) {
    return json(200, { ok: true, received: 0, rejected: payload.rejected });
  }

  try {
    const summary = await applyImport(db, {
      accountId: account.id,
      userId: account.user_id,
      source: 'mt5_bridge',
      deals: payload.deals,
    });
    return json(200, {
      ok: true,
      received: payload.deals.length,
      rejected: payload.rejected,
      ...summary,
    });
  } catch (e) {
    return json(500, { error: (e as Error).message });
  }
}

export function GET(): Response {
  return json(200, { ok: true, service: 'edgebro-mt5-ingest' });
}
