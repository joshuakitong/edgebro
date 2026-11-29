# 07 — Trading days and the New entry flow

Phase 1 — Core journal · Branch `feat/trading-days` · Status: **done**

## Goal

The top level of a journal entry: a trading day with the three biases and a day note, opened
from "New entry", listed on the Journal page with live and backtest kept apart.

## Acceptance criteria

1. "New entry" asks for account (defaulting to the most recent entry's account), "Is this a
   backtest trade?", and date (today in PH time; for backtests, the chart date). Opening an
   existing account + date + mode returns the existing day instead of a duplicate.
2. The Journal page has Live / Backtest tabs that never mix, lists days newest first grouped by
   month, and shows each day's account, three biases and note preview.
3. The day page edits HTF/MTF/LTF bias (Bullish / Bearish / Consolidating, click again to clear)
   with timeframes defaulting to 4h / 1h / 15m and editable per day, plus the day note. Save is
   explicit and shows saved / unsaved state.
4. Deleting a day asks for confirmation and removes its trades.

## Data changes

`trading_days`: `account_id`, `date`, `is_backtest`, three biases and timeframes, `day_note`.
Unique on `(account_id, date, is_backtest)`; RLS; cascade from accounts.

**Deviation from PLAN.md:** `is_backtest` lives on the day, not only on trades. Biases describe
the chart on that date, and a backtest of Feb 3 shouldn't share a row (or biases) with a live
Feb 3. Trades inherit the mode from their day.

`src/domain/time.ts`: PH date/time ↔ UTC (DST-correct for NY), "9:30 PM PHT · 8:30 AM NY"
pairs, durations, month grouping.

## UI/UX

```
Journal                                   [ New entry ]
[ Live | Backtest ]

NOVEMBER 2026
┌───────────────────────────────────────────────────────┐
│ Thu, Nov 13, 2026  FTMO 100k  4h ▲ Bullish 1h ▼ …  note │
│ Wed, Nov 12, 2026  FTMO 100k  4h ◆ Consol. …            │
└───────────────────────────────────────────────────────┘
```

Day page: back link, date as title, account and a Backtest badge, then a "Trend bias" card with
one row per timeframe (label, timeframe input, bias chips) and the day note. Trades are added
under the day in feature 08. On phones each bias row stacks (label + timeframe above the chips).
States: loading, error with retry, empty ("Nothing journaled yet" with New entry), filled.

## Tests

Time module (PH/UTC, NY DST, display pairs, grouping); PGlite (one live + one backtest day per
date, default timeframes, cascade delete).
