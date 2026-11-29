# EdgeBro MT5 bridge

`EdgeBroBridge.mq5` is a read-only Expert Advisor. It sends this account's positions (open and
closed) and cancelled pending orders to EdgeBro's `/api/mt5/ingest` endpoint. It never calls
any order function, so it can't open, change or close a trade.

## Setup

1. EdgeBro → Accounts → **MT5 sync** on the account → **Generate token** and copy it.
2. MT5 → File → Open Data Folder → copy this file into `MQL5/Experts`, open it in MetaEditor and
   press Compile (F7).
3. MT5 → Tools → Options → Expert Advisors → tick **Allow WebRequest for listed URL** and add
   your EdgeBro URL (e.g. `https://edgebro.vercel.app`).
4. Drag **EdgeBroBridge** onto any one chart. In Inputs, paste the token; keep the endpoint.
   Allow Algo Trading isn't needed for it to sync (it doesn't trade), but MT5 must be running.

## How it syncs

- On start it sends the last `BackfillDays` (7) days, so anything closed while MT5 was off
  arrives.
- After that, any trade event marks it "dirty"; every `SyncSeconds` (10 s) it sends the last
  two days if something changed. The server is idempotent (one row per position), so resending
  is harmless.
- Times are converted from server time to UTC with the terminal's current offset.

## Before using it on an FTMO challenge

Ask FTMO support whether a read-only journaling EA is fine on the challenge account.
