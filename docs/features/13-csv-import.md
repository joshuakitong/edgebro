# 13 — FTMO MetriX CSV import

Phase 4 — FTMO CSV import · Branch `feat/csv-import` · Status: **done**

## Goal

Upload the MetriX trading-journal CSV; every deal lands in `broker_deals`, is matched to a
journaled trade (account, symbol, direction, open time ±5 min) or becomes a draft trade, and
fills the exit, close time, P&L, commission and swap. Re-importing never duplicates.

## Acceptance criteria

1. `/import`: pick account (live accounts only), the file's time zone (FTMO server time by
   default, or UTC / PHT), and drop or choose a CSV.
2. A preview lists every row with PHT open time, side, lots, symbol, ticket, open → close, profit
   and the planned action: matches a journaled trade (with minutes off, linking to it), already
   linked (update), new draft, or unreadable (with the reason).
3. Import shows progress, then a summary (matched / updated / drafts / skipped, per-deal errors)
   and a link to review the drafts (`/trades?draft=1`, also a chip in the trade filters).
4. Matching never takes a trade twice, prefers the closest time, then the closest price.
   The journal's own plan (entry, SL, TP, result) is never overwritten; blanks are filled.
   R is recomputed from the fill against the initial SL.
5. Re-importing the same file updates the same trades and deals and creates nothing new.
6. Past imports are listed with their counts.

## Format (researched)

A real MetriX export (public demo file) is semicolon-separated with header
`Ticket;Open;Type;Volume;Symbol;Price;SL;TP;Close;Price;Swap;Commissions;Profit;Pips;"Trade duration in seconds"`,
quoted `YYYY-MM-DD HH:MM:SS` times, lowercase `buy`/`sell`, and `0` for an unset SL/TP. The
parser also reads comma/tab files, European decimals, title rows above the header, and the
MT5 terminal's Positions layout (repeated `Time`/`Price` columns).

**Not confirmed:** whether MetriX times are server time or browser time — hence the picker and
the hint to compare one trade with MT5.

## Data changes

`imports` (run log) and `broker_deals` (unique per account + position, raw row kept, linked
trade). Draft trades use the existing `is_draft` and `mt5_position_id` columns.

## Decisions

- Matching and fill logic live in `src/domain/import/` with no browser APIs, so the MT5 ingest
  endpoint (Phase 5) runs the exact same code with the service-role client.
- Drafts land on the PH date of the open, under a live trading day for the account.
- Result is inferred only when the journal has none: within 10% of risk → BE; near TP/SL →
  full; otherwise partial.

## Tests

CSV parsing (quotes, delimiters, BOM, amounts, time zones incl. US DST, both layouts, the real
sample, error rows); matching (window, direction, one-to-one, linked re-imports, skips);
result inference; fills; drafts; PGlite upsert uniqueness.
