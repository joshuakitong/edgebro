# 11 — Trade list

Phase 3 — Trade list and calendar · Branch `feat/trade-list` · Status: **done**

## Goal

Every trade in one list with the filters from `docs/PLAN.md`: account, live/backtest, result,
rating, killzone, date range, sorted by date. Live and backtest never mix.

## Acceptance criteria

1. `/trades` with a Live / Backtest switch (live by default).
2. Filters: account (incl. archived), killzone, from/to date, sort (newest/oldest), result chips
   (Open plus the six results), rating chips. All filters live in the URL, so a filtered view can
   be bookmarked or shared and survives reload. "Clear filters" resets everything but the mode.
3. A summary strip over the filtered set: trades (open, cancelled), win rate with W/L/BE, total
   and average R, net P&L (fees and swap included), average win/loss R, profit factor.
4. Trades grouped by month; each row shows day, PHT · NY time, account, killzone, result, RR, R
   (or P&L) and grade, and opens the trade.
5. On phones, filters fold behind a "Filters (n)" button, and the header nav becomes a Menu.

## Decisions

- **Win rate** = wins ÷ (wins + losses + BE). Cancelled and open trades never count.
- **Stats live in `src/domain/stats.ts`** so reports (Phase 6) reuse the same numbers.
- Filtering runs in the database; sorting by day + time runs in the browser (PostgREST can't
  order a parent by an embedded column). Capped at 2,000 trades per view.

## Tests

`filters.test.ts` (URL round trip, junk values ignored, counts, sorting); `stats.test.ts`
(outcome counts, win rate, R and money aggregates, fees/swap, empty sets).
