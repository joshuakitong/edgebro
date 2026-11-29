# 09 — Check-ins and adjustment history

Phase 1 — Core journal · Branch `feat/checkins` · Status: **done**

## Goal

Keep's "Check-in Journal, 2nd Check-in…" as repeatable entries on a trade: time, text, emotion
tags, and a "Moved exit level(s)" option that changes entry/SL/TP and logs every change.

## Acceptance criteria

1. The trade page has a Check-ins section between the pre-trade journal and the result, listing
   "1st check-in", "2nd check-in"… with PHT · NY time, text, emotions and any level changes
   (e.g. "SL 4016.2 → 4008.2").
2. Add check-in: date and time (now, for live trades), text, emotions (live only), and
   "Moved exit level(s)" which opens new entry / SL / TP inputs prefilled with the current
   levels. Only changed values are applied and logged.
3. The trade form picks up moved levels immediately without losing other unsaved edits.
4. Edit changes time, text and emotions; a logged level move is fixed once logged.
5. Delete asks first and puts moved levels back, unless a later move changed them again.
6. R is measured against the SL from before the first check-in moved it.

## Data changes

`trade_checkins`, `trade_adjustments` (field, old → new, linked to the check-in), FK from
`journal_emotions.checkin_id`. `save_checkin()` and `delete_checkin()` do each write in one
transaction.

## Tests

PGlite: moves apply once and are logged, edits don't re-apply, emotions replace, delete restores.
Unit: `initialLevel`, `ordinal`.
