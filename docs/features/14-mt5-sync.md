# 14 — MT5 auto-sync

Phase 5 — MT5 auto-sync · Branch `feat/mt5-sync` · Status: **done (EA untested in MT5)**

## Goal

Trades placed on the FTMO account appear in EdgeBro within a minute with no manual step: a
read-only Expert Advisor posts positions and cancelled orders to a Vercel endpoint that runs the
same matching as the CSV import.

## Acceptance criteria

1. Accounts → **MT5 sync** (live accounts): generate a token (shown once, only its SHA-256 hash
   stored), regenerate, revoke, "last heard from MT5", and setup steps with copyable URL and
   endpoint. A dot on the button shows connected (green) or waiting (amber).
2. `POST /api/mt5/ingest` with `Authorization: Bearer <token>` and
   `{ login, events: [...] }`: unknown token → 401, archived account → 403, wrong MT5 login →
   409, bad body → 400, otherwise the deals are matched / filled / drafted exactly like a CSV
   import and logged in `imports` as "MT5 sync".
3. `mt5/EdgeBroBridge.mq5`: no order functions at all. On start it back-fills 7 days; after that
   any trade event marks it dirty and a 10 s timer resends the last two days. Sends closed and
   open positions (rebuilt from their deals: volume-weighted prices, summed profit, commission +
   fee, swap) and cancelled/expired pending orders. Times converted from server time to UTC.
4. A cancelled pending order marks its matched journal trade Cancelled when it has no result.

## Data changes

`accounts.ingest_token_hash` (unique), `ingest_token_hint` (last 4), `ingest_last_seen_at`.

## Decisions

- The endpoint uses the Supabase secret key (`SUPABASE_SECRET_KEY`, Vercel env only) and passes
  the account owner's id explicitly, since there's no user session.
- Shared domain modules use `.js` import specifiers so the function runs under plain Node ESM;
  verified by compiling it with `tsc` and running it with bare Node.
- Resending is harmless: one `broker_deals` row per position, and linked trades are updated,
  never duplicated.

## Not verifiable here

The EA can't be compiled or run without MetaEditor/MT5. Check: it compiles, the WebRequest
whitelist is set, and a trade placed and closed shows up within a minute.

## Tests

Payload parsing (UTC times, 0 levels, per-event rejection, limits), bearer parsing, endpoint
guard responses, token generation and hashing (matches the server), cancelled-match fill.
