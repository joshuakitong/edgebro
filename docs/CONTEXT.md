# EdgeBro — Context

Domain knowledge and decisions behind the plan. **`docs/PLAN.md` stays the source of truth for
scope and phases** — this file is the "why" and the detail that doesn't fit there. Read both at
the start of a session.

## Who this is for

Single user: Joshua (joshuakitong@gmail.com). Trades XAUUSD on an FTMO account via MT5, mainly
the NY open killzone, set-and-forget with scheduled check-ins. Also backtests. EdgeBro replaces
a Google Keep journal and is modeled on EdgeFlo's trade journal page: trade details on the left;
HTF/MTF/LTF chart slots, review/reflection, mistakes, and entry/exit emotions on the right.

## Done so far

- **Phase 0 is done** (2026-11-30). Scaffold (feature 01) and auth (feature 02) are merged to
  `main`. Sign-in, sign-out and rejection of other Google accounts are verified on production
  (`https://edgebro.vercel.app`).
- **Migration `is_authorized_user()`** is applied to both projects. Every RLS policy from Phase 1
  on calls it together with `user_id = auth.uid()`.
- **Phases 1–8 are built** (2026-11-30, features 03–17 plus route splitting) on the `develop`
  branch, in one autonomous run the user asked for; they test everything once at the end. Each
  feature has its own spec in `docs/features/` and its own PR into `develop`. One PR
  `develop` → `main` carries the lot.
- **Server keys:** none. MT5 sync was removed and the AI review moved off the API on
  2026-12-02/03, so Vercel needs no `SUPABASE_SECRET_KEY` or `ANTHROPIC_API_KEY`. New migrations
  go straight to `edgebro-prod` (the dev project was deleted on 2026-12-18); see "Applying
  migrations" below.

## Applying migrations

There's no Supabase CLI login on the build machine, so migrations are checked in CI against
PGlite (a real Postgres in WebAssembly with a stub of Supabase's `auth` and `storage` schemas,
`supabase/test/`), including RLS, then applied by hand:

- **Supabase CLI (recommended):** `npx supabase login`, then
  `npx supabase link --project-ref <ref>` and `npx supabase db push --remote` (without
  `--remote` the CLI targets a local Docker database). It applies every file in
  `supabase/migrations/` in order and records them. The first one (`is_authorized_user`) is
  `create or replace`, so re-applying it is harmless.
- **SQL editor:** paste each file in filename order.

There's no dev database since 2026-12-18 (`edgebro-dev` was deleted to free a project slot), so
migrations go to `edgebro-prod` directly, still only after the user's go-ahead.

## Build decisions worth knowing

- **`is_backtest` lives on `trading_days`**, not only on trades: a backtest of a date never
  shares a row or biases with the live day. Trades inherit it.
- **Stored derived values:** `rating`, the five checks and `r_multiple` are written on save (all
  from `src/domain/trade.ts`) so lists and reports can query them. RR and distances aren't stored.
- **R uses the initial SL** (before any check-in moved it), from `trade_adjustments`.
- **Win rate** = wins ÷ (wins + losses + BE). Cancelled and open trades never count.
- **Imported trades** (MetriX CSV or MT5 sync, no journaled match) are flagged `is_imported`
  and labelled "Imported" for good; editing never clears it.
- **Live/Backtest and account** are one shared preference in localStorage (`edgebro.scope`),
  used by every page and kept across sign-out; they are not in the URL.
- **Tag kind names (2026-12-01):** the database kind `confluence` is shown as "Entry Model" and
  `secondary_poi` as "Confluences"; only the labels changed. "High Probability POI" is gone.
- **Live/backtest follows the account type** (2026-12-01): a trading day's `is_backtest` is set
  by a database trigger from its account (`backtest` type → backtest, any other → live), never
  picked by hand; an account with entries can't switch between the two.
- **Accounts follow the mode:** backtest-type accounts appear only under Backtest, every other
  type only under Live (filters, including Journal's, and the New entry dialog). The calendar week starts on Sunday.
- **Killzone and POI type are stored as label text**, so renaming a preset doesn't rewrite history.
- **Domain code** (`src/domain/import`, `src/domain/stats|reports|review`) uses `.js` import
  specifiers, left from when Vercel functions imported it; there are no functions now.
- **MetriX CSV**: semicolon-separated, `Ticket;Open;Type;Volume;Symbol;Price;SL;TP;Close;Price;…`
  (confirmed on a real export); its time zone isn't documented, so the import asks.
- **AI review** runs on the user's Claude plan, not the API: the Review page copies a prompt
  (instructions + the period's trades) for a Claude chat, and saves the JSON reply pasted back.
- **Supabase:** one project, `edgebro-prod` (Singapore), with the Google provider enabled.
  `edgebro-dev` was deleted on 2026-12-18, so Vercel Preview/Development env vars point at a
  project that no longer exists and previews can't sign in.
- **Google Auth Platform app is in Testing mode**, with only the one email as a test user. The
  app must still enforce its own allowlist (email check + RLS) regardless, since Testing mode
  status can change.
- **Vercel:** project imported; Production env vars point at `edgebro-prod`, Preview/Development
  at `edgebro-dev`.
- **`.env.local` has dev values.** `VITE_SUPABASE_ANON_KEY` holds the new publishable key
  (`sb_publishable_...`) — Supabase is deprecating legacy anon keys. The secret key
  (`sb_secret_...`) must never go in client code or `.env.local`.
- **`VITE_SUPABASE_URL` is the project's base URL** (`https://<ref>.supabase.co`), never the
  `/auth/v1/callback` URL. The callback URL only belongs in Google Cloud Console. Using it as
  the base URL broke sign-in once with "OAuth state parameter missing".

## Workflow rules (binding from now on)

Every feature: **plan → execute → test → deploy**.

1. **Plan** — write `docs/features/NN-slug.md` (goal, acceptance criteria, data changes, UI/UX,
   tests) and **wait for approval** before writing any code.
2. **Execute** — on branch `feat/<slug>`, build the data, logic **and UI** for the feature, then
   open a PR. **Never push directly to `main`** — feature 01 did, as a one-off bootstrap
   exception for an empty repo; don't repeat it.
3. **Test** — CI green, plus a manual check of the Vercel preview against the spec's acceptance
   criteria, at desktop and phone width.
4. **Deploy** — merge happens on the user's go-ahead. Migrations go to `edgebro-prod` only after
   explicit OK.

Ask before changing the data model outside the current feature's scope.

## UI/UX

Decided 2026-11-30: UI is built with each feature, not saved for a polish pass at the end.

- **Tailwind CSS**, utility classes in components. No other CSS framework or component library.
- **Dark theme only.** Clean and simple: neutral near-black surfaces, one accent colour, plenty
  of spacing, few borders. No light mode or theme toggle.
- **Design tokens** (colours, radius, fonts) live in one place, the Tailwind theme in
  `src/index.css`. Components use the tokens rather than raw colour values.
- **Trading colours:** green for profit and bullish, red for loss and bearish, amber for
  warnings (such as RR under 2), neutral for BE and cancelled.
- **Numbers** (prices, lots, RR, P&L) use tabular figures so columns line up.
- **Shared components** (button, input, select, card, tag chip) live in `src/ui/`. A feature
  adds one there only when a second screen needs it.
- **Each spec's UI/UX section** gives a wireframe per screen, its empty, loading, error and filled
  states, and its layout at phone width.
- **Accessible basics:** visible keyboard focus, labels on every input, colour is never the only
  signal (a loss also shows a minus sign).

## Journal template (Keep), verbatim, with meanings

**Trend bias:** `HTF(4h)-bias` / `MTF(1h)-bias` / `LTF(15m)-bias` — Bullish / Bearish /
Consolidating.

**Trade:**

| Keep field | Meaning                                                                                                                                                                                                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| O          | Order type (Market Execute / Buy Limit / Sell Limit)                                                                                                                                                                                       |
| LS         | Lot size (quick picks 0.67 / 0.8 / 1 / 1.25 / 1.33, any number allowed)                                                                                                                                                                    |
| E          | Entry price                                                                                                                                                                                                                                |
| SL / TP    | Written as **distance** in price dollars (entry 4000, SL 3990, TP 4020 → SL: 10, TP: 20). Store prices; show price and distance both ways; typing either derives the other. Also show pips (XAUUSD: $1 = 10 pips, pip size set per symbol) |

**TA:**

| Keep field | Meaning                                                                                            |
| ---------- | -------------------------------------------------------------------------------------------------- |
| B          | Trade bias                                                                                         |
| POI        | Primary = timeframe + type (OB, FVG, SZ, DZ), e.g. "15m FVG"; secondary POI tag: FGZ 0.618 / 0.768 |
| EM         | Entry model (liquidity sweep + market shift)                                                       |
| EE         | Entries and exits reasoning (free text)                                                            |
| HTFC       | Dropped — equals "bias alignment" in the rating checklist below                                    |
| KZ         | Killzone (NY open / NY noon, editable list)                                                        |
| RR         | Derived from distances; warns under 2                                                              |
| R          | Rating, auto-computed, never hand-picked                                                           |

Plus: Notes, Pre-Journal, Check-in Journal (repeatable — "2nd Check-in…"), Result, Post-Journal.

One trading day can hold several trades (e.g. a cancelled limit order, then a re-entry). Days
hold the three biases plus a day note; trades sit under days.

## Rules and lists

- **Rating** — five checks: bias alignment, high-probability POI, entry model (liquidity sweep +
  market shift), inside a killzone, RR ≥ 2. Unchecked count → grade: 0→A+, 1→A, 2→B, 3→C,
  4 or 5→F (changed 2026-11-30 from A+/A-/B/C+/C-/F). RR and killzone start ticked on a new trade
  and are unticked by hand, never read from the time or RR; the trade page shows which checks
  were missed.
- **Risk %** — stored per trade, default 1%. Lot size and Risk % fill SL and TP as distances:
  SL = balance × risk % ÷ (lot × 100), TP keeps the current RR or 2. The balance is the
  account's starting balance.
- **Results** — Full TP, Partial TP, BE, Partial SL, Full SL, Cancelled. Cancelled keeps its
  plan, screenshots and journals, has no fill, and never counts in win rate.
- **Backtest** — a checkbox ("Is this a backtest trade?") that asks for trade date _and_ time; no
  emotion fields on backtests; backtest and live stats never mix.
- **Emotions** (preset tags, no intensity score): calm, confident, patient, anxious, hesitant,
  FOMO, frustrated, greedy, revenge, bored, relieved, satisfied. Captured pre-trade, per
  check-in, and post-trade.
- **Mistakes** (editable tags): entered outside killzone, chased price, moved SL without a rule,
  closed early, oversized lot, skipped checklist, traded against HTF bias, traded over news.
- Check-ins have a **"Moved exit level(s)"** checkbox that records old → new entry/SL/TP in an
  adjustment history.
- Also brought in from EdgeFlo: **"I followed my trade plan"** checkbox, **trade management**
  free text, **previous/next trade** navigation.
- **Screenshots** — four slots: HTF, MTF, LTF (plan) plus outcome with a timeframe the user
  chooses. Paste-from-clipboard must work.
- **Accounts** — new entries default to the most recent entry's account.
- **Times** stored in UTC; shown in Philippine time with NY time alongside.
- **Desktop first**, responsive enough for phone.
- **Later phases (don't build yet):** MetriX CSV import, read-only MT5 EA auto-sync (never
  trades), FTMO MetriX-style reports, Keep import, optional AI review of repeated mistakes.
