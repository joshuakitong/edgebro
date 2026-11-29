import { NY_TZ, PH_TZ, zonedToUtc } from '../time';
import type { Direction } from '../trade';
import type { Deal } from './match';

/** RFC 4180-ish parser: quoted fields, doubled quotes, CRLF, auto-detected delimiter. */
export function parseCsv(text: string): string[][] {
  const clean = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const firstLine = clean.split(/\r?\n/).find((l) => l.trim() !== '') ?? '';
  const delimiter = [';', '\t', ','].reduce((best, d) =>
    firstLine.split(d).length > firstLine.split(best).length ? d : best,
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === delimiter) {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && clean[i + 1] === '\n') i++;
      row.push(field);
      if (row.some((f) => f.trim() !== '')) rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((f) => f.trim()));
}

export type FileTimeZone = 'server' | 'utc' | 'ph';

export const FILE_TIME_ZONES: Record<FileTimeZone, string> = {
  server: 'FTMO server time (GMT+2 / +3)',
  utc: 'UTC',
  ph: 'Philippine time',
};

const DATE_PATTERNS: { re: RegExp; order: 'ymd' | 'dmy' | 'mdy' }[] = [
  { re: /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/, order: 'ymd' },
  { re: /^(\d{1,2})\.(\d{1,2})\.(\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?/, order: 'dmy' },
  {
    re: /^(\d{1,2})\/(\d{1,2})\/(\d{4})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i,
    order: 'mdy',
  },
];

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Parses a broker timestamp into UTC. "Server time" is the common MT5 convention of New York
 * time + 7 hours, which is GMT+2 in winter and GMT+3 while the US is on daylight time.
 */
export function parseBrokerTime(value: string, zone: FileTimeZone): string | null {
  const v = value.trim();
  if (!v) return null;
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(v) && !Number.isNaN(Date.parse(v))) {
    return new Date(v).toISOString();
  }
  for (const { re, order } of DATE_PATTERNS) {
    const m = v.match(re);
    if (!m) continue;
    let [y, mo, d] =
      order === 'ymd'
        ? [+m[1], +m[2], +m[3]]
        : order === 'dmy'
          ? [+m[3], +m[2], +m[1]]
          : [+m[3], +m[1], +m[2]];
    let h = +m[4];
    const min = +m[5];
    const sec = m[6] ? +m[6] : 0;
    const ampm = m[7]?.toUpperCase();
    if (ampm === 'PM' && h < 12) h += 12;
    if (ampm === 'AM' && h === 12) h = 0;
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    if (zone === 'utc') return new Date(Date.UTC(y, mo - 1, d, h, min, sec)).toISOString();
    if (zone === 'ph') {
      const iso = zonedToUtc(`${y}-${pad(mo)}-${pad(d)}`, `${pad(h)}:${pad(min)}`, PH_TZ);
      return new Date(new Date(iso).getTime() + sec * 1000).toISOString();
    }
    const ny = new Date(Date.UTC(y, mo - 1, d, h, min, sec) - 7 * 3_600_000);
    [y, mo, d] = [ny.getUTCFullYear(), ny.getUTCMonth() + 1, ny.getUTCDate()];
    const iso = zonedToUtc(
      `${y}-${pad(mo)}-${pad(d)}`,
      `${pad(ny.getUTCHours())}:${pad(ny.getUTCMinutes())}`,
      NY_TZ,
    );
    return new Date(new Date(iso).getTime() + ny.getUTCSeconds() * 1000).toISOString();
  }
  return null;
}

/** "1,234.50", "1 234,50", "-12,5", "(12.50)" → number. */
export function parseAmount(value: string | undefined): number | null {
  if (value == null) return null;
  let v = value.trim().replace(/[\s$€£]/g, '');
  if (!v || v === '-') return null;
  let negative = false;
  if (/^\(.*\)$/.test(v)) {
    negative = true;
    v = v.slice(1, -1);
  }
  const lastComma = v.lastIndexOf(',');
  const lastDot = v.lastIndexOf('.');
  if (lastComma > lastDot) v = v.replace(/\./g, '').replace(',', '.');
  else v = v.replace(/,/g, '');
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

type Field =
  | 'position'
  | 'openTime'
  | 'closeTime'
  | 'type'
  | 'volume'
  | 'symbol'
  | 'openPrice'
  | 'closePrice'
  | 'sl'
  | 'tp'
  | 'commission'
  | 'swap'
  | 'profit';

const norm = (h: string) => h.toLowerCase().replace(/[^a-z]/g, '');

const ALIASES: Record<string, Field> = {
  ticket: 'position',
  position: 'position',
  positionid: 'position',
  order: 'position',
  deal: 'position',
  id: 'position',
  open: 'openTime',
  opentime: 'openTime',
  opendate: 'openTime',
  timeopen: 'openTime',
  close: 'closeTime',
  closetime: 'closeTime',
  closedate: 'closeTime',
  timeclose: 'closeTime',
  type: 'type',
  direction: 'type',
  side: 'type',
  volume: 'volume',
  lots: 'volume',
  size: 'volume',
  symbol: 'symbol',
  instrument: 'symbol',
  openprice: 'openPrice',
  entryprice: 'openPrice',
  closeprice: 'closePrice',
  exitprice: 'closePrice',
  sl: 'sl',
  stoploss: 'sl',
  tp: 'tp',
  takeprofit: 'tp',
  commission: 'commission',
  commissions: 'commission',
  fee: 'commission',
  fees: 'commission',
  swap: 'swap',
  swaps: 'swap',
  profit: 'profit',
  pl: 'profit',
  pnl: 'profit',
  netprofit: 'profit',
};

/**
 * Maps header cells to fields. Positional duplicates follow the MT5 layout: the first "Time"
 * is the open, the second the close; the first "Price" is the open, the second the close.
 */
export function mapHeader(header: string[]): Partial<Record<Field, number>> {
  const out: Partial<Record<Field, number>> = {};
  let times = 0;
  let prices = 0;
  header.forEach((cell, i) => {
    const key = norm(cell);
    if (key === 'time' || key === 'date' || key === 'datetime') {
      const f: Field = times++ === 0 ? 'openTime' : 'closeTime';
      if (out[f] == null) out[f] = i;
      return;
    }
    if (key === 'price') {
      const f: Field = prices++ === 0 ? 'openPrice' : 'closePrice';
      if (out[f] == null) out[f] = i;
      return;
    }
    const f = ALIASES[key];
    if (f && out[f] == null) out[f] = i;
  });
  return out;
}

const REQUIRED: Field[] = ['position', 'openTime', 'type', 'symbol'];

export function findHeader(
  rows: string[][],
): { index: number; map: Partial<Record<Field, number>> } | null {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const map = mapHeader(rows[i]);
    if (REQUIRED.every((f) => map[f] != null)) return { index: i, map };
  }
  return null;
}

export function parseSide(value: string): { side: Direction; pending: boolean } | null {
  const v = value.trim().toLowerCase();
  const side = v.startsWith('buy') ? 'buy' : v.startsWith('sell') ? 'sell' : null;
  if (!side) return null;
  return { side, pending: /limit|stop/.test(v) };
}

export interface ParsedRow {
  line: number;
  deal: Deal | null;
  error: string | null;
  raw: Record<string, string>;
}

export interface ParseResult {
  rows: ParsedRow[];
  columns: string[];
  error: string | null;
}

export function parseBrokerCsv(text: string, zone: FileTimeZone): ParseResult {
  const table = parseCsv(text);
  const header = findHeader(table);
  if (!header) {
    return {
      rows: [],
      columns: [],
      error:
        'Could not find a header row with ticket/position, open time, type and symbol columns.',
    };
  }
  const { index, map } = header;
  const columns = table[index];
  const rows: ParsedRow[] = [];
  for (let i = index + 1; i < table.length; i++) {
    const cells = table[i];
    const get = (f: Field) => (map[f] != null ? (cells[map[f]!] ?? '') : '');
    const raw = Object.fromEntries(columns.map((c, j) => [c || `col${j}`, cells[j] ?? '']));
    const position = get('position');
    if (!position || !/\d/.test(position)) continue;
    const side = parseSide(get('type'));
    if (!side) {
      rows.push({ line: i + 1, deal: null, error: `Not a buy or sell: "${get('type')}"`, raw });
      continue;
    }
    const openTime = parseBrokerTime(get('openTime'), zone);
    if (!openTime) {
      rows.push({
        line: i + 1,
        deal: null,
        error: `Unreadable open time "${get('openTime')}"`,
        raw,
      });
      continue;
    }
    const closeTime = parseBrokerTime(get('closeTime'), zone);
    const closePrice = parseAmount(get('closePrice'));
    const zero = (n: number | null) => (n === 0 ? null : n);
    rows.push({
      line: i + 1,
      error: null,
      raw,
      deal: {
        positionId: position.replace(/\D/g, ''),
        symbol: get('symbol'),
        side: side.side,
        volume: parseAmount(get('volume')),
        openTime,
        openPrice: parseAmount(get('openPrice')),
        closeTime,
        closePrice,
        sl: zero(parseAmount(get('sl'))),
        tp: zero(parseAmount(get('tp'))),
        profit: parseAmount(get('profit')),
        commission: parseAmount(get('commission')),
        swap: parseAmount(get('swap')),
        status: closeTime && closePrice != null ? 'closed' : side.pending ? 'cancelled' : 'open',
      },
    });
  }
  return { rows, columns, error: null };
}
