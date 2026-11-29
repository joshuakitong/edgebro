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

describe('tags', () => {
  it('seeds the presets once and never again', async () => {
    const count = () =>
      asUser(db, OWNER, async (tx) => {
        await tx.query('select public.ensure_default_tags()');
        return (await tx.query<{ n: number }>('select count(*)::int as n from public.tags')).rows[0]
          .n;
      });
    const first = await count();
    expect(first).toBe(36);
    await asUser(db, OWNER, (tx) =>
      tx.query("update public.tags set archived = true where label = 'Bored'"),
    );
    expect(await count()).toBe(36);
  });

  it('does not seed for a stranger', async () => {
    const { rows } = await asUser(db, STRANGER, async (tx) => {
      await tx.query('select public.ensure_default_tags()');
      return tx.query('select * from public.tags');
    });
    expect(rows).toHaveLength(0);
  });

  it('rejects a duplicate label within a kind regardless of case', async () => {
    await expect(
      asUser(db, OWNER, (tx) =>
        tx.query("insert into public.tags (kind, label) values ('emotion', 'calm')"),
      ),
    ).rejects.toThrow(/duplicate key/);
  });
});

describe('trading_days', () => {
  it('allows one live and one backtest day per account and date', async () => {
    await asUser(db, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('Days', 'personal') returning id",
      );
      const account = acc.rows[0].id;
      const insert = (backtest: boolean) =>
        tx.query(
          'insert into public.trading_days (account_id, date, is_backtest) values ($1, $2, $3) on conflict (account_id, date, is_backtest) do nothing returning id',
          [account, '2026-11-12', backtest],
        );
      expect((await insert(false)).rows).toHaveLength(1);
      expect((await insert(true)).rows).toHaveLength(1);
      expect((await insert(false)).rows).toHaveLength(0);
    });
  });

  it('defaults the bias timeframes to 4h / 1h / 15m', async () => {
    const { rows } = await asUser(db, OWNER, (tx) =>
      tx.query<{ htf_tf: string; mtf_tf: string; ltf_tf: string }>(
        'select htf_tf, mtf_tf, ltf_tf from public.trading_days limit 1',
      ),
    );
    expect(rows[0]).toEqual({ htf_tf: '4h', mtf_tf: '1h', ltf_tf: '15m' });
  });

  it('deletes days with their account', async () => {
    const { rows } = await asUser(db, OWNER, async (tx) => {
      await tx.query("delete from public.accounts where name = 'Days'");
      return tx.query('select * from public.trading_days');
    });
    expect(rows).toHaveLength(0);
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
