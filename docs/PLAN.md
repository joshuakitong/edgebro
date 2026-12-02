# EdgeBro — Build Plan v1

Nov 26, 2026 · @Joshua2

**Next session:** start with "First steps" near the end.

## Overview

EdgeBro is a single-user web journal for XAUUSD trades, live and backtest, built in 9 phases. It replaces the Google Keep journal with structured fields, adds the two things Keep can't hold (HTF/MTF/LTF/outcome screenshots and emotion tags), and later pulls FTMO trades from MT5 automatically.

It is modeled on EdgeFlo's journal flow: trade data comes in, then you add charts, emotions and a reflection on top. It is not a trading platform and never places orders.

In scope for v1: trading days, trades (live, backtest), check-ins, screenshots, emotion and confluence tags, accounts, trade list, calendar. Later phases: FTMO/MT5 import, reports, Keep import. Out of scope for now: AI analysis (kept as a final, optional phase).

## Decisions locked

| Area        | Decision                                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------------------ |
| Frontend    | React + Vite + TypeScript, responsive (desktop first, usable on phone)                                                   |
| Backend     | Supabase (Postgres, Auth, Storage, row-level security); no serverless functions (the AI review runs in your Claude chat) |
| Hosting     | Vercel, auto-deploy from `main`, preview deploys per branch                                                              |
| Auth        | Google sign-in through Supabase Auth, locked to joshuakitong@gmail.com (allowlist check plus RLS)                        |
| Repo        | New repo `edgebro` on the personal GitHub account, not the org; private                                                  |
| Trade types | Live, Backtest (checkbox, asks for date and time), Cancelled (result status)                                             |
| Emotions    | Preset tags, no intensity score; captured pre-trade, per check-in, post-trade; live trades only                          |
| Stats       | Live and backtest always kept separate                                                                                   |
| Accounts    | Each trade tagged to an account; new entries default to the most recent entry's account                                  |
| Screenshots | Image uploads: HTF, MTF, LTF under the plan; one outcome image with a chosen timeframe                                   |
| Time        | Stored in UTC; shown in Philippine time with NY time alongside                                                           |
| Instrument  | Multi-symbol ready, XAUUSD as the default                                                                                |
| UI          | Tailwind CSS, dark theme only, clean and simple; every feature ships its own UI/UX, not a later polish pass              |

## Journal entry

Each entry follows the Keep template in two levels: a **trading day** holds the three biases and a day note, and one or more **trades** sit under it. This matches entries like the Nov 12 one, where a cancelled limit order was followed by a re-entry on the same day.

### Trading day

| Keep field               | EdgeBro field | Input                             |
| ------------------------ | ------------- | --------------------------------- |
| HTF(4h)-bias             | HTF bias      | Bullish / Bearish / Consolidating |
| MTF(1h)-bias             | MTF bias      | Bullish / Bearish / Consolidating |
| LTF(15m)-bias            | LTF bias      | Bullish / Bearish / Consolidating |
| Note (e.g. bank holiday) | Day note      | Free text                         |

Timeframes default to 4h / 1h / 15m and are editable per day.

### Trade

| Keep field                      | EdgeBro field      | Input                                                                                                                                           |
| ------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| O                               | Order type         | Market Execute / Buy Limit / Sell Limit                                                                                                         |
| (implied)                       | Direction          | Buy / Sell; set by the order type, asked only for Market Execute                                                                                |
| LS                              | Lot size           | Quick picks 0.67 / 0.8 / 1 / 1.25 / 1.33, or any number                                                                                         |
| E                               | Entry price        | Number                                                                                                                                          |
| SL                              | Stop loss          | Enter price or distance; the other is derived                                                                                                   |
| TP                              | Take profit        | Enter price or distance; the other is derived                                                                                                   |
| B                               | Trade bias         | Bullish / Bearish / Consolidating                                                                                                               |
| POI                             | Point of interest  | Primary: timeframe + type (OB, FVG, SZ, DZ), e.g. 15m FVG; secondary (tagged as such): FGZ 0.618 / 0.768                                        |
| EM (LQ + MS)                    | Entry model        | Confluence tags + free text                                                                                                                     |
| EE                              | Entries and exits  | Free text (reasoning for E, SL, TP placement)                                                                                                   |
| KZ                              | Killzone           | NY open / NY lunch / NY noon (editable list)                                                                                                    |
| RR                              | Risk to reward     | Derived from SL and TP distances; warns under 2                                                                                                 |
| R                               | Rating             | Auto-graded from the setup checklist (see Setup rating)                                                                                         |
| Notes                           | Notes              | Free text                                                                                                                                       |
| Pre-Journal                     | Pre-trade journal  | Free text + emotion tags                                                                                                                        |
| Check-in Journal, 2nd Check-in… | Check-ins          | Repeatable: time, text, emotion tags; a "Moved exit level(s)" checkbox opens new entry/SL/TP inputs and logs each change to the trade's history |
| Result                          | Result             | Full TP / Partial TP / BE / Partial SL / Full SL / Cancelled                                                                                    |
| Post-Journal                    | Post-trade journal | Free text + emotion tags                                                                                                                        |
| (new)                           | Screenshots        | HTF, MTF, LTF plan images; outcome image with timeframe                                                                                         |
| (new)                           | Times              | Entry and exit time; backtest asks for trade date and time                                                                                      |
| (new)                           | P&L                | Money and R; filled from MT5 import when available                                                                                              |

### Added from EdgeFlo's journal

| EdgeFlo field            | EdgeBro field        | Input                                                                                                                                                                                                                        |
| ------------------------ | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mistakes                 | Mistakes             | Tags from an editable list, starting with: entered outside killzone, chased price, moved SL without a rule, closed early, oversized lot, skipped checklist, traded against HTF bias, traded over news; type to add a new one |
| I followed my trade plan | Followed plan        | Checkbox                                                                                                                                                                                                                     |
| Trade Management         | Trade management     | Free text, e.g. SL to BE after 1R, set and forget                                                                                                                                                                            |
| Duration, Fees, Swap     | Duration, fees, swap | Derived from times; fees and swap from MT5 import                                                                                                                                                                            |
| Previous / Next Trade    | Trade navigation     | Buttons on the trade page                                                                                                                                                                                                    |

### Derived prices

SL and TP are stored as prices and shown both ways. For a sell at 4000 with SL 10 and TP 20, EdgeBro shows SL 4010 (10) and TP 3980 (20). Typing either the price or the distance fills the other; RR updates live. Distances show in both dollars and pips (XAUUSD: $1 = 10 pips, pip size set per symbol), and you can type in either unit; the other converts as you type.

### Setup rating

The rating is computed from five checklist boxes on the trade, not picked by hand. All five checked is A+; each unchecked box drops one grade, and four or more misses is F.

| Unchecked | Rating |
| --------- | ------ |
| 0         | A+     |
| 1         | A      |
| 2         | B      |
| 3         | C      |
| 4 or 5    | F      |

The five checks: bias alignment (replaces HTFC from Keep), high-probability POI, entry model (liquidity sweep + market shift), inside a killzone, RR of 2 or more. All five are ticked by hand; RR and killzone start ticked on a new trade and can be unticked. The trade page shows which checks were missed.

### Cancelled setups

A trade marked Cancelled keeps its full plan, screenshots and journals but has no fill. It counts in a separate "cancelled" tally, never in win rate.

## Data model

Eleven Supabase tables, all owned by one user and protected by row-level security (`user_id = auth.uid()`).

| Table              | Holds                                             | Key columns                                                                                                                                                                                                                                                                                                |
| ------------------ | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `accounts`         | FTMO Phase 1, Phase 2, funded, personal, backtest | name, type, platform (MT5), mt5\_login, starting\_balance, archived                                                                                                                                                                                                                                        |
| `trading_days`     | One per date per account                          | account\_id, date, htf/mtf/ltf bias + timeframes, day\_note                                                                                                                                                                                                                                                |
| `trades`           | Every live, backtest or cancelled trade           | trading\_day\_id, is\_backtest, symbol, direction, order\_type, lot\_size, entry, sl, tp, trade\_bias, poi\_tf, poi\_type, poi\_note, entry\_model, entries\_exits, killzone, rating, notes, pre\_journal, post\_journal, result, opened\_at, closed\_at, exit\_price, pnl, r\_multiple, mt5\_position\_id |
| `trade_checkins`   | Repeatable check-ins                              | trade\_id, at, body, new\_sl, new\_tp                                                                                                                                                                                                                                                                      |
| `screenshots`      | Four slots per trade                              | trade\_id, slot (htf, mtf, ltf, outcome), timeframe, storage\_path                                                                                                                                                                                                                                         |
| `tags`             | Editable presets                                  | kind (emotion, confluence, poi\_type, killzone, result), label, sort                                                                                                                                                                                                                                       |
| `trade_tags`       | Confluences on a trade                            | trade\_id, tag\_id                                                                                                                                                                                                                                                                                         |
| `journal_emotions` | Emotions per journal moment                       | trade\_id, checkin\_id (nullable), phase (pre, checkin, post), tag\_id                                                                                                                                                                                                                                     |
| `broker_deals`     | Raw MT5 or CSV rows before matching               | account\_id, position\_id, symbol, side, volume, open/close time and price, profit, commission, swap, source, raw json                                                                                                                                                                                     |
| `imports`          | Import runs and their outcomes                    | account\_id, source (csv, mt5\_bridge), started\_at, rows, matched, created                                                                                                                                                                                                                                |

The eleventh table, `trade_adjustments` (trade\_id, checkin\_id, at, field, old\_value, new\_value), keeps every moved entry, SL or TP. `tags.kind` also covers mistake and secondary\_poi. `trades` gains followed\_plan, trade\_management, and the five checklist booleans the rating is computed from.

RR, SL/TP distances and R-multiple are computed in one shared TypeScript module (unit-tested), not stored twice. Screenshots go to a private Storage bucket, compressed to WebP in the browser before upload.

## Phases

Nine phases, each shippable on its own; Phases 0–3 replace Keep, 4–5 connect FTMO, 6–8 add analysis. Each phase ends with a deploy to Vercel and a short manual test by you.

### Phase 0 — Foundation

- Repo `edgebro` (private, personal account), Vite + React + TS, ESLint, Prettier, Vitest, Playwright.
- Supabase dev and prod projects, SQL migrations in the repo, Google OAuth with the email allowlist.
- Vercel project linked to the repo; env vars for Supabase URL and anon key.
- `CLAUDE.md` with conventions, commands and this plan's phase list and the four-step workflow.

**Done when:** signing in with joshuakitong@gmail.com works on the Vercel URL, any other Google account is rejected, and CI runs lint + tests on every push.

**Status: done** (2026-11-30) — features 01-scaffold and 02-auth; sign-in, sign-out and rejection verified on production.

### Phase 1 — Core journal

- UI foundation: Tailwind CSS, dark theme tokens, app layout (header, navigation, content area), shared UI components; restyle the existing auth screens.
- Accounts CRUD, default account = most recent entry's account.
- Trading day form (three biases, day note) and trade form mirroring the Keep template.
- Live/backtest checkbox; backtest asks for date and time and hides emotion fields.
- Derived SL/TP price ↔ distance and RR; quick-pick lot sizes.
- Repeatable check-ins; emotion and confluence tags from editable presets.
- Cancelled and partial results; setup-checklist auto-rating; mistake tags; followed-plan checkbox; adjustment history on check-ins; dollar/pip distances.

**Done when:** you can re-enter the Nov 12 and Nov 13 Keep entries (including the cancelled order and the BE re-entry) with no information lost, and the derived-value module has unit tests.

**Status: built, awaiting your test** (2026-11-30) — features 03–09 (UI foundation, accounts, derived values, tags, trading days, trades, check-ins).

### Phase 2 — Screenshots

- Four image slots per trade (HTF, MTF, LTF, outcome + timeframe picker).
- Upload by drag-and-drop, file picker, or paste from clipboard (TradingView's copy-chart-image).
- Browser-side WebP compression, private bucket, signed URLs, full-screen viewer with arrow-key navigation.

**Done when:** a pasted TradingView chart appears in its slot in under 3 seconds and survives a page reload.

**Status: built, awaiting your test** — feature 10. Paste → WebP upload verified in a browser against a mocked backend.

### Phase 3 — Trade list and calendar

- Trade list: filter by account, live/backtest, result, rating, killzone, date range; sort by date.
- Month calendar: per-day P&L or R and trade count, colored by result; click a day to open it.
- Live and backtest views never mix.

**Done when:** Keep is no longer needed for daily journaling.

**Status: built, awaiting your test** — features 11 (trade list) and 12 (calendar).

### Phase 4 — FTMO CSV import

- Upload the MetriX trading-journal CSV; rows land in `broker_deals`.
- Auto-match each deal to a journaled trade by account, symbol, direction and open time (±5 min); unmatched deals become draft trades.
- Fill exit price, close time, P&L, commission and swap from the deal; recompute R.
- Re-importing the same file creates no duplicates.

**Done when:** a full MetriX export imports cleanly and every deal is either matched or a draft.

**Status: built, awaiting your test** — feature 13. Format checked against a real public MetriX export; time zone still to confirm with yours.

### Phase 5 — MT5 auto-sync

- Vercel endpoint `/api/mt5/ingest` with a per-account secret token.
- Read-only MT5 Expert Advisor that sends opened, modified, closed and cancelled orders to that endpoint (details in the next section).
- On terminal start, the EA back-fills recent history so trades closed while MT5 was off still arrive.

**Done when:** a trade placed and closed on the FTMO account appears in EdgeBro within a minute, with no manual step.

**Status: removed (2026-12-02)** — feature 14 was built, then taken out of the app at the user's request: no EA, no ingest endpoint, no sync dialog. The `mt5_tokens`/ingest columns and `broker_deals` stay in the database (the CSV import uses `broker_deals`).

### Phase 6 — Reports

- MetriX-style stats per account: balance curve, win rate, average win and loss, average RR, expectancy, profit factor, trade count, lots.
- Process stats: by rating, missed checklist item, killzone, POI type, confluence, mistake and emotion tag; cancelled count.
- Live and backtest reported separately.

**Done when:** headline numbers match the FTMO MetriX page for the same account and period.

**Status: built, awaiting your test** — feature 15.

### Phase 7 — Keep journal import

- Paste or upload Keep notes; a parser reads the template blocks into days and trades.
- Review screen to fix anything the parser couldn't read before saving.

**Done when:** the Nov 9–13 journal imports with only minor manual fixes.

**Status: built, awaiting your test** — feature 16. Parser built from the template; needs your real notes.

### Phase 8 — AI review (optional, later)

- Weekly or on-demand review of journaled trades for repeated mistakes and blind spots.
- Scoped separately when you're ready.

**Status: built, awaiting your test** — feature 17. Runs on your Claude plan: Copy for Claude, paste into a chat, paste the reply back. No API key.

## FTMO and MT5 connection

Fully automatic sync is possible with a small read-only Expert Advisor on your MT5 terminal; the CSV import is the fallback and the way to load old history. Claude can't log in to FTMO or MT5 on your behalf, so one of these has to run on your side.

| Option                      | How it works                                                                                               | Automatic?                                          | Cost         | Phase             |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------ | ----------------- |
| MetriX CSV import           | Client Area → Accounts Overview → MetriX → Trading Journal → Export → CSV, then upload to EdgeBro          | No, one upload per batch                            | Free         | 4                 |
| MT5 bridge EA (recommended) | An EA on any chart listens for order and deal events and posts them to EdgeBro's endpoint via `WebRequest` | Yes, whenever MT5 is open; back-fills on next start | Free         | 5                 |
| Cloud MT5 API service       | A third-party service holds a read-only (investor) login and syncs 24/7                                    | Yes, even with your PC off                          | Paid monthly | Optional, after 5 |

The EA never opens, modifies or closes trades. FTMO permits EAs as long as they follow its trading rules, and this one doesn't trade at all, but confirm with FTMO support before running it on the challenge account.

One-time EA setup on your side: MT5 → Tools → Options → Expert Advisors → tick "Allow WebRequest for listed URL" and add the EdgeBro URL; then drop the EA on one chart with the account's token pasted into its inputs.

MT5 also records cancelled pending orders, so the EA can bring in your cancelled limit orders too, not only filled trades.

## Workflow: plan → execute → test → deploy

Every bullet in a phase is one feature, and every feature goes through the same four steps in its own Claude Code session and branch. A phase is finished when all its features are deployed and its "Done when" line passes.

1. **Plan feature.** In Claude Code's plan mode, write `docs/features/NN-<slug>.md`: goal, acceptance criteria, data changes, UI/UX, tests. The UI/UX section has a wireframe of each screen, its states (empty, loading, error, filled) and how it behaves at phone width. You approve or edit it before any code.
2. **Execute feature.** On branch `feat/<slug>`, Claude Code writes the migration, code, UI and tests to that spec, then opens a pull request.
3. **Test feature.** CI runs lint, typecheck, Vitest and a Playwright smoke test. You check the Vercel preview, which points at the dev Supabase project, against the spec's acceptance criteria, at desktop and phone width.
4. **Deploy feature.** Merge to `main`; Vercel deploys production. Apply the migration to the prod Supabase project only after your go-ahead, then tick the feature in `docs/PLAN.md`.

Session opener for Claude Code: "Read CLAUDE.md and docs/PLAN.md. Plan the next unticked feature in Phase N as docs/features/NN-slug.md and wait for my approval."

Guardrails for background runs: two Supabase projects (`edgebro-dev` for previews, `edgebro-prod` for real data); service-role keys only in Vercel env vars, never in the repo; no production migration without your OK.

## First steps

Do these in order before the first Claude Code session; steps 2–6 take about an hour.

- [x] **1. Review this plan.** Comment on anything to change; it becomes `docs/PLAN.md`.
- [x] **2. GitHub:** create private repo `edgebro` on the joshuakitong@gmail.com account (not the org), empty.
- [x] **3. Supabase:** create two projects, `edgebro-dev` and `edgebro-prod`, in the Singapore region; note each URL and anon key.
- [x] **4. Google sign-in:** in Google Cloud Console, create a Web OAuth client with both Supabase callback URLs as redirect URIs; paste the client ID and secret into each project's Authentication → Providers → Google.
- [x] **5. Vercel:** sign in with the same GitHub account; you'll import `edgebro` after its first commit.
- [x] **6. Claude Code:** install it if needed, clone `edgebro`, and add this plan as `docs/PLAN.md`.
- [x] **7. First session:** open Claude Code in the repo and use the session opener above to plan Phase 0's first feature.
- [x] ~~**Later, before Phase 5:** ask FTMO support about the EA~~ (MT5 sync removed 2026-12-02).

No secrets go in chat or in the repo; they go into Supabase, Google Cloud and Vercel settings only.

## Open questions

None right now; every answer so far is folded into the sections above. New questions get added here as features are planned.

## Backlog

Agreed for later (2026-12-02); each gets its own spec before it's built.

1. ~~**Missed setups**~~: done 2026-12-03, result "Missed" after "Cancelled".
2. **Daily plan / pre-market analysis checklist:** where it lives in the app is still open;
   discuss the spec when it's picked up.
3. **Export and backup** of the whole journal.
4. **Economic calendar** (ForexFactory's weekly feed, collected into our own table), likely one of
   the pre-market checklist items, so build it with or after item 2.
