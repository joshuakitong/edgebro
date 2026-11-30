# 12 — Calendar

Phase 3 — Trade list and calendar · Branch `feat/calendar` · Status: **done**

## Goal

A month view of the journal: each day's R or P&L and trade count, coloured by result, with
weekly totals and the month's stats underneath.

## Acceptance criteria

1. `/calendar` shows a Sunday-first month grid (Monday-first until 2026-12-01) with ‹ › and Today, plus Live / Backtest
   (never mixed), account filter and an R / $ switch. All of it is in the URL.
2. A day with trades shows its total R (or net $) and trade count, tinted green (net positive),
   red (net negative), grey (breakeven) or plain (only cancelled or open trades).
3. Clicking a day opens it; when several accounts traded that date it opens the trade list
   filtered to that date instead.
4. A weekly total column on wide screens and the month's summary strip below the grid.
5. On phones, cells are compact squares showing the date and value; today is highlighted.

## Tests

`calendar.test.ts`: grid shape and padding days, month parsing and year wrap, per-date
aggregation across accounts and tones, weekly totals.
