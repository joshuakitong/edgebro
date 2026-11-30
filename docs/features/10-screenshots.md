# 10 — Screenshots

Phase 2 — Screenshots · Branch `feat/screenshots` · Status: **done**

## Goal

The two things Keep can't hold, part one: chart images. Four slots per trade (HTF, MTF and LTF
for the plan, plus one outcome image with a chosen timeframe), added by paste, drop or file
picker, compressed in the browser and stored privately.

## Acceptance criteria

1. A Charts card heads the right column of the trade page: HTF · MTF · LTF tiles labelled with
   the day's timeframes, and a wide Outcome tile with a timeframe picker.
2. **Paste:** Ctrl/⌘+V pastes a clipboard image (TradingView's "Copy chart image") into the
   focused slot, else the hovered one, else the first empty one. Pasting while typing in a text
   field is left alone.
3. **Drop** an image on a tile or **click** an empty tile to pick a file. Replace and Remove on
   hover (always visible on touch).
4. Images are downscaled to 2560 px on the long edge and re-encoded as WebP (quality 0.85) before
   upload. One image per slot; replacing deletes the old file.
5. Files live in a private `screenshots` bucket under `<user id>/<trade id>/`; the app shows them
   through one-hour signed URLs. Nobody else can read or write that folder.
6. Clicking a filled tile opens a full-screen viewer; ← → move between charts, Esc closes.
7. Deleting a trade or a day removes its chart files too.
8. A brand-new trade shows "Add the trade first" in the Charts card (the files need its id).

## Data changes

Bucket `screenshots` (private, 10 MB, webp/png/jpeg) with owner-folder storage policies;
`screenshots` table (`trade_id`, `slot`, `timeframe`, `storage_path`, size), unique per
trade + slot, RLS also checks the path is in the owner's folder.

## Tests

Unit: resize maths, paths, paste-target order, clipboard image extraction, slot labels.
PGlite: private bucket, owner-folder storage policy, one row per slot, foreign-folder rejected.
Browser check (harness): a pasted PNG is compressed and uploaded as WebP to the focused slot.
