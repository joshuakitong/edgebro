# 06 — Tags and presets

Phase 1 — Core journal · Branch `feat/tags` · Status: **done**

## Goal

The editable preset lists every journal field picks from: emotions, confluences, POI types,
secondary POI, killzones and mistakes. Seed them with the lists from `docs/CONTEXT.md`, let you
add, rename and archive, and give later forms one tag picker.

## Acceptance criteria

1. On first sign-in the presets are created once; editing or archiving them later never
   re-seeds.
2. `/settings` shows one card per list with rename, archive/restore and add.
3. `TagPicker` shows active tags of one kind as toggle chips, supports single and multi-select,
   and "type to add" (Enter) that reuses an existing label case-insensitively.
4. An archived tag disappears from pickers but stays visible on trades already using it.
5. Labels are unique per list, case-insensitive (database index).

## Data changes

`tags` (`kind`, `label`, `sort`, `archived`) with RLS, a unique index on
`(user_id, kind, lower(label))`, and `ensure_default_tags()` which seeds only when the user has
no tags at all.

## UI/UX

Settings: a two-column grid of cards on desktop (one column on phones), each a list with
Rename/Archive on hover (always visible on touch) and an add row at the bottom. Archived tags sit
in a collapsed "Archived (n)" disclosure.

Pickers: rounded chips; selected chips take the field's tone (accent by default, red for
mistakes, so a mistake reads as a mistake at a glance). A dashed "+ Add" chip at the end grows
when focused.

## Decisions

- Seed defaults in SQL, not client code, so dev and prod get the same lists and the logic is
  tested in PGlite.
- Default confluences beyond the Keep template's "LQ + MS": displacement, FVG, order block,
  equal highs/lows, SMT divergence. All editable.

## Tests

PGlite: seeding happens once, never for a stranger, duplicate labels rejected. Component:
TagPicker kind filtering, archived-but-selected, single/multi, add, reuse.
