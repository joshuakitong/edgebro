# 18 · UI pass after the first test

The user's first round of feedback after testing phases 1–8 on dev (2026-11-30).

## Changes

1. **Sign-in:** "Your XAUUSD journal." becomes "Your trading journal."
2. **Cursor:** every clickable control (buttons, links, summaries, selects, checkboxes, date and
   time pickers) shows the pointer cursor; disabled buttons show not-allowed.
3. **No em dashes** in the UI. Empty values show `-`; prose uses a colon, comma or brackets.
4. **Rating** is A+, A, B, C, F: 0 misses A+, 1 A, 2 B, 3 C, 4 or 5 F. Stored ratings are
   remapped (A- → A, C+ → C, C- → F).
5. **Setup checklist:** all five boxes are manual. "Inside a killzone" and "RR of 2 or more"
   start ticked on a new trade and can be unticked; nothing reads the time or the RR for them.
6. **Risk %** on the trade form, default 1, stored in `trades.risk_percent`. Its hint shows the
   dollar risk against the account's starting balance.
7. **Lot size fills SL and TP.** Changing lot or Risk % sets SL = balance × risk % ÷ (lot × 100)
   as a distance and TP at the current RR (2 when none). Typing SL or TP afterwards overrides.
   Without a starting balance on the account, nothing is filled and the hint says why.
8. **Trade page in two parts.** Pre-trade: Order, Analysis, Setup checklist, Charts (HTF, MTF,
   LTF), Pre-trade journal. Post-trade: Check-ins, Result (now with the exit date and time),
   Review, Outcome chart, Post-trade journal.
9. **Charts before saving.** On a new trade, pasted, dropped or picked charts are held in the
   browser and uploaded right after "Add trade" saves it.
10. **Settings** cards flow in masonry columns, each card directly under the one above.
11. **Confluence presets:** Displacement, FVG, Order block and SMT divergence are replaced by
    "High Probability POI"; "Equal highs/lows" becomes "Equal Liquidity". For existing data the
    removed presets are deleted when unused and archived when a trade uses them.

## Data changes

Migration `20261201100000_ui_pass.sql`: `trades.risk_percent` (0–100], the new rating check
with the remap, the new `ensure_default_tags()` and the confluence update for existing users.

## Tests

- Domain: grade mapping, `slDistanceForRisk`.
- Draft: manual RR/killzone checks, `sizeLevels` in $ and pips.
- Migrations: upgrade from old data (grade remap, confluence swap, used tag archived), new
  rating and risk % constraints, 33 default tags.
- Checked in a browser at 1280 and 390 wide: new trade page, staged chart, Settings.
