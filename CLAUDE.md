# CLAUDE.md

EdgeBro is a single-user web journal for XAUUSD trades (live and backtest), replacing a Google
Keep journal with structured fields, screenshots and emotion tags. It is not a trading platform
and never places orders. Full spec: [docs/PLAN.md](docs/PLAN.md). Domain detail, decisions and
current setup state: [docs/CONTEXT.md](docs/CONTEXT.md) — read both at the start of a session.

## Commands

| Command                | Does                                      |
| ---------------------- | ----------------------------------------- |
| `npm run dev`          | Start the dev server                      |
| `npm run build`        | Typecheck (`tsc -b`) and build to `dist/` |
| `npm run preview`      | Preview the production build locally      |
| `npm run lint`         | ESLint, zero warnings allowed             |
| `npm run typecheck`    | `tsc -b --noEmit`                         |
| `npm run test`         | Run the Vitest suite once                 |
| `npm run test:watch`   | Vitest in watch mode                      |
| `npm run test:e2e`     | Playwright smoke tests (needs a build)    |
| `npm run format`       | Prettier, write                           |
| `npm run format:check` | Prettier, check only (used in CI)         |

## Conventions

- TypeScript `strict: true`. Avoid `any`; if unavoidable, comment why.
- Prettier owns formatting — don't hand-format, run `npm run format`.
- Co-locate tests as `*.test.ts(x)` next to the code they cover.
- Times are stored in UTC and shown in Philippine time with NY time alongside.
- Derived values (RR, SL/TP distance, R-multiple) live in one shared, unit-tested module —
  never stored twice.
- No secrets in the repo. `.env.local` holds `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` and
  is gitignored; `.env.example` documents the keys with empty values.
- UI: Tailwind CSS, dark theme only, clean and simple. Use the theme tokens in `src/index.css`,
  not raw colour values; shared components live in `src/ui/`. Full rules in `docs/CONTEXT.md`
  under "UI/UX".

## Workflow

Every feature goes through the same four steps, each in its own branch:

1. **Plan** — in plan mode, write `docs/features/NN-<slug>.md` (goal, acceptance criteria, data
   changes, UI/UX with a wireframe and states per screen, tests) and get it approved before
   writing code.
2. **Execute** — on branch `feat/<slug>`, implement to the spec, UI included, open a PR. Never
   push directly to `main` (the scaffold did, as a one-off bootstrap exception; don't repeat it).
3. **Test** — CI runs lint, typecheck, test, build, Playwright; check the Vercel preview against
   the spec's acceptance criteria at desktop and phone width.
4. **Deploy** — merge to `main` on the user's go-ahead; Vercel deploys. Apply any Supabase
   migration to prod only after explicit go-ahead, then tick the feature in `docs/PLAN.md`.

Ask before changing the data model outside the current feature's scope.

## Guardrails

- Two Supabase projects: `edgebro-dev` for previews, `edgebro-prod` for real data.
- Service-role keys live only in Vercel env vars, never in the repo.
- No production migration without an explicit go-ahead.

## Phases

0. Foundation — scaffold, Supabase projects, Google OAuth allowlist, Vercel, CI. _(done)_
1. Core journal — UI foundation, accounts, trading days, trades, check-ins, derived values,
   ratings. _(built)_
2. Screenshots — HTF/MTF/LTF/outcome image slots, paste/drag upload, WebP compression. _(built)_
3. Trade list and calendar — filters, sort, month view. _(built)_
4. FTMO CSV import — MetriX export, auto-match to journaled trades. _(built)_
5. MT5 auto-sync — read-only EA posting to a Vercel ingest endpoint. _(built)_
6. Reports — MetriX-style and process stats, live vs. backtest. _(built)_
7. Keep journal import — parser plus a review screen. _(built)_
8. AI review — small on-demand version. _(built)_

"Built" means merged to `develop` and awaiting the user's end-to-end test; see
`docs/CONTEXT.md` → Done so far for what's still on their side.

## Code map

- `src/domain/` — pure, tested logic: trade maths and rating, time zones, stats, reports,
  import parsing and matching, Keep parsing. No React, no Supabase.
- `src/data/` — react-query hooks over supabase-js; `src/data/types.ts` mirrors the tables.
- `src/features/<area>/` — pages and their components; `src/ui/` — shared components.
- `api/` — Vercel functions (`mt5/ingest`, `review`); `src/server/` — their pure helpers.
- `supabase/migrations/` — SQL, applied in filename order; `supabase/migrations.test.ts` runs
  them all on PGlite with RLS checks.
- `mt5/` — the read-only Expert Advisor.
