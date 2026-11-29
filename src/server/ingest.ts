import type { Deal } from '../domain/import/match.js';

export const MAX_EVENTS = 1000;

export interface IngestPayload {
  login: string | null;
  deals: Deal[];
  rejected: { index: number; reason: string }[];
}

const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v)
    ? v
    : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))
      ? Number(v)
      : null;

/** MT5 sends 0 for "no level". */
const level = (v: unknown) => {
  const n = num(v);
  return n === 0 ? null : n;
};

/** Epoch seconds (UTC) → ISO; 0 or missing → null. */
const time = (v: unknown): string | null => {
  const n = num(v);
  if (!n || n <= 0) return null;
  const d = new Date(n * 1000);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export function parseIngestPayload(body: unknown): IngestPayload {
  if (!body || typeof body !== 'object') throw new Error('Body must be a JSON object.');
  const b = body as { login?: unknown; events?: unknown };
  if (!Array.isArray(b.events)) throw new Error('Body needs an "events" array.');
  if (b.events.length > MAX_EVENTS) throw new Error(`At most ${MAX_EVENTS} events per request.`);

  const deals: Deal[] = [];
  const rejected: IngestPayload['rejected'] = [];
  b.events.forEach((raw, index) => {
    const e = (raw ?? {}) as Record<string, unknown>;
    const position = e.position_id != null ? String(e.position_id).replace(/\D/g, '') : '';
    const side = e.side === 'buy' || e.side === 'sell' ? e.side : null;
    const status =
      e.status === 'open' || e.status === 'closed' || e.status === 'cancelled' ? e.status : null;
    const symbol = typeof e.symbol === 'string' ? e.symbol.trim() : '';
    if (!position) return rejected.push({ index, reason: 'position_id missing' });
    if (!side) return rejected.push({ index, reason: 'side must be buy or sell' });
    if (!status)
      return rejected.push({ index, reason: 'status must be open, closed or cancelled' });
    if (!symbol) return rejected.push({ index, reason: 'symbol missing' });
    const openTime = time(e.open_time);
    if (!openTime) return rejected.push({ index, reason: 'open_time missing' });
    deals.push({
      positionId: position,
      symbol,
      side,
      volume: num(e.volume),
      openTime,
      openPrice: num(e.open_price),
      closeTime: status === 'closed' ? time(e.close_time) : null,
      closePrice: status === 'closed' ? num(e.close_price) : null,
      sl: level(e.sl),
      tp: level(e.tp),
      profit: num(e.profit),
      commission: num(e.commission),
      swap: num(e.swap),
      status,
    });
  });
  const login = b.login != null && String(b.login).trim() !== '' ? String(b.login).trim() : null;
  return { login, deals, rejected };
}

export function bearerToken(header: string | null): string | null {
  const m = header?.match(/^Bearer\s+(\S+)$/i);
  return m ? m[1] : null;
}
