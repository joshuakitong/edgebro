// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { asUser, freshDb, OWNER, STRANGER } from './test/db.ts';

let db: PGlite;

beforeAll(async () => {
  db = await freshDb();
}, 60_000);

describe('migrations', () => {
  it('apply cleanly from zero', async () => {
    const { rows } = await db.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema = 'public'",
    );
    expect(rows[0].n).toBeGreaterThan(0);
  });

  it('is_authorized_user() accepts only the allowlisted email', async () => {
    const owner = await asUser(db, OWNER, (tx) =>
      tx.query<{ ok: boolean }>('select public.is_authorized_user() as ok'),
    );
    const stranger = await asUser(db, STRANGER, (tx) =>
      tx.query<{ ok: boolean }>('select public.is_authorized_user() as ok'),
    );
    expect(owner.rows[0].ok).toBe(true);
    expect(stranger.rows[0].ok).toBe(false);
  });
});

describe('accounts RLS', () => {
  it('lets the owner insert and read their own accounts', async () => {
    await asUser(db, OWNER, (tx) =>
      tx.query("insert into public.accounts (name, type) values ('FTMO 100k', 'ftmo_phase1')"),
    );
    const { rows } = await asUser(db, OWNER, (tx) =>
      tx.query<{ name: string; user_id: string }>('select name, user_id from public.accounts'),
    );
    expect(rows).toEqual([{ name: 'FTMO 100k', user_id: OWNER.id }]);
  });

  it('hides the owner rows from anyone else and blocks their writes', async () => {
    const { rows } = await asUser(db, STRANGER, (tx) => tx.query('select * from public.accounts'));
    expect(rows).toHaveLength(0);

    await expect(
      asUser(db, STRANGER, (tx) =>
        tx.query("insert into public.accounts (name, type) values ('x', 'personal')"),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('rejects an unknown account type', async () => {
    await expect(
      asUser(db, OWNER, (tx) =>
        tx.query("insert into public.accounts (name, type) values ('x', 'crypto')"),
      ),
    ).rejects.toThrow(/check constraint/);
  });
});
