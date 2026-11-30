# 08 — Trades

Phase 1 — Core journal · Branch `feat/trades` · Status: **done**

## Goal

The trade form, mirroring the Keep template field by field, under a trading day. Plus the pieces
EdgeFlo adds: mistakes, followed-plan, trade management, previous/next navigation.

## Acceptance criteria

1. "Add trade" on a day opens `/days/:id/trades/new`; saving lands on `/trades/:id`.
2. **Order:** Market Execute / Buy Limit / Sell Limit; Buy/Sell asked only for Market Execute.
   Lot size with quick picks 0.67 / 0.8 / 1 / 1.25 / 1.33 or any number.
3. **SL / TP:** type the price or the distance; the other fills in. Distance in $ or pips (toggle,
   remembered). A distance-typed level follows the entry when entry changes. Live RR, SL/TP
   distances in $ and pips, and money at risk. Warnings for wrong-side levels and RR under 2.
4. **Analysis:** trade bias, POI (timeframe + type, note, secondary FGZ tags), entry model
   (confluence tags + text), entries & exits, killzone.
5. **Checklist:** five boxes; RR and killzone tick themselves; live A+…F grade and the missed list.
6. **Journal:** pre- and post-trade text with emotion tags (hidden on backtests). Check-ins are
   feature 09 and slot in between.
7. **Result:** Full TP / Partial TP / BE / Partial SL / Full SL / Cancelled. Cancelled hides the
   fill fields. R comes from the exit price against the initial SL, or from the result alone
   (TP → RR, SL → −1, BE → 0), and can be overridden. P&L can be typed or taken from an
   estimate. Fees and swap fields.
8. **Review:** mistake tags (red), "I followed my trade plan", trade management, notes.
9. Times are entered in PH time, stored UTC, and shown as PHT · NY.
10. Previous / Next trade within the same mode. Unsaved-change warning on reload or close.
11. The day page lists its trades: direction, order @ entry, lots, time, killzone, result, RR,
    R (or P&L), grade.

## Data changes

`trades` (all Keep fields, the five checks, rating, result, times, fill, P&L, fees, swap, R,
`followed_plan`, `mt5_position_id`, `is_draft` for imports), `trade_tags` (confluence, mistake,
secondary POI), `journal_emotions` (pre, check-in, post). `set_trade_links()` replaces a trade's
tag and emotion links atomically. RLS everywhere; unique MT5 position per user.

## UI/UX

Two columns on desktop, like EdgeFlo: **left** Order → Analysis → Setup checklist; **right**
Pre-trade journal → Check-ins → Result → Post-trade journal → Review. One column on phones.
A sticky bottom bar holds Delete, save state, Back/Cancel and Save.

## Decisions

- **Stored derived values:** `rating`, the five check booleans and `r_multiple` are written on
  save (all from `src/domain/trade.ts`) so the list, filters and reports can query them. RR and
  distances are never stored.
- **Killzone and POI type** are stored as their label text, so renaming a preset later doesn't
  rewrite history.
- **Explicit save**, not autosave: a half-typed price shouldn't hit the database.

## Tests

`tradeDraft.test.ts` (Keep-style distances, pips, unit switch, entry follow, warnings,
auto-checks and grades, R from exit/result/override, cancelled, UTC times, link splitting);
PGlite (`set_trade_links` replaces atomically, check-in emotion constraint, cascade).
