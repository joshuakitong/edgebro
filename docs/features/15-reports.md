# 15 — Reports

Phase 6 — Reports · Branch `feat/reports` · Status: **done**

## Goal

MetriX-style stats per account plus the process stats a Keep journal could never give: how each
rating, missed check, killzone, POI type, confluence, mistake and emotion actually performs.
Live and backtest always separate.

## Acceptance criteria

1. `/reports` with Live / Backtest, account, and period (this month, 30 days, this year, all time,
   custom range), all in the URL; one filter row scopes everything below it.
2. Headline tiles: balance and return (when an account is picked; otherwise net P&L), win rate
   with W/L/BE, average win and loss ($), profit factor and expectancy ($/trade), total and
   average R with average planned RR, max drawdown ($ and %), trades (cancelled, open), lots,
   best and worst trade. Money is net of fees and swap.
3. Balance curve: closed trades in close order from the account's starting balance; crosshair
   tooltip (trade #, close time, balance, that trade's P&L), arrow keys walk it, and a "Show as
   table" twin.
4. Process tables (trades, win %, total R with a diverging bar): by rating (grade order), missed
   checklist item, killzone, POI type, confluence, mistake, pre- and post-trade emotion,
   followed plan. Imported drafts count, so numbers can match MetriX.
5. Phone: tiles in two columns, tables drop the bar and keep the signed value.

## Decisions

- Chart follows the dataviz method: single series in the accent (no legend; the title names
  it), 2px line, 10% area wash, hairline grid, ≥8px end dot with a surface ring, clean ticks
  (1/2/2.5/5×10ⁿ, compact from 10K), crosshair snapping to the nearest trade.
- Profit/loss green vs red is only ΔE 6.5 for deuteranopes (validator), so it never carries
  meaning alone: bars go right or left of a zero line and every value is signed.
- Win rate excludes cancelled and open trades; BE counts as a closed non-win (as in the trade
  list). If MetriX counts BE differently, the numbers will differ by exactly the BE trades.

## Tests

`reports.test.ts` (balance curve, drawdown, headline numbers, grouping incl. multi-group trades),
`scale.test.ts` (ticks, compact labels).
