import type { Bias, Direction, OrderType, Result } from '../trade';

export interface ParsedCheckin {
  body: string;
}

export interface ParsedTrade {
  orderType: OrderType | null;
  direction: Direction | null;
  lot: number | null;
  entry: number | null;
  /** Keep writes SL/TP as distances; a value that looks like a price is kept as a price. */
  sl: { value: number; kind: 'dist' | 'price' } | null;
  tp: { value: number; kind: 'dist' | 'price' } | null;
  bias: Bias | null;
  poiTf: string | null;
  poiType: string | null;
  poiNote: string | null;
  secondaryPoi: string[];
  entryModel: string | null;
  confluences: string[];
  entriesExits: string | null;
  biasAligned: boolean | null;
  killzone: string | null;
  notes: string[];
  preJournal: string | null;
  postJournal: string | null;
  checkins: ParsedCheckin[];
  result: Result | null;
}

export interface ParsedEntry {
  title: string;
  date: string | null;
  htf: { tf: string; bias: Bias | null } | null;
  mtf: { tf: string; bias: Bias | null } | null;
  ltf: { tf: string; bias: Bias | null } | null;
  dayNote: string | null;
  trades: ParsedTrade[];
  warnings: string[];
}

const emptyTrade = (): ParsedTrade => ({
  orderType: null,
  direction: null,
  lot: null,
  entry: null,
  sl: null,
  tp: null,
  bias: null,
  poiTf: null,
  poiType: null,
  poiNote: null,
  secondaryPoi: [],
  entryModel: null,
  confluences: [],
  entriesExits: null,
  biasAligned: null,
  killzone: null,
  notes: [],
  preJournal: null,
  postJournal: null,
  checkins: [],
  result: null,
});

export function parseBias(v: string): Bias | null {
  const s = v.trim().toLowerCase();
  if (/^bull/.test(s) || s === 'up') return 'bullish';
  if (/^bear/.test(s) || s === 'down') return 'bearish';
  if (/^cons|^range|^sideways|^ranging/.test(s)) return 'consolidating';
  return null;
}

export function parseOrder(v: string): {
  orderType: OrderType | null;
  direction: Direction | null;
} {
  const s = v.trim().toLowerCase();
  if (/buy\s*limit|^bl$/.test(s)) return { orderType: 'buy_limit', direction: 'buy' };
  if (/sell\s*limit|^sl$/.test(s)) return { orderType: 'sell_limit', direction: 'sell' };
  const direction: Direction | null = /\bbuy|\blong/.test(s)
    ? 'buy'
    : /\bsell|\bshort/.test(s)
      ? 'sell'
      : null;
  if (/market|^me\b|execute|instant/.test(s) || direction)
    return { orderType: 'market', direction };
  return { orderType: null, direction: null };
}

export function parseResult(v: string): Result | null {
  const s = v
    .trim()
    .toLowerCase()
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (/cancel/.test(s)) return 'cancelled';
  if (/partial\s*(tp|profit)|ptp/.test(s)) return 'partial_tp';
  if (/partial\s*(sl|loss)|psl/.test(s)) return 'partial_sl';
  if (/^be\b|break ?even|breakeven/.test(s)) return 'be';
  if (/full ?tp|^tp\b|take profit|^win/.test(s)) return 'full_tp';
  if (/full ?sl|^sl\b|stop(ped)? ?(loss|out)?|^loss/.test(s)) return 'full_sl';
  return null;
}

const num = (v: string): number | null => {
  const m = v.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
};

const KNOWN_POI = ['OB', 'FVG', 'SZ', 'DZ', 'BB', 'IFVG', 'BPR'];
const TF_RE = /\b(\d{1,2}\s?(?:m|min|h|hr)|[DW]|daily|weekly)\b/i;

function normalizeTf(tf: string): string {
  const s = tf.toLowerCase().replace(/\s/g, '');
  if (s === 'd' || s === 'daily') return 'D';
  if (s === 'w' || s === 'weekly') return 'W';
  return s.replace(/min$/, 'm').replace(/hr$/, 'h');
}

export function parsePoi(v: string) {
  let rest = v;
  const secondary: string[] = [];
  rest = rest.replace(/FGZ\s*(0?\.\d+)/gi, (_, n: string) => {
    secondary.push(`FGZ ${n.startsWith('.') ? `0${n}` : n}`);
    return ' ';
  });
  const tfMatch = rest.match(TF_RE);
  const tf = tfMatch ? normalizeTf(tfMatch[1]) : null;
  if (tfMatch) rest = rest.replace(tfMatch[0], ' ');
  const typeMatch = rest.match(new RegExp(`\\b(${KNOWN_POI.join('|')})\\b`, 'i'));
  const type = typeMatch ? typeMatch[1].toUpperCase() : null;
  if (typeMatch) rest = rest.replace(typeMatch[0], ' ');
  const note = rest
    .replace(/[,+/&]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { tf, type, note: note || null, secondary };
}

const CONFLUENCE_ALIASES: Record<string, string> = {
  lq: 'Liquidity sweep',
  'lq sweep': 'Liquidity sweep',
  'liquidity sweep': 'Liquidity sweep',
  sweep: 'Liquidity sweep',
  ms: 'Market shift',
  mss: 'Market shift',
  'market shift': 'Market shift',
  choch: 'Market shift',
  displacement: 'Displacement',
  smt: 'SMT divergence',
};

export function parseConfluences(v: string): string[] {
  const out = new Set<string>();
  for (const part of v.split(/[+,/&]| and /i)) {
    const label = CONFLUENCE_ALIASES[part.trim().toLowerCase()];
    if (label) out.add(label);
  }
  return [...out];
}

export function parseKillzone(v: string): string | null {
  const s = v
    .trim()
    .toLowerCase()
    .replace(/[^a-z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s || /^(none|no|n a|outside)$/.test(s)) return null;
  if (/lunch/.test(s)) return 'NY lunch';
  if (/noon|pm session|afternoon/.test(s)) return 'NY noon';
  if (/ny|new york|open|nyo|am/.test(s)) return 'NY open';
  return v.trim();
}

const yes = (v: string) => /^(y|yes|true|✓|✔|ok|aligned|1)\b/i.test(v.trim());
const no = (v: string) => /^(n|no|false|✗|✘|x|not|0)\b/i.test(v.trim());

/** Recognized "key: value" heads, matched after stripping bullets. */
type Key =
  | 'trend'
  | 'htf'
  | 'mtf'
  | 'ltf'
  | 'daynote'
  | 'trade'
  | 'ta'
  | 'O'
  | 'LS'
  | 'E'
  | 'SL'
  | 'TP'
  | 'B'
  | 'POI'
  | 'EM'
  | 'EE'
  | 'HTFC'
  | 'KZ'
  | 'RR'
  | 'R'
  | 'notes'
  | 'pre'
  | 'checkin'
  | 'result'
  | 'post';

function headOf(line: string): { key: Key; tf?: string; value: string; raw: string } | null {
  const clean = line.replace(/^\s*(?:[-*•–]\s*)?/, '');
  const tfBias = clean.match(
    /^(HTF|MTF|LTF)\s*(?:\(\s*([^)]+?)\s*\))?\s*-?\s*bias\s*[:=-]?\s*(.*)$/i,
  );
  if (tfBias) {
    return {
      key: tfBias[1].toLowerCase() as Key,
      tf: tfBias[2] ? normalizeTf(tfBias[2]) : undefined,
      value: tfBias[3],
      raw: clean,
    };
  }
  const m = clean.match(/^([A-Za-z0-9 .'()-]{1,24}?)\s*:\s*(.*)$/);
  if (!m) return null;
  const k = m[1].trim().toLowerCase();
  const value = m[2];
  const map: Record<string, Key> = {
    'trend bias': 'trend',
    trend: 'trend',
    note: 'daynote',
    'day note': 'daynote',
    trade: 'trade',
    ta: 'ta',
    o: 'O',
    order: 'O',
    ls: 'LS',
    lot: 'LS',
    lots: 'LS',
    e: 'E',
    entry: 'E',
    sl: 'SL',
    tp: 'TP',
    b: 'B',
    bias: 'B',
    poi: 'POI',
    em: 'EM',
    ee: 'EE',
    htfc: 'HTFC',
    kz: 'KZ',
    killzone: 'KZ',
    rr: 'RR',
    r: 'R',
    rating: 'R',
    notes: 'notes',
    'pre-journal': 'pre',
    'pre journal': 'pre',
    prejournal: 'pre',
    result: 'result',
    'post-journal': 'post',
    'post journal': 'post',
    postjournal: 'post',
  };
  if (map[k]) return { key: map[k], value, raw: clean };
  if (/check-?\s?in/.test(k)) return { key: 'checkin', value, raw: clean };
  return null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/** Reads a date from a note title like "Nov 12", "November 12, 2026", "11/12/2026" or "2026-11-12". */
export function dateFromTitle(title: string, fallbackYear: number): string | null {
  const pad = (n: number) => String(n).padStart(2, '0');
  const iso = title.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return `${iso[1]}-${pad(+iso[2])}-${pad(+iso[3])}`;
  const named = title.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/);
  if (named) {
    const mo = MONTHS.indexOf(named[1].slice(0, 3).toLowerCase());
    if (mo >= 0) return `${named[3] ?? fallbackYear}-${pad(mo + 1)}-${pad(+named[2])}`;
  }
  const slash = title.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (slash) {
    const y = slash[3] ? (slash[3].length === 2 ? 2000 + +slash[3] : +slash[3]) : fallbackYear;
    return `${y}-${pad(+slash[1])}-${pad(+slash[2])}`;
  }
  return null;
}

export function parseKeepNote(
  title: string,
  text: string,
  fallbackDate: Date = new Date(),
): ParsedEntry {
  const entry: ParsedEntry = {
    title,
    date: dateFromTitle(title, fallbackDate.getUTCFullYear()),
    htf: null,
    mtf: null,
    ltf: null,
    dayNote: null,
    trades: [],
    warnings: [],
  };
  let trade: ParsedTrade | null = null;
  let append: ((text: string) => void) | null = null;
  const current = () => {
    if (!trade) {
      trade = emptyTrade();
      entry.trades.push(trade);
    }
    return trade;
  };
  const textField =
    (set: (t: ParsedTrade, v: string) => void, get: (t: ParsedTrade) => string | null) =>
    (t: ParsedTrade, first: string) => {
      set(t, first.trim());
      append = (more) => set(t, [get(t), more].filter(Boolean).join('\n'));
    };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line.trim()) continue;
    const head = headOf(line);

    if (!head) {
      if (append) append(line.trim());
      else if (trade) (trade as ParsedTrade).notes.push(line.trim());
      else entry.dayNote = [entry.dayNote, line.trim()].filter(Boolean).join('\n');
      continue;
    }
    append = null;
    const v = head.value.trim();

    switch (head.key) {
      case 'trend':
      case 'ta':
        break;
      case 'htf':
      case 'mtf':
      case 'ltf': {
        const bias = parseBias(v);
        if (v && !bias) entry.warnings.push(`Unread ${head.key.toUpperCase()} bias "${v}"`);
        entry[head.key] = {
          tf: head.tf ?? { htf: '4h', mtf: '1h', ltf: '15m' }[head.key],
          bias,
        };
        break;
      }
      case 'daynote':
        if (trade) {
          const t = trade as ParsedTrade;
          t.notes.push(v);
          append = (more) => t.notes.push(more);
        } else {
          entry.dayNote = [entry.dayNote, v].filter(Boolean).join('\n') || null;
          append = (more) => (entry.dayNote = [entry.dayNote, more].filter(Boolean).join('\n'));
        }
        break;
      case 'trade':
        trade = emptyTrade();
        entry.trades.push(trade);
        if (v) trade.notes.push(v);
        break;
      case 'O': {
        const o = parseOrder(v);
        const t = current();
        t.orderType = o.orderType;
        t.direction = o.direction;
        if (v && !o.orderType) entry.warnings.push(`Unread order type "${v}"`);
        break;
      }
      case 'LS':
        current().lot = num(v);
        break;
      case 'E':
        current().entry = num(v);
        break;
      case 'SL':
      case 'TP': {
        const t = current();
        const n = num(v);
        if (n == null) {
          if (v) t.notes.push(`${head.key}: ${v}`);
          break;
        }
        const looksLikePrice = t.entry != null ? n > t.entry * 0.5 : n > 500;
        const level = {
          value: Math.abs(n),
          kind: looksLikePrice ? ('price' as const) : ('dist' as const),
        };
        if (head.key === 'SL') t.sl = level;
        else t.tp = level;
        break;
      }
      case 'B': {
        const t = current();
        t.bias = parseBias(v);
        if (v && !t.bias) entry.warnings.push(`Unread trade bias "${v}"`);
        break;
      }
      case 'POI': {
        const t = current();
        const p = parsePoi(v);
        t.poiTf = p.tf;
        t.poiType = p.type;
        t.poiNote = p.note;
        t.secondaryPoi = p.secondary;
        break;
      }
      case 'EM': {
        const t = current();
        t.confluences = parseConfluences(v);
        textField(
          (x, s) => (x.entryModel = s || null),
          (x) => x.entryModel,
        )(t, v);
        break;
      }
      case 'EE':
        textField(
          (x, s) => (x.entriesExits = s || null),
          (x) => x.entriesExits,
        )(current(), v);
        break;
      case 'HTFC': {
        const t = current();
        t.biasAligned = yes(v) ? true : no(v) ? false : null;
        if (v && t.biasAligned == null) t.notes.push(`HTFC: ${v}`);
        break;
      }
      case 'KZ':
        current().killzone = parseKillzone(v);
        break;
      case 'RR':
        break;
      case 'R':
        if (v) current().notes.push(`Keep rating: ${v}`);
        break;
      case 'notes': {
        const t = current();
        if (v) t.notes.push(v);
        append = (more) => t.notes.push(more);
        break;
      }
      case 'pre':
        textField(
          (x, s) => (x.preJournal = s || null),
          (x) => x.preJournal,
        )(current(), v);
        break;
      case 'post':
        textField(
          (x, s) => (x.postJournal = s || null),
          (x) => x.postJournal,
        )(current(), v);
        break;
      case 'checkin': {
        const t = current();
        const c: ParsedCheckin = { body: v };
        t.checkins.push(c);
        append = (more) => (c.body = [c.body, more].filter(Boolean).join('\n'));
        break;
      }
      case 'result': {
        const t = current();
        t.result = parseResult(v);
        if (v && !t.result) entry.warnings.push(`Unread result "${v}"`);
        break;
      }
    }
  }

  entry.trades = entry.trades.filter(
    (t) => t.entry != null || t.orderType != null || t.result != null || t.preJournal != null,
  );
  entry.trades.forEach((t, i) => {
    t.checkins = t.checkins.filter((c) => c.body.trim() !== '');
    if (!t.direction) entry.warnings.push(`Trade ${i + 1}: buy or sell is missing`);
    if (t.entry == null) entry.warnings.push(`Trade ${i + 1}: entry price is missing`);
  });
  if (!entry.date) entry.warnings.push('No date in the title; pick one');
  return entry;
}

export interface KeepTakeoutNote {
  title?: string;
  textContent?: string;
  createdTimestampUsec?: number;
  userEditedTimestampUsec?: number;
  isTrashed?: boolean;
}

/** One Google Takeout Keep JSON file → a parsed entry, or null for trashed / empty notes. */
export function parseTakeoutNote(json: KeepTakeoutNote): ParsedEntry | null {
  if (json.isTrashed || !json.textContent?.trim()) return null;
  const created = json.createdTimestampUsec
    ? new Date(json.createdTimestampUsec / 1000)
    : new Date();
  const entry = parseKeepNote(json.title ?? '', json.textContent, created);
  if (!entry.date && json.createdTimestampUsec) {
    const d = created;
    entry.date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    entry.warnings = entry.warnings.filter((w) => !w.startsWith('No date'));
    entry.warnings.push('Date taken from when the note was created; check it');
  }
  return entry;
}
