import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite, type Transaction } from '@electric-sql/pglite';

const root = join(import.meta.dirname, '..');

export const OWNER = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'joshuakitong@gmail.com',
};
export const STRANGER = {
  id: '22222222-2222-2222-2222-222222222222',
  email: 'someone@example.com',
};

export function migrationFiles(): string[] {
  return readdirSync(join(root, 'migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

export async function applyMigration(db: PGlite, file: string) {
  try {
    await db.exec(readFileSync(join(root, 'migrations', file), 'utf8'));
  } catch (e) {
    throw new Error(`Migration ${file} failed: ${(e as Error).message}`, { cause: e });
  }
}

/** A database with every migration applied, or only the ones sorting before `before`. */
export async function freshDb({ before }: { before?: string } = {}): Promise<PGlite> {
  const db = await PGlite.create();
  await db.exec(readFileSync(join(root, 'test', 'supabase-stub.sql'), 'utf8'));
  for (const file of migrationFiles()) {
    if (before && file >= before) break;
    await applyMigration(db, file);
  }
  await db.query('insert into auth.users (id, email) values ($1, $2), ($3, $4)', [
    OWNER.id,
    OWNER.email,
    STRANGER.id,
    STRANGER.email,
  ]);
  return db;
}

export async function asUser<T>(
  db: PGlite,
  user: { id: string; email: string },
  fn: (tx: Transaction) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user.id]);
    await tx.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: user.id, email: user.email, role: 'authenticated' }),
    ]);
    await tx.exec('set local role authenticated');
    return fn(tx);
  });
}
