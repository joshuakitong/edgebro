import { describe, expect, it } from 'vitest';
import { pickDefaultAccountId } from './defaultAccount';

const a = { id: 'a', archived: false };
const b = { id: 'b', archived: false };
const archived = { id: 'z', archived: true };

describe('pickDefaultAccountId', () => {
  it('uses the most recent entry account when it is active', () => {
    expect(pickDefaultAccountId([a, b], 'b')).toBe('b');
  });

  it('falls back to the first active account when there is no recent entry', () => {
    expect(pickDefaultAccountId([a, b], null)).toBe('a');
  });

  it('skips a most-recent account that has since been archived', () => {
    expect(pickDefaultAccountId([archived, b], 'z')).toBe('b');
  });

  it('returns null when there are no active accounts', () => {
    expect(pickDefaultAccountId([archived], null)).toBeNull();
    expect(pickDefaultAccountId([], null)).toBeNull();
  });
});
