# 19 · Second feedback pass

User feedback after testing the MetriX import (2026-12-01).

## Changes

1. **Imported, not Draft.** Trades created by a MetriX import or MT5 sync carry an "Imported"
   label that stays after editing; saving no longer clears it, so nothing needs revisiting.
   Column `trades.is_draft` is renamed `is_imported` (values kept). The trade list filter is
   "Imported only" (`?imported=1`).
2. **Paste hint** reads "Ctrl+V" (Windows only).
3. **Calendar:** weekly totals are a separate card to the right of the month, rows lined up with
   the weeks (desktop only, as before). Days without trades get a faint outline.
4. **Dropdowns** use `appearance-none` with a fixed muted caret, so hover no longer turns the
   arrow white or shows the native blue glow.
5. **Review page:** the Live/Backtest switch is only as wide as its two options.
6. **Shared scope.** Live/Backtest and the account filter are one preference stored in this
   browser (`localStorage` key `edgebro.scope`), read by Journal, Trades, Calendar, Reports and
   Review. It survives page changes, reloads and sign-out. Mode and account no longer go in the
   URL. Journal has no account filter, so it only follows Live/Backtest.

## Data changes

Migration `20261202100000_imported_flag.sql`: rename `trades.is_draft` to `is_imported`.

## Tests

- `src/lib/scope.test.ts`: two hooks share one choice and it is stored.
- Migration test: the rename keeps existing values.
- Checked in a browser at 1280 wide: calendar, Review, Trades.

## Follow-ups (2026-12-01)

- Calendar weeks start on Sunday; the Week column is centred.
- Account options follow the mode: Backtest shows only backtest-type accounts, Live every other
  type. A remembered account from the other mode is ignored (shown as "All accounts") but kept
  for when you switch back. The New entry dialog filters by its backtest checkbox.
- Journal has an account filter too, shared with the other pages.
- **Live/backtest follows the account type everywhere.** Backtest-type accounts hold backtest
  entries; every other type holds live ones. The "Is this a backtest trade?" box (New entry) and
  "These are backtest notes" (Keep import) are read-only and follow the chosen account. Migration
  `20261203100000_backtest_follows_account.sql` adds a trigger that sets `trading_days.is_backtest`
  from the account on every insert or account change, blocks switching an account with entries
  between backtest and live, and moves existing days on the wrong side (unless the account
  already has a day on that date on the right side; those stay as they are).
- **Tag renames:** the `confluence` kind is labelled "Entry Model" and `secondary_poi`
  "Confluences" (labels only; database kind names unchanged). "High Probability POI" is removed
  (migration `20261204100000_drop_high_probability_poi.sql`: deleted if unused, archived
  otherwise). The trade form's "Entries and exits" reads "Entry and exits".
- **Pre-trade card:** "Pre-trade journal" is now "Pre-trade" with three labelled parts: Notes (moved
  from Review), Journal and Emotions.
- **New entry** no longer shows the backtest box at all; the account decides.
- **Post-trade card:** "Post-trade journal" is now "Post-trade" with labelled Journal and Emotions.
- **Calendar in Backtest** opens on the month of the newest backtest entry (for the selected
  account) when no month is chosen; Today still jumps to the current month.
- **Trade management is a tag list** (kind `management`, defaults "SL to BE" and "Set and
  Forget"), picked like Mistakes. Migration `20261206100000_management_tags.sql` moves any typed
  trade-management text into the trade's notes; the old column is no longer written.
- **Result auto-fill:** picking Full TP, Full SL or BE sets the exit price (TP, SL or entry) and the
  P&L from the Order fields; R follows from the exit. Partial results and Cancelled fill nothing.
- **Outcome timeframe is a trade field** (`trades.outcome_tf`, default 15m), saved with the trade
  whether or not an outcome chart exists; the outcome chart's own timeframe follows it on save.
  Migration `20261207100000_outcome_timeframe.sql` copies it from existing outcome charts.
- **Missed result:** "Missed" sits after "Cancelled", for setups seen but not taken. Like
  cancelled it has no exit, P&L or R and never counts in win rate; it has its own tally, and the
  CSV import never matches a broker deal to it. Migration `20261208100000_missed_result.sql`.
- **Lot quick picks:** the SL distance for a lot snaps to the nearest $0.50 when within 1%, so 0.67
  gives SL 15 / TP 30 and 1.33 gives 7.5 / 15 at 1% of 100k, instead of 14.93 and 7.52.
