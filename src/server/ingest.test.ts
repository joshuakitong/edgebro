import { describe, expect, it } from 'vitest';
import { bearerToken, parseIngestPayload } from './ingest';

const closed = {
  position_id: 51234567,
  symbol: 'XAUUSD',
  side: 'sell',
  volume: 1,
  open_time: 1794490325,
  open_price: 4012.5,
  close_time: 1794495912,
  close_price: 3992.5,
  sl: 4022.5,
  tp: 0,
  profit: 2000,
  commission: -5,
  swap: 0,
  status: 'closed',
};

describe('parseIngestPayload', () => {
  it('turns EA events into deals with UTC times and 0 levels as unset', () => {
    const p = parseIngestPayload({ login: 1510234567, events: [closed] });
    expect(p.login).toBe('1510234567');
    expect(p.rejected).toEqual([]);
    expect(p.deals[0]).toEqual({
      positionId: '51234567',
      symbol: 'XAUUSD',
      side: 'sell',
      volume: 1,
      openTime: '2026-11-12T13:32:05.000Z',
      openPrice: 4012.5,
      closeTime: '2026-11-12T15:05:12.000Z',
      closePrice: 3992.5,
      sl: 4022.5,
      tp: null,
      profit: 2000,
      commission: -5,
      swap: 0,
      status: 'closed',
    });
  });

  it('drops close fields on open and cancelled events', () => {
    const p = parseIngestPayload({ events: [{ ...closed, status: 'cancelled' }] });
    expect([p.deals[0].closeTime, p.deals[0].closePrice, p.login]).toEqual([null, null, null]);
  });

  it('rejects bad events individually and bad bodies outright', () => {
    const p = parseIngestPayload({
      events: [{ ...closed, side: 'hold' }, { ...closed, open_time: 0 }, null, closed],
    });
    expect(p.deals).toHaveLength(1);
    expect(p.rejected.map((r) => r.reason)).toEqual([
      'side must be buy or sell',
      'open_time missing',
      'position_id missing',
    ]);
    expect(() => parseIngestPayload(null)).toThrow(/JSON object/);
    expect(() => parseIngestPayload({ events: 'x' })).toThrow(/events/);
    expect(() => parseIngestPayload({ events: new Array(1001).fill(closed) })).toThrow(/At most/);
  });
});

describe('bearerToken', () => {
  it('reads a bearer token', () => {
    expect(bearerToken('Bearer ebt_abc')).toBe('ebt_abc');
    expect(bearerToken('Basic x')).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });
});
