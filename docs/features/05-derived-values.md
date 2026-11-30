# 05 — Derived values and setup rating

Phase 1 — Core journal · Branch `feat/derived-values` · Status: **done**

## Goal

One pure, unit-tested TypeScript module for every number EdgeBro derives, so the trade form,
lists, imports and reports never compute them differently (per `docs/PLAN.md` → Data model).

## What it covers (`src/domain/`)

| Function                                 | Rule                                                                                       |
| ---------------------------------------- | ------------------------------------------------------------------------------------------ |
| `directionFor(orderType, chosen)`        | Buy Limit → buy, Sell Limit → sell, Market Execute → the chosen direction                  |
| `slFromDistance` / `tpFromDistance`      | Buy: SL below entry, TP above. Sell: the reverse. Sell 4000, SL 10, TP 20 → 4010 / 3980    |
| `distance(entry, price)`                 | Absolute distance in price dollars, rounded to the symbol's digits                         |
| `toPips` / `fromPips`                    | Per symbol. XAUUSD pip size 0.1, so $1 = 10 pips                                           |
| `levelSideOk`                            | SL on the losing side and TP on the winning side of entry                                  |
| `riskReward(entry, sl, tp)`              | TP distance ÷ SL distance; `null` when SL distance is 0                                    |
| `rMultiple(entry, initialSl, exit, dir)` | Signed move ÷ initial risk                                                                 |
| `estimatePnl(entry, exit, lots, dir)`    | Move × lots × contract size (XAUUSD 100 oz/lot), before fees                               |
| `riskAmount(entry, sl, lots)`            | Money at risk if SL hits                                                                   |
| `autoChecks({ rr, killzone })`           | RR ≥ 2 and "a killzone is set" tick themselves                                             |
| `ratingFor(checks)`                      | Unchecked count → A+, A-, B, C+, C-, F                                                     |
| `missedChecks(checks)`                   | Names of unchecked boxes, shown on the trade page                                          |
| `rFromResult(result, rr)`                | Default R when there's no exit price: Full TP → RR, Full SL → −1, BE → 0, others need exit |
| `outcomeOf(result)`                      | win / loss / breakeven / cancelled, for stats                                              |

## Decisions

- **Symbols** live in code (`SYMBOLS`), not a table: XAUUSD now, others added as one line each.
- **R uses the initial SL**, the SL before any check-in moved it, so moving SL to BE doesn't turn a
  normal winner into a huge R.
- **Win rate** counts Full and Partial TP as wins, Full and Partial SL as losses, BE separately,
  and never counts Cancelled.

## Tests

`src/domain/trade.test.ts`: the plan's worked example (sell 4000 / SL 10 / TP 20), buy mirror,
pip conversion both ways, wrong-side levels, RR edge cases, every rating grade, R from results.
