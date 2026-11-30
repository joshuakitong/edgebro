# 16 — Keep journal import

Phase 7 — Keep journal import · Branch `feat/keep-import` · Status: **done (needs your real notes to confirm)**

## Goal

Bring the old Google Keep journal in: a parser reads the template blocks into days and trades,
and a review screen fixes anything it couldn't read before saving.

## Acceptance criteria

1. `/import/keep` (linked from Import): pick account and live/backtest; paste a note (title +
   text) or upload Google Takeout Keep `.json` files (or `.txt`). Trashed, empty and non-journal
   notes are skipped.
2. The reader understands the template from `docs/CONTEXT.md`, leniently:
   - `HTF(4h)-bias` / `MTF(1h)-bias` / `LTF(15m)-bias`, including custom timeframes
   - `Note`
   - repeated `Trade:` blocks
   - `O`, `LS`, `E`
   - `SL` / `TP`: a distance, or a price when the value is large relative to the entry
   - `B`
   - `POI`: timeframe, type, note, and FGZ secondary
   - `EM`: confluences (LQ → Liquidity sweep, MS → Market shift) plus the text
   - `EE`, `HTFC` (→ bias alignment), `KZ`
   - `RR`: ignored, since it's derived
   - `R`: kept as "Keep rating: …" in notes, since ratings are now computed
   - `Notes`, `Pre-Journal`, `Check-in Journal` / `2nd Check-in…`, `Result`, `Post-Journal`
   - Multi-line values continue until the next key. Unknown lines go to notes.
3. Dates come from the title ("Nov 12", "November 13th, 2025", "11/9", "2026-11-10"), else the
   note's creation date (flagged), else you pick one.
4. Review shows each note's date, biases, day note, warnings, and per trade: include, order type,
   direction, entry, result, derived SL/TP/RR, killzone, POI, check-in count, notes, live grade.
   Save is blocked until every included trade is valid.
5. Saving reuses the trade form's model (`draftFromKeep` → `toColumns`), so derived values and
   ratings match hand-entered trades; days merge with existing ones (biases only overwritten
   where Keep had them).

## Not verifiable here

I don't have the real Nov 9–13 notes. The tests use a note built from the documented template
(the Nov 12 cancelled limit + BE re-entry). Expect to adjust a few readers when you import the
real ones.

## Tests

Reader (full Nov 12 sample, prices vs distances, unknown lines, warnings, every field reader,
title dates, Takeout handling); Keep → draft (distance derivation, tag linking, auto-grading).
