import { describe, expect, it } from 'vitest';
import {
  daysBetween,
  shiftIsoDays,
  dateIn,
  durationLabel,
  formatDay,
  formatTimePair,
  groupByMonth,
  timeIn,
  todayPH,
  zonedToUtc,
} from './time';

describe('time', () => {
  it('takes the PH date, not the UTC date', () => {
    expect(todayPH(new Date('2026-11-12T17:30:00Z'))).toBe('2026-11-13');
    expect(todayPH(new Date('2026-11-12T15:30:00Z'))).toBe('2026-11-12');
  });

  it('converts PH wall-clock time to UTC (UTC+8, no DST)', () => {
    expect(zonedToUtc('2026-11-12', '21:30')).toBe('2026-11-12T13:30:00.000Z');
    expect(zonedToUtc('2026-11-13', '02:15')).toBe('2026-11-12T18:15:00.000Z');
  });

  it('converts NY wall-clock time across DST', () => {
    expect(zonedToUtc('2026-07-01', '09:30', 'America/New_York')).toBe('2026-07-01T13:30:00.000Z');
    expect(zonedToUtc('2026-12-01', '09:30', 'America/New_York')).toBe('2026-12-01T14:30:00.000Z');
  });

  it('round-trips through dateIn/timeIn', () => {
    const iso = zonedToUtc('2026-11-12', '21:30');
    expect(dateIn(new Date(iso))).toBe('2026-11-12');
    expect(timeIn(new Date(iso))).toBe('21:30');
  });

  it('shows PH time with NY time alongside', () => {
    expect(formatTimePair('2026-11-12T13:30:00Z')).toBe('9:30 PM PHT · 8:30 AM NY');
    expect(formatTimePair(null)).toBe('-');
  });

  it('formats a calendar day without shifting it', () => {
    expect(formatDay('2026-11-12')).toBe('Thu, Nov 12, 2026');
  });

  it('groups days by month, keeping order', () => {
    const groups = groupByMonth([
      { date: '2026-11-13' },
      { date: '2026-11-12' },
      { date: '2026-10-30' },
    ]);
    expect(groups.map(([m, rows]) => [m, rows.length])).toEqual([
      ['November 2026', 2],
      ['October 2026', 1],
    ]);
  });

  it('labels durations', () => {
    expect(durationLabel('2026-11-12T13:30:00Z', '2026-11-12T14:05:00Z')).toBe('35m');
    expect(durationLabel('2026-11-12T13:30:00Z', '2026-11-12T16:30:00Z')).toBe('3h');
    expect(durationLabel('2026-11-12T13:30:00Z', null)).toBeNull();
  });
});

describe('moving a day', () => {
  it('counts whole days between dates, across months and years', () => {
    expect(daysBetween('2026-12-04', '2026-02-04')).toBe(-303);
    expect(daysBetween('2025-12-31', '2026-01-01')).toBe(1);
    expect(daysBetween('2026-02-04', '2026-02-04')).toBe(0);
  });

  it('shifts a timestamp by whole days and keeps the PH time of day', () => {
    const iso = zonedToUtc('2026-12-04', '21:30');
    const moved = shiftIsoDays(iso, daysBetween('2026-12-04', '2026-02-04'));
    expect(moved).toBe(zonedToUtc('2026-02-04', '21:30'));
  });
});
