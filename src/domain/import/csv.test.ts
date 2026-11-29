import { describe, expect, it } from 'vitest';
import { mapHeader, parseAmount, parseBrokerCsv, parseBrokerTime, parseCsv } from './csv';

describe('parseCsv', () => {
  it('handles quotes, doubled quotes, CRLF and a BOM', () => {
    expect(parseCsv(String.fromCharCode(0xfeff) + 'a,"b, c","say ""hi"""\r\n1,2,3\r\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ]);
  });

  it('detects semicolon and tab delimiters', () => {
    expect(parseCsv('a;b;c\n1;2,5;3')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2,5', '3'],
    ]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('parseAmount', () => {
  it('reads US and European number formats', () => {
    expect(parseAmount('1,234.50')).toBe(1234.5);
    expect(parseAmount('1.234,50')).toBe(1234.5);
    expect(parseAmount('-12,5')).toBe(-12.5);
    expect(parseAmount('(7.00)')).toBe(-7);
    expect(parseAmount('$ 100')).toBe(100);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('n/a')).toBeNull();
  });
});

describe('parseBrokerTime', () => {
  it('treats server time as New York + 7h (GMT+2 winter, GMT+3 summer)', () => {
    expect(parseBrokerTime('2026-11-12 15:32:10', 'server')).toBe('2026-11-12T13:32:10.000Z');
    expect(parseBrokerTime('2026.07.01 16:30', 'server')).toBe('2026-07-01T13:30:00.000Z');
  });

  it('reads UTC, PH time, day-first and ISO with offset', () => {
    expect(parseBrokerTime('2026-11-12 13:32', 'utc')).toBe('2026-11-12T13:32:00.000Z');
    expect(parseBrokerTime('12.11.2026 21:32', 'ph')).toBe('2026-11-12T13:32:00.000Z');
    expect(parseBrokerTime('2026-11-12T13:32:00Z', 'server')).toBe('2026-11-12T13:32:00.000Z');
    expect(parseBrokerTime('11/12/2026 1:32 PM', 'utc')).toBe('2026-11-12T13:32:00.000Z');
    expect(parseBrokerTime('soon', 'utc')).toBeNull();
  });
});

describe('mapHeader', () => {
  it('reads the MT5 positions layout with repeated Time and Price columns', () => {
    const map = mapHeader([
      'Time',
      'Position',
      'Symbol',
      'Type',
      'Volume',
      'Price',
      'S / L',
      'T / P',
      'Time',
      'Price',
      'Commission',
      'Swap',
      'Profit',
    ]);
    expect(map).toEqual({
      openTime: 0,
      position: 1,
      symbol: 2,
      type: 3,
      volume: 4,
      openPrice: 5,
      sl: 6,
      tp: 7,
      closeTime: 8,
      closePrice: 9,
      commission: 10,
      swap: 11,
      profit: 12,
    });
  });

  it('reads a MetriX-style journal layout', () => {
    const map = mapHeader([
      'Ticket',
      'Open',
      'Type',
      'Volume',
      'Symbol',
      'Price',
      'SL',
      'TP',
      'Close',
      'Price',
      'Swap',
      'Commissions',
      'Profit',
      'Pips',
      'Trade duration in seconds',
    ]);
    expect(map).toMatchObject({
      position: 0,
      openTime: 1,
      type: 2,
      volume: 3,
      symbol: 4,
      openPrice: 5,
      sl: 6,
      tp: 7,
      closeTime: 8,
      closePrice: 9,
      swap: 10,
      commission: 11,
      profit: 12,
    });
  });
});

describe('parseBrokerCsv', () => {
  const metrix = [
    'Ticket,Open,Type,Volume,Symbol,Price,SL,TP,Close,Price,Swap,Commissions,Profit,Pips,Trade duration in seconds',
    '51234567,2026-11-12 15:32:05,sell,1.00,XAUUSD,4012.50,4022.50,3992.50,2026-11-12 17:05:12,3992.50,0.00,-5.00,2000.00,200.0,5587',
    '51234568,2026-11-13 15:40:00,buy,1.25,XAUUSD,4001.00,3993.00,4017.00,2026-11-13 16:10:00,3993.00,0.00,-6.25,-1000.00,-80.0,1800',
    'Total,,,,,,,,,,0,-11.25,1000,,',
  ].join('\n');

  it('turns MetriX rows into deals in UTC and skips summary rows', () => {
    const r = parseBrokerCsv(metrix, 'server');
    expect(r.error).toBeNull();
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0].deal).toEqual({
      positionId: '51234567',
      symbol: 'XAUUSD',
      side: 'sell',
      volume: 1,
      openTime: '2026-11-12T13:32:05.000Z',
      openPrice: 4012.5,
      closeTime: '2026-11-12T15:05:12.000Z',
      closePrice: 3992.5,
      sl: 4022.5,
      tp: 3992.5,
      profit: 2000,
      commission: -5,
      swap: 0,
      status: 'closed',
    });
  });

  it('finds the header after title rows and handles semicolon files with decimal commas', () => {
    const text = [
      'Trade History Report',
      'Account: 1510234567',
      'Time;Position;Symbol;Type;Volume;Price;S / L;T / P;Time;Price;Commission;Swap;Profit',
      '2026.11.12 15:32:05;51234567;XAUUSD;sell;1;4012,50;4022,50;3992,50;2026.11.12 17:05:12;3992,50;-5,00;0,00;2 000,00',
    ].join('\n');
    const r = parseBrokerCsv(text, 'server');
    expect(r.rows[0].deal).toMatchObject({
      positionId: '51234567',
      openPrice: 4012.5,
      profit: 2000,
    });
  });

  it('reads a real MetriX export (semicolons, quoted times, 0 = no SL/TP)', () => {
    const text = [
      'Ticket;Open;Type;Volume;Symbol;Price;SL;TP;Close;Price;Swap;Commissions;Profit;Pips;"Trade duration in seconds"',
      '114080575;"2022-02-25 14:05:35";sell;10.00;BTCUSD;38878.28;0;0;"2022-02-25 14:06:03";38835.23;0;-15.55;430.5;43.05;28',
      '114062187;"2022-02-25 13:09:37";buy;1.00;US30.cash;32916.1;0;0;"2022-02-25 13:10:29";32922.2;0;-3.29;61;6.1;52',
    ].join('\n');
    const r = parseBrokerCsv(text, 'server');
    expect(r.rows.map((x) => x.error)).toEqual([null, null]);
    expect(r.rows[1].deal).toMatchObject({
      positionId: '114062187',
      side: 'buy',
      symbol: 'US30.cash',
      openTime: '2022-02-25T11:09:37.000Z',
      sl: null,
      tp: null,
      commission: -3.29,
      profit: 61,
      status: 'closed',
    });
  });

  it('reports rows it cannot read instead of guessing', () => {
    const r = parseBrokerCsv(
      'Ticket,Open,Type,Symbol\n1,2026-11-12 10:00,balance,XAUUSD\n2,yesterday,buy,XAUUSD',
      'utc',
    );
    expect(r.rows.map((x) => x.error)).toEqual([
      'Not a buy or sell: "balance"',
      'Unreadable open time "yesterday"',
    ]);
  });

  it('explains when no header can be found', () => {
    expect(parseBrokerCsv('just,some,text', 'utc').error).toMatch(/header row/);
  });
});
