import { describe, expect, it } from 'vitest';
import { generateToken, sha256Hex } from './token';

describe('ingest tokens', () => {
  it('are long, URL-safe and unique', () => {
    const a = generateToken();
    expect(a).toMatch(/^ebt_[A-Za-z0-9_-]{32}$/);
    expect(generateToken()).not.toBe(a);
  });

  it('hash with SHA-256 like the server does', async () => {
    expect(await sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });
});
