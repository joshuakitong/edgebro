import { describe, expect, it } from 'vitest';
import { isAuthorizedEmail } from './allowlist';

describe('isAuthorizedEmail', () => {
  it('accepts the allowlisted email', () => {
    expect(isAuthorizedEmail('joshuakitong@gmail.com')).toBe(true);
  });

  it('rejects any other email', () => {
    expect(isAuthorizedEmail('someone.else@gmail.com')).toBe(false);
  });

  it('rejects null, undefined and empty string', () => {
    expect(isAuthorizedEmail(null)).toBe(false);
    expect(isAuthorizedEmail(undefined)).toBe(false);
    expect(isAuthorizedEmail('')).toBe(false);
  });
});
