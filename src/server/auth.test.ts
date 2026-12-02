import { describe, expect, it } from 'vitest';
import { bearerToken } from './auth';

describe('bearerToken', () => {
  it('reads a bearer token', () => {
    expect(bearerToken('Bearer abc')).toBe('abc');
    expect(bearerToken('Basic x')).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });
});
