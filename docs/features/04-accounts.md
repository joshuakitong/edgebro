# 04 — Accounts, routing and the data layer

Phase 1 — Core journal · Branch `feat/accounts` · Status: **done**

## Goal

Add the first table and the plumbing every later feature uses: a router, a data-fetching layer,
the shared SQL helpers, and a test harness that applies every migration to a real Postgres
(PGlite) in CI. Then accounts themselves: create, edit, archive, and a "default account" rule
for new entries.

## Acceptance criteria

1. `/accounts` lists active accounts (name, type, platform, MT5 login, starting balance) with
   archived ones in a collapsed "Archived" section.
2. "New account" opens a form: name (required), type (FTMO Phase 1, FTMO Phase 2, FTMO Funded,
   Personal, Backtest), platform (MT5 by default), MT5 login, starting balance, currency (USD).
3. Editing saves in place; archiving hides an account from pickers but keeps its history;
   unarchiving brings it back.
4. `defaultAccountId()` returns the account of the most recent trading day, else the first
   active account. Unit-tested; used by the New entry flow in feature 07.
5. Header nav shows "Journal" and "Accounts"; the current page is highlighted. Deep links such
   as `/accounts` work on Vercel (SPA rewrite).
6. RLS: a second user's rows are invisible and unwritable (tested in PGlite).
7. Every migration applies cleanly from zero in CI.

## Data changes

Migration `…_accounts.sql`:

- `public.set_updated_at()` trigger function, reused by every table.
- `accounts`: `id`, `user_id` (default `auth.uid()`), `name`, `type` (check list above),
  `platform` (default `MT5`), `mt5_login`, `starting_balance numeric(14,2)`, `currency`
  (default `USD`), `archived` (default false), `created_at`, `updated_at`.
- RLS on, one policy for all commands: `user_id = auth.uid() and is_authorized_user()`, same in
  `with check`.

## UI/UX

```
Accounts                                         [ New account ]
┌──────────────────────────────────────────────────────────────┐
│ FTMO 100k Phase 1   FTMO Phase 1 · MT5 · 1234567   $100,000 ⋯ │
│ Backtest            Backtest · MT5                 $10,000  ⋯ │
└──────────────────────────────────────────────────────────────┘
▸ Archived (1)
```

Rows are a card list. `⋯` opens Edit / Archive. The form is a modal dialog (on phones it fills
the screen). States: loading (spinner), empty ("No accounts yet. Add the account you trade
on." + button), error (message + Retry), filled.

## Decisions

- **Router:** `react-router` v7 in library mode. **Data:** `@tanstack/react-query` over
  `supabase-js`, one hook per query in `src/data/`.
- **Database types** are hand-written in `src/data/types.ts` until generated types are possible
  (needs Supabase CLI login).
- **Migration tests:** `@electric-sql/pglite` with a small stub of Supabase's `auth` schema and
  roles, so RLS is exercised for real.

## Tests

- `supabase/migrations.test.ts`: applies all migrations; RLS isolation between two users.
- `defaultAccountId` unit tests.
- Accounts page component test with the data hooks mocked: empty state, list, archived section.
