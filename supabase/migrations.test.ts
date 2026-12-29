// @vitest-environment node
import { beforeAll, describe, expect, it } from 'vitest';
import type { PGlite, Transaction } from '@electric-sql/pglite';
import { applyMigration, asUser, freshDb, OWNER, STRANGER } from './test/db.ts';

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
    expect(first).toBe(38);
    await asUser(db, OWNER, (tx) =>
      tx.query("update public.tags set archived = true where label = 'Bored'"),
    );
    expect(await count()).toBe(38);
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
  it('keeps one day per account and date, its mode taken from the account type', async () => {
    await asUser(db, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('Days', 'personal'), ('BT', 'backtest') returning id",
      );
      const [live, bt] = acc.rows.map((r) => r.id);
      const insert = (account: string, backtest: boolean) =>
        tx.query<{ is_backtest: boolean }>(
          'insert into public.trading_days (account_id, date, is_backtest) values ($1, $2, $3) on conflict (account_id, date, is_backtest) do nothing returning is_backtest',
          [account, '2026-11-12', backtest],
        );
      // A backtest flag on a live account is overridden, so it hits the existing live day.
      expect((await insert(live, false)).rows).toEqual([{ is_backtest: false }]);
      expect((await insert(live, true)).rows).toHaveLength(0);
      expect((await insert(bt, false)).rows).toEqual([{ is_backtest: true }]);
    });
  });

  it('refuses to switch an account between live and backtest once it has entries', async () => {
    await expect(
      asUser(db, OWNER, (tx) =>
        tx.query("update public.accounts set type = 'backtest' where name = 'Days'"),
      ),
    ).rejects.toThrow(/can't switch between backtest and live/);
    await asUser(db, OWNER, async (tx) => {
      await tx.query("insert into public.accounts (name, type) values ('Empty', 'personal')");
      await tx.query("update public.accounts set type = 'backtest' where name = 'Empty'");
    });
  });

  it('deletes days with their account', async () => {
    const { rows } = await asUser(db, OWNER, async (tx) => {
      await tx.query("delete from public.accounts where name in ('Days', 'BT', 'Empty')");
      return tx.query('select * from public.trading_days');
    });
    expect(rows).toHaveLength(0);
  });
});

describe('trades', () => {
  async function setup(tx: Transaction) {
    await tx.query('select public.ensure_default_tags()');
    const acc = await tx.query<{ id: string }>(
      "insert into public.accounts (name, type) values ('Trades', 'ftmo_phase1') returning id",
    );
    const day = await tx.query<{ id: string }>(
      "insert into public.trading_days (account_id, date) values ($1, '2026-11-12') returning id",
      [acc.rows[0].id],
    );
    const trade = await tx.query<{ id: string }>(
      "insert into public.trades (trading_day_id, order_type, direction, entry, sl, tp) values ($1, 'sell_limit', 'sell', 4000, 4010, 3980) returning id",
      [day.rows[0].id],
    );
    const tag = async (kind: string, label: string) =>
      (
        await tx.query<{ id: string }>(
          'select id from public.tags where kind = $1 and label = $2',
          [kind, label],
        )
      ).rows[0].id;
    return { trade: trade.rows[0].id, day: day.rows[0].id, tag };
  }

  it('replaces tag links and pre/post emotions atomically', async () => {
    await asUser(db, OWNER, async (tx) => {
      const { trade, tag } = await setup(tx);
      const sweep = await tag('confluence', 'Liquidity sweep');
      const chased = await tag('mistake', 'Chased price');
      const calm = await tag('emotion', 'Calm');
      const fomo = await tag('emotion', 'FOMO');

      await tx.query('select public.set_trade_links($1, $2, $3, $4)', [
        trade,
        [sweep, chased],
        [calm],
        [fomo],
      ]);
      await tx.query('select public.set_trade_links($1, $2, $3, $4)', [
        trade,
        [sweep],
        [calm, fomo],
        [],
      ]);

      const tags = await tx.query('select tag_id from public.trade_tags where trade_id = $1', [
        trade,
      ]);
      const emotions = await tx.query<{ phase: string }>(
        'select phase from public.journal_emotions where trade_id = $1 order by phase',
        [trade],
      );
      expect(tags.rows).toEqual([{ tag_id: sweep }]);
      expect(emotions.rows.map((r) => r.phase)).toEqual(['pre', 'pre']);
      await tx.query("delete from public.accounts where name = 'Trades'");
    });
  });

  it('requires a checkin_id exactly when the phase is checkin', async () => {
    await expect(
      asUser(db, OWNER, async (tx) => {
        const { trade, tag } = await setup(tx);
        await tx.query(
          "insert into public.journal_emotions (trade_id, phase, tag_id) values ($1, 'checkin', $2)",
          [trade, await tag('emotion', 'Calm')],
        );
      }),
    ).rejects.toThrow(/check constraint/);
  });

  it('removes trades and their links with the day', async () => {
    await asUser(db, OWNER, async (tx) => {
      const { trade, day, tag } = await setup(tx);
      await tx.query('select public.set_trade_links($1, $2, $3, $4)', [
        trade,
        [await tag('mistake', 'Closed early')],
        [],
        [],
      ]);
      await tx.query('delete from public.trading_days where id = $1', [day]);
      const left = await tx.query('select * from public.trade_tags where trade_id = $1', [trade]);
      expect(left.rows).toHaveLength(0);
      await tx.query("delete from public.accounts where name = 'Trades'");
    });
  });
});

describe('check-ins', () => {
  async function trade(tx: Transaction) {
    await tx.query('select public.ensure_default_tags()');
    const acc = await tx.query<{ id: string }>(
      "insert into public.accounts (name, type) values ('Checkins', 'ftmo_phase1') returning id",
    );
    const day = await tx.query<{ id: string }>(
      "insert into public.trading_days (account_id, date) values ($1, '2026-11-13') returning id",
      [acc.rows[0].id],
    );
    return (
      await tx.query<{ id: string }>(
        "insert into public.trades (trading_day_id, order_type, direction, entry, sl, tp) values ($1, 'buy_limit', 'buy', 4000, 3990, 4020) returning id",
        [day.rows[0].id],
      )
    ).rows[0].id;
  }

  const levels = (tx: Transaction, id: string) =>
    tx
      .query<{ entry: string; sl: string; tp: string }>(
        'select entry::float8::text as entry, sl::float8::text as sl, tp::float8::text as tp from public.trades where id = $1',
        [id],
      )
      .then((r) => r.rows[0]);

  it('applies moved levels once and logs each change', async () => {
    await asUser(db, OWNER, async (tx) => {
      const id = await trade(tx);
      const calm = (
        await tx.query<{ id: string }>("select id from public.tags where label = 'Calm'")
      ).rows[0].id;
      const checkin = (
        await tx.query<{ id: string }>(
          'select public.save_checkin($1, null, now(), $2, $3, null, 4000, null) as id',
          [id, 'SL to BE after 1R', [calm]],
        )
      ).rows[0].id;

      expect(await levels(tx, id)).toEqual({ entry: '4000', sl: '4000', tp: '4020' });
      const adj = await tx.query<{ field: string; old_value: string; new_value: string }>(
        'select field, old_value::float8::text as old_value, new_value::float8::text as new_value from public.trade_adjustments where trade_id = $1',
        [id],
      );
      expect(adj.rows).toEqual([{ field: 'sl', old_value: '3990', new_value: '4000' }]);

      await tx.query(
        "select public.save_checkin($1, $2, now(), 'edited', '{}', null, 3000, null)",
        [id, checkin],
      );
      expect((await levels(tx, id)).sl).toBe('4000');
      const emotions = await tx.query(
        'select * from public.journal_emotions where checkin_id = $1',
        [checkin],
      );
      expect(emotions.rows).toHaveLength(0);

      await tx.query("delete from public.accounts where name = 'Checkins'");
    });
  });

  it('restores levels when the check-in that moved them is deleted', async () => {
    await asUser(db, OWNER, async (tx) => {
      const id = await trade(tx);
      const checkin = (
        await tx.query<{ id: string }>(
          "select public.save_checkin($1, null, now(), 'trail', '{}', null, 3995, 4030) as id",
          [id],
        )
      ).rows[0].id;
      await tx.query('select public.delete_checkin($1)', [checkin]);
      expect(await levels(tx, id)).toEqual({ entry: '4000', sl: '3990', tp: '4020' });
      const adj = await tx.query('select * from public.trade_adjustments where trade_id = $1', [
        id,
      ]);
      expect(adj.rows).toHaveLength(0);
      await tx.query("delete from public.accounts where name = 'Checkins'");
    });
  });
});

describe('screenshots', () => {
  it('creates a private bucket', async () => {
    const { rows } = await db.query<{ public: boolean }>(
      "select public from storage.buckets where id = 'screenshots'",
    );
    expect(rows).toEqual([{ public: false }]);
  });

  it('lets the owner write only inside their own folder', async () => {
    await asUser(db, OWNER, (tx) =>
      tx.query(
        "insert into storage.objects (bucket_id, name, owner) values ('screenshots', $1, $2)",
        [`${OWNER.id}/trade/htf.webp`, OWNER.id],
      ),
    );
    await expect(
      asUser(db, OWNER, (tx) =>
        tx.query("insert into storage.objects (bucket_id, name) values ('screenshots', $1)", [
          `${STRANGER.id}/trade/htf.webp`,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
    const seen = await asUser(db, STRANGER, (tx) => tx.query('select * from storage.objects'));
    expect(seen.rows).toHaveLength(0);
  });

  it('keeps one image per slot and rejects paths outside the owner folder', async () => {
    const trade = await asUser(db, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('Shots', 'personal') returning id",
      );
      const day = await tx.query<{ id: string }>(
        "insert into public.trading_days (account_id, date) values ($1, '2026-11-14') returning id",
        [acc.rows[0].id],
      );
      return (
        await tx.query<{ id: string }>(
          "insert into public.trades (trading_day_id, order_type, direction) values ($1, 'market', 'buy') returning id",
          [day.rows[0].id],
        )
      ).rows[0].id;
    });
    const put = (tx: Transaction, path: string) =>
      tx.query(
        "insert into public.screenshots (trade_id, slot, storage_path) values ($1, 'htf', $2) on conflict (trade_id, slot) do update set storage_path = excluded.storage_path",
        [trade, path],
      );

    const rows = await asUser(db, OWNER, async (tx) => {
      await put(tx, `${OWNER.id}/${trade}/htf-1.webp`);
      await put(tx, `${OWNER.id}/${trade}/htf-2.webp`);
      return tx.query('select storage_path from public.screenshots where trade_id = $1', [trade]);
    });
    expect(rows.rows).toEqual([{ storage_path: `${OWNER.id}/${trade}/htf-2.webp` }]);
    await expect(
      asUser(db, OWNER, (tx) => put(tx, `${STRANGER.id}/${trade}/htf.webp`)),
    ).rejects.toThrow(/row-level security/);
  });
});

describe('broker_deals', () => {
  it('keeps one row per account and position, so re-imports upsert', async () => {
    const count = await asUser(db, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('Deals', 'ftmo_phase1') returning id",
      );
      const insert = () =>
        tx.query(
          "insert into public.broker_deals (account_id, position_id, symbol, side, profit, source) values ($1, '51234567', 'XAUUSD', 'sell', $2, 'csv') on conflict (account_id, position_id) do update set profit = excluded.profit",
          [acc.rows[0].id, 2000],
        );
      await insert();
      await insert();
      return (await tx.query<{ n: number }>('select count(*)::int as n from public.broker_deals'))
        .rows[0].n;
    });
    expect(count).toBe(1);
  });
});

describe('accounts RLS', () => {
  it('lets the owner insert and read their own accounts', async () => {
    await asUser(db, OWNER, (tx) =>
      tx.query("insert into public.accounts (name, type) values ('FTMO 100k', 'ftmo_phase1')"),
    );
    const { rows } = await asUser(db, OWNER, (tx) =>
      tx.query<{ name: string; user_id: string }>(
        "select name, user_id from public.accounts where name = 'FTMO 100k'",
      ),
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

describe('ui pass migration', () => {
  const UI_PASS = '20261201100000_ui_pass.sql';

  async function dayFor(tx: Transaction, name: string) {
    const acc = await tx.query<{ id: string }>(
      "insert into public.accounts (name, type) values ($1, 'personal') returning id",
      [name],
    );
    const day = await tx.query<{ id: string }>(
      "insert into public.trading_days (account_id, date) values ($1, '2026-11-12') returning id",
      [acc.rows[0].id],
    );
    return day.rows[0].id;
  }

  it('remaps old grades, swaps the confluence presets and archives the used ones', async () => {
    const old = await freshDb({ before: UI_PASS });
    const { orderBlock, tradeId } = await asUser(old, OWNER, async (tx) => {
      await tx.query('select public.ensure_default_tags()');
      const trade = await tx.query<{ id: string }>(
        "insert into public.trades (trading_day_id, order_type, direction, rating) values ($1, 'market', 'buy', 'C-') returning id",
        [await dayFor(tx, 'Old')],
      );
      const ob = await tx.query<{ id: string }>(
        "select id from public.tags where kind = 'confluence' and label = 'Order block'",
      );
      await tx.query('insert into public.trade_tags (trade_id, tag_id) values ($1, $2)', [
        trade.rows[0].id,
        ob.rows[0].id,
      ]);
      return { orderBlock: ob.rows[0].id, tradeId: trade.rows[0].id };
    });

    await applyMigration(old, UI_PASS);

    const trade = await old.query('select rating, risk_percent from public.trades where id = $1', [
      tradeId,
    ]);
    expect(trade.rows).toEqual([{ rating: 'F', risk_percent: null }]);

    const tags = await old.query<{ id: string; label: string; archived: boolean }>(
      "select id, label, archived from public.tags where kind = 'confluence' order by archived, sort",
    );
    expect(tags.rows.map((t) => [t.label, t.archived])).toEqual([
      ['Liquidity sweep', false],
      ['Market shift', false],
      ['High Probability POI', false],
      ['Equal Liquidity', false],
      ['Order block', true],
    ]);
    expect(tags.rows.find((t) => t.label === 'Order block')?.id).toBe(orderBlock);
    await old.close();
  }, 60_000);

  it('accepts the new grades and a risk % above 0', async () => {
    const insert = (rating: string, risk: number) =>
      asUser(db, OWNER, async (tx) => {
        await tx.query(
          "insert into public.trades (trading_day_id, order_type, direction, rating, risk_percent) values ($1, 'market', 'buy', $2, $3)",
          [await dayFor(tx, `risk ${rating} ${risk}`), rating, risk],
        );
      });
    await expect(insert('A', 1)).resolves.toBeUndefined();
    await expect(insert('A-', 1)).rejects.toThrow(/check constraint/);
    await expect(insert('B', 0)).rejects.toThrow(/check constraint/);
  });
});

describe('imported flag', () => {
  it('renames is_draft to is_imported and keeps the values', async () => {
    const old = await freshDb({ before: '20261202100000_imported_flag.sql' });
    await asUser(old, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('I', 'personal') returning id",
      );
      const day = await tx.query<{ id: string }>(
        "insert into public.trading_days (account_id, date) values ($1, '2026-11-12') returning id",
        [acc.rows[0].id],
      );
      await tx.query(
        "insert into public.trades (trading_day_id, order_type, direction, is_draft) values ($1, 'market', 'buy', true)",
        [day.rows[0].id],
      );
    });
    await applyMigration(old, '20261202100000_imported_flag.sql');
    const { rows } = await old.query('select is_imported from public.trades');
    expect(rows).toEqual([{ is_imported: true }]);
    await old.close();
  }, 60_000);
});

describe('drop High Probability POI', () => {
  it('removes the unused preset and keeps the rest of the entry models', async () => {
    const MIGRATION = '20261204100000_drop_high_probability_poi.sql';
    const old = await freshDb({ before: MIGRATION });
    await asUser(old, OWNER, (tx) => tx.query('select public.ensure_default_tags()'));
    await applyMigration(old, MIGRATION);
    const { rows } = await old.query<{ label: string }>(
      "select label from public.tags where kind = 'confluence' order by sort",
    );
    expect(rows.map((r) => r.label)).toEqual([
      'Liquidity sweep',
      'Market shift',
      'Equal Liquidity',
    ]);
    await old.close();
  }, 60_000);
});

describe('FGZ 0.5', () => {
  const MIGRATION = '20261205100000_fgz_05.sql';
  const order = (db: PGlite) =>
    db
      .query<{ label: string }>(
        "select label from public.tags where kind = 'secondary_poi' order by sort, label",
      )
      .then((r) => r.rows.map((x) => x.label));

  it('adds FGZ 0.5 first when it is missing', async () => {
    const old = await freshDb({ before: MIGRATION });
    await asUser(old, OWNER, (tx) => tx.query('select public.ensure_default_tags()'));
    await applyMigration(old, MIGRATION);
    expect(await order(old)).toEqual(['FGZ 0.5', 'FGZ 0.618', 'FGZ 0.768']);
    await old.close();
  }, 60_000);

  it('reorders a hand-added 0.5 tag instead of duplicating it', async () => {
    const old = await freshDb({ before: MIGRATION });
    await asUser(old, OWNER, async (tx) => {
      await tx.query('select public.ensure_default_tags()');
      await tx.query(
        "insert into public.tags (kind, label, sort) values ('secondary_poi', '0.5 FGZ', 3)",
      );
    });
    await applyMigration(old, MIGRATION);
    expect(await order(old)).toEqual(['0.5 FGZ', 'FGZ 0.618', 'FGZ 0.768']);
    await old.close();
  }, 60_000);
});

describe('trade management tags', () => {
  it('adds the two defaults and moves typed management text into notes', async () => {
    const MIGRATION = '20261206100000_management_tags.sql';
    const old = await freshDb({ before: MIGRATION });
    await asUser(old, OWNER, async (tx) => {
      await tx.query('select public.ensure_default_tags()');
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('M', 'personal') returning id",
      );
      const day = await tx.query<{ id: string }>(
        "insert into public.trading_days (account_id, date) values ($1, '2026-11-12') returning id",
        [acc.rows[0].id],
      );
      await tx.query(
        "insert into public.trades (trading_day_id, order_type, direction, notes, trade_management) values ($1, 'market', 'buy', 'Clean entry', 'SL to BE at 1R')",
        [day.rows[0].id],
      );
    });
    await applyMigration(old, MIGRATION);
    const tags = await old.query<{ label: string }>(
      "select label from public.tags where kind = 'management' order by sort",
    );
    expect(tags.rows.map((r) => r.label)).toEqual(['SL to BE', 'Set and Forget']);
    const trade = await old.query('select notes, trade_management from public.trades');
    expect(trade.rows).toEqual([
      { notes: 'Clean entry\n\nTrade management: SL to BE at 1R', trade_management: null },
    ]);
    await old.close();
  }, 60_000);
});

describe('outcome timeframe on the trade', () => {
  it('copies the timeframe from an existing outcome chart', async () => {
    const MIGRATION = '20261207100000_outcome_timeframe.sql';
    const old = await freshDb({ before: MIGRATION });
    await asUser(old, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('M', 'personal') returning id",
      );
      const day = await tx.query<{ id: string }>(
        "insert into public.trading_days (account_id, date) values ($1, '2026-11-12') returning id",
        [acc.rows[0].id],
      );
      const trades = await tx.query<{ id: string }>(
        "insert into public.trades (trading_day_id, order_type, direction) values ($1, 'market', 'buy'), ($1, 'market', 'sell') returning id",
        [day.rows[0].id],
      );
      await tx.query(
        "insert into public.screenshots (trade_id, slot, timeframe, storage_path) values ($1, 'outcome', '5m', $2)",
        [trades.rows[0].id, `${OWNER.id}/t/outcome.webp`],
      );
    });
    await applyMigration(old, MIGRATION);
    const rows = await old.query<{ outcome_tf: string | null }>(
      'select outcome_tf from public.trades order by direction',
    );
    expect(rows.rows.map((r) => r.outcome_tf)).toEqual(['5m', null]);
    await old.close();
  }, 60_000);
});

describe('missed result', () => {
  it('accepts "missed" as a trade result', async () => {
    const db = await freshDb();
    const result = await asUser(db, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('M', 'personal') returning id",
      );
      const day = await tx.query<{ id: string }>(
        "insert into public.trading_days (account_id, date) values ($1, '2026-11-12') returning id",
        [acc.rows[0].id],
      );
      const t = await tx.query<{ result: string }>(
        "insert into public.trades (trading_day_id, order_type, direction, result) values ($1, 'buy_limit', 'buy', 'missed') returning result",
        [day.rows[0].id],
      );
      return t.rows[0].result;
    });
    expect(result).toBe('missed');
    await db.close();
  }, 60_000);
});

describe('end of day', () => {
  it('stores 0-10 scores with decimals and rejects anything outside', async () => {
    const db = await freshDb();
    const accountId = await asUser(db, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('E', 'personal') returning id",
      );
      return acc.rows[0].id;
    });
    const score = await asUser(db, OWNER, async (tx) => {
      const day = await tx.query<{ eod_discipline: string }>(
        "insert into public.trading_days (account_id, date, eod_discipline, eod_lessons) values ($1, '2026-11-12', 7.5, 'Wait for the sweep') returning eod_discipline",
        [accountId],
      );
      return day.rows[0].eod_discipline;
    });
    expect(Number(score)).toBe(7.5);
    await expect(
      asUser(db, OWNER, (tx) =>
        tx.query(
          "insert into public.trading_days (account_id, date, eod_technical) values ($1, '2026-11-13', 10.5)",
          [accountId],
        ),
      ),
    ).rejects.toThrow();
    await db.close();
  }, 60_000);
});

describe('liquidity POI tags', () => {
  it('adds SSLQ, BSLQ and the confirmation mistake once, after the existing ones', async () => {
    const MIGRATION = '20261209110000_poi_liquidity_tags.sql';
    const old = await freshDb({ before: MIGRATION });
    await asUser(old, OWNER, async (tx) => {
      await tx.query('select public.ensure_default_tags()');
      // Prod already has the mistake, added by hand.
      await tx.query(
        "insert into public.tags (kind, label, sort) values ('mistake', 'Did not wait for confirmation', 9)",
      );
    });
    await applyMigration(old, MIGRATION);
    const pois = await old.query<{ label: string }>(
      "select label from public.tags where kind = 'poi_type' order by sort",
    );
    expect(pois.rows.map((r) => r.label)).toEqual(['OB', 'FVG', 'SZ', 'DZ', 'SSLQ', 'BSLQ']);
    const confirm = await old.query(
      "select 1 from public.tags where kind = 'mistake' and label = 'Did not wait for confirmation'",
    );
    expect(confirm.rows).toHaveLength(1);
    await old.close();
  }, 60_000);
});

describe('chart timeframes on the trade', () => {
  it('copies each plan chart timeframe onto its trade', async () => {
    const MIGRATION = '20261210100000_chart_timeframes.sql';
    const old = await freshDb({ before: MIGRATION });
    await asUser(old, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('M', 'personal') returning id",
      );
      const day = await tx.query<{ id: string }>(
        "insert into public.trading_days (account_id, date) values ($1, '2026-11-12') returning id",
        [acc.rows[0].id],
      );
      const trade = await tx.query<{ id: string }>(
        "insert into public.trades (trading_day_id, order_type, direction) values ($1, 'market', 'buy') returning id",
        [day.rows[0].id],
      );
      await tx.query(
        "insert into public.screenshots (trade_id, slot, timeframe, storage_path) values ($1, 'htf', 'D', $2), ($1, 'ltf', '5m', $3)",
        [trade.rows[0].id, `${OWNER.id}/t/htf.webp`, `${OWNER.id}/t/ltf.webp`],
      );
    });
    await applyMigration(old, MIGRATION);
    const rows = await old.query(
      'select htf_chart_tf, mtf_chart_tf, ltf_chart_tf from public.trades',
    );
    expect(rows.rows).toEqual([{ htf_chart_tf: 'D', mtf_chart_tf: null, ltf_chart_tf: '5m' }]);
    await old.close();
  }, 60_000);
});

describe('no trade day', () => {
  it('defaults to a trading day and keeps a reason when marked', async () => {
    const db = await freshDb();
    const rows = await asUser(db, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('N', 'personal') returning id",
      );
      await tx.query(
        "insert into public.trading_days (account_id, date) values ($1, '2026-11-12'), ($1, '2026-11-13')",
        [acc.rows[0].id],
      );
      await tx.query(
        "update public.trading_days set no_trade = true, no_trade_reason = 'Others', no_trade_note = 'Travel' where date = '2026-11-13'",
      );
      const r = await tx.query(
        'select no_trade, no_trade_reason, no_trade_note from public.trading_days order by date',
      );
      return r.rows;
    });
    expect(rows).toEqual([
      { no_trade: false, no_trade_reason: null, no_trade_note: null },
      { no_trade: true, no_trade_reason: 'Others', no_trade_note: 'Travel' },
    ]);
    await db.close();
  }, 60_000);
});

describe('extra POIs', () => {
  it('defaults to none, keeps a list and refuses anything but a list', async () => {
    const db = await freshDb();
    const rows = await asUser(db, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('P', 'personal') returning id",
      );
      const day = await tx.query<{ id: string }>(
        "insert into public.trading_days (account_id, date) values ($1, '2026-11-12') returning id",
        [acc.rows[0].id],
      );
      const t = await tx.query<{ id: string }>(
        "insert into public.trades (trading_day_id, order_type, direction, poi_tf, poi_type) values ($1, 'market', 'buy', '15m', 'FVG') returning id",
        [day.rows[0].id],
      );
      const before = await tx.query('select extra_pois from public.trades');
      await tx.query(
        `update public.trades set extra_pois = '[{"tf":"5m","type":"OB"},{"tf":null,"type":"BSLQ"}]' where id = $1`,
        [t.rows[0].id],
      );
      const after = await tx.query('select poi_type, extra_pois from public.trades');
      return [before.rows[0], after.rows[0]];
    });
    expect(rows).toEqual([
      { extra_pois: [] },
      {
        poi_type: 'FVG',
        extra_pois: [
          { tf: '5m', type: 'OB' },
          { tf: null, type: 'BSLQ' },
        ],
      },
    ]);
    await expect(
      asUser(db, OWNER, (tx) => tx.query(`update public.trades set extra_pois = '{"tf":"5m"}'`)),
    ).rejects.toThrow();
    await db.close();
  }, 60_000);
});

describe('Disc. Z confluence', () => {
  it('adds Disc. Z once, after the existing extra confluences', async () => {
    const MIGRATION = '20261213100000_disc_z_confluence.sql';
    const old = await freshDb({ before: MIGRATION });
    await asUser(old, OWNER, (tx) => tx.query('select public.ensure_default_tags()'));
    await applyMigration(old, MIGRATION);
    const rows = await old.query<{ label: string }>(
      "select label from public.tags where kind = 'secondary_poi' order by sort",
    );
    expect(rows.rows.map((r) => r.label)).toEqual(['FGZ 0.5', 'FGZ 0.618', 'FGZ 0.768', 'Disc. Z']);
    await old.close();
  }, 60_000);
});

describe('drop NY lunch', () => {
  it('archives NY lunch and stops seeding it', async () => {
    const MIGRATION = '20261218100000_drop_ny_lunch.sql';
    const old = await freshDb({ before: MIGRATION });
    await asUser(old, OWNER, (tx) => tx.query('select public.ensure_default_tags()'));
    await applyMigration(old, MIGRATION);
    const { rows } = await old.query<{ label: string; archived: boolean }>(
      "select label, archived from public.tags where kind = 'killzone' order by sort",
    );
    expect(rows).toEqual([
      { label: 'NY open', archived: false },
      { label: 'NY lunch', archived: true },
      { label: 'NY noon', archived: false },
    ]);
    await old.close();

    const db = await freshDb();
    const seeded = await asUser(db, OWNER, async (tx) => {
      await tx.query('select public.ensure_default_tags()');
      return tx.query<{ label: string }>(
        "select label from public.tags where kind = 'killzone' order by sort",
      );
    });
    expect(seeded.rows.map((r) => r.label)).toEqual(['NY open', 'NY noon']);
    await db.close();
  }, 60_000);
});

describe('flip timeframes', () => {
  it("starts flipped days' timeframes from the morning's and leaves the rest null", async () => {
    const MIGRATION = '20261219100000_flip_timeframes.sql';
    const old = await freshDb({ before: MIGRATION });
    await asUser(old, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('P', 'personal') returning id",
      );
      await tx.query(
        "insert into public.trading_days (account_id, date, trend_flipped, flip_killzone, htf_tf, mtf_tf, ltf_tf) values ($1, '2026-11-12', true, 'NY noon', '4h', '1h', '15m'), ($1, '2026-11-13', false, null, '1h', '15m', '5m')",
        [acc.rows[0].id],
      );
    });
    await applyMigration(old, MIGRATION);
    const { rows } = await old.query(
      'select flip_htf_tf, flip_mtf_tf, flip_ltf_tf from public.trading_days order by date',
    );
    expect(rows).toEqual([
      { flip_htf_tf: '4h', flip_mtf_tf: '1h', flip_ltf_tf: '15m' },
      { flip_htf_tf: null, flip_mtf_tf: null, flip_ltf_tf: null },
    ]);
    await old.close();
  }, 60_000);
});

describe('POI flip zone', () => {
  it('defaults to false on trades', async () => {
    const db = await freshDb();
    const { rows } = await db.query<{ column_default: string; is_nullable: string }>(
      "select column_default, is_nullable from information_schema.columns where table_name = 'trades' and column_name = 'poi_flip_zone'",
    );
    expect(rows).toEqual([{ column_default: 'false', is_nullable: 'NO' }]);
    await db.close();
  }, 60_000);
});

describe('open momentum', () => {
  it('defaults to false on trades', async () => {
    const db = await freshDb();
    const { rows } = await db.query<{ column_default: string; is_nullable: string }>(
      "select column_default, is_nullable from information_schema.columns where table_name = 'trades' and column_name = 'open_momentum'",
    );
    expect(rows).toEqual([{ column_default: 'false', is_nullable: 'NO' }]);
    await db.close();
  }, 60_000);
});

describe('post-trade notes', () => {
  it('moves backtest post-trade journals to notes and leaves live ones', async () => {
    const MIGRATION = '20261221100000_post_notes.sql';
    const old = await freshDb({ before: MIGRATION });
    await asUser(old, OWNER, async (tx) => {
      // A day is a backtest when its account is.
      const accs = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('B', 'backtest'), ('P', 'personal') returning id",
      );
      const days = await tx.query<{ id: string; is_backtest: boolean }>(
        "insert into public.trading_days (account_id, date) values ($1, '2026-11-12'), ($2, '2026-11-13') returning id, is_backtest",
        [accs.rows[0].id, accs.rows[1].id],
      );
      for (const d of days.rows) {
        await tx.query(
          "insert into public.trades (trading_day_id, order_type, direction, post_journal) values ($1, 'buy_limit', 'buy', $2)",
          [d.id, d.is_backtest ? 'backtest note' : 'live journal'],
        );
      }
    });
    await applyMigration(old, MIGRATION);
    const { rows } = await old.query(
      'select t.post_journal, t.post_notes from public.trades t join public.trading_days d on d.id = t.trading_day_id order by d.date',
    );
    expect(rows).toEqual([
      { post_journal: null, post_notes: 'backtest note' },
      { post_journal: 'live journal', post_notes: null },
    ]);
    await old.close();
  }, 60_000);
});

describe('trend flip', () => {
  it('starts unflipped and keeps a flip killzone with its own biases', async () => {
    const db = await freshDb();
    const rows = await asUser(db, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('P', 'personal') returning id",
      );
      await tx.query(
        "insert into public.trading_days (account_id, date, ltf_bias) values ($1, '2026-11-12', 'bullish')",
        [acc.rows[0].id],
      );
      const before = await tx.query(
        'select trend_flipped, flip_killzone, flip_ltf_bias from public.trading_days',
      );
      await tx.query(
        "update public.trading_days set trend_flipped = true, flip_killzone = 'NY noon', flip_ltf_bias = 'bearish'",
      );
      const after = await tx.query(
        'select trend_flipped, flip_killzone, flip_ltf_bias from public.trading_days',
      );
      return [before.rows[0], after.rows[0]];
    });
    expect(rows).toEqual([
      { trend_flipped: false, flip_killzone: null, flip_ltf_bias: null },
      { trend_flipped: true, flip_killzone: 'NY noon', flip_ltf_bias: 'bearish' },
    ]);
    await expect(
      asUser(db, OWNER, (tx) =>
        tx.query("update public.trading_days set flip_htf_bias = 'sideways'"),
      ),
    ).rejects.toThrow();
    await db.close();
  }, 60_000);
});

describe('account objectives', () => {
  it('keeps optional positive profit target, max daily loss and max loss', async () => {
    const db = await freshDb({ before: '20261216100000_account_objectives_pct.sql' });
    const rows = await asUser(db, OWNER, async (tx) => {
      await tx.query(
        "insert into public.accounts (name, type, starting_balance) values ('F', 'ftmo_phase1', 100000)",
      );
      const before = await tx.query(
        'select profit_target, max_daily_loss, max_loss from public.accounts',
      );
      await tx.query(
        'update public.accounts set profit_target = 10000, max_daily_loss = 5000, max_loss = 10000',
      );
      const after = await tx.query(
        'select profit_target, max_daily_loss, max_loss from public.accounts',
      );
      return [before.rows[0], after.rows[0]];
    });
    expect(rows).toEqual([
      { profit_target: null, max_daily_loss: null, max_loss: null },
      { profit_target: '10000.00', max_daily_loss: '5000.00', max_loss: '10000.00' },
    ]);
    await expect(
      asUser(db, OWNER, (tx) => tx.query('update public.accounts set max_loss = -5')),
    ).rejects.toThrow();
    await db.close();
  }, 60_000);
});

describe('account objectives as percentages', () => {
  it('converts amounts to % of the starting balance and keeps 0–100', async () => {
    const MIGRATION = '20261216100000_account_objectives_pct.sql';
    const db = await freshDb({ before: MIGRATION });
    await asUser(db, OWNER, async (tx) => {
      await tx.query(
        "insert into public.accounts (name, type, starting_balance, profit_target, max_daily_loss, max_loss) values ('A', 'ftmo_phase1', 100000, 10000, 5000, 10)",
      );
      await tx.query(
        "insert into public.accounts (name, type, profit_target) values ('B', 'personal', 2500)",
      );
    });
    await applyMigration(db, MIGRATION);
    const rows = await asUser(db, OWNER, (tx) =>
      tx.query(
        'select name, profit_target_pct, max_daily_loss_pct, max_loss_pct from public.accounts order by name',
      ),
    );
    expect(rows.rows).toEqual([
      { name: 'A', profit_target_pct: '10.00', max_daily_loss_pct: '5.00', max_loss_pct: '10.00' },
      { name: 'B', profit_target_pct: null, max_daily_loss_pct: null, max_loss_pct: null },
    ]);
    await expect(
      asUser(db, OWNER, (tx) => tx.query('update public.accounts set max_loss_pct = 150')),
    ).rejects.toThrow();
    await db.close();
  }, 60_000);
});

describe('default day timeframes', () => {
  it('starts new days on 1h / 15m / 5m', async () => {
    const db = await freshDb();
    const rows = await asUser(db, OWNER, async (tx) => {
      const acc = await tx.query<{ id: string }>(
        "insert into public.accounts (name, type) values ('P', 'personal') returning id",
      );
      await tx.query(
        "insert into public.trading_days (account_id, date) values ($1, '2026-12-11')",
        [acc.rows[0].id],
      );
      return (await tx.query('select htf_tf, mtf_tf, ltf_tf from public.trading_days')).rows;
    });
    expect(rows).toEqual([{ htf_tf: '1h', mtf_tf: '15m', ltf_tf: '5m' }]);
    await db.close();
  }, 60_000);
});
