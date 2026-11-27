# 01 — Project scaffold

Phase 0 — Foundation · Branch `feat/scaffold` · Status: **awaiting approval**

## Goal

Turn the empty `edgebro` repo into a working Vite + React + TypeScript app with linting, formatting, unit tests, CI and `CLAUDE.md`, so every later feature lands on a repo that already builds, checks and tests itself. No product features, no Supabase client, no database.

## Scope

In:

- Vite + React + TypeScript app that builds and runs.
- ESLint (flat config) + Prettier, wired so they don't fight.
- Vitest + jsdom + Testing Library, with one real test.
- `.env.local` with empty Supabase placeholders, `.env.example` committed, `.gitignore` excluding local env files.
- GitHub Actions CI: lint, typecheck, test, build on push and PR.
- `CLAUDE.md` with conventions, commands, phase list and the four-step workflow.
- First commit pushed to `origin/main` so Vercel can import the repo.

Out (own features, later in Phase 0):

- Playwright smoke test — PLAN.md bundles it with this bullet, but it has no app to smoke-test yet. It gets added in the auth feature, where there is a real sign-in flow to assert on, and the CI job here is written so the step slots in without restructuring.
- Supabase client, migrations, Google OAuth and the email allowlist.
- Vercel project linking and env vars (done in the dashboard once this commit is on GitHub).
- Any routing, layout or UI beyond a placeholder app shell.

## Acceptance criteria

1. `npm install` on a clean clone succeeds with Node 22.
2. `npm run dev` serves the app at `localhost:5173` and it renders the placeholder shell with no console errors.
3. `npm run build` produces `dist/` with no TypeScript or Vite errors.
4. `npm run lint` passes with zero errors and zero warnings.
5. `npm run format:check` passes; `npm run format` rewrites nothing on a clean tree.
6. `npm run typecheck` passes under `strict: true`.
7. `npm run test` runs the suite and passes; `npm run test:watch` exists for local use.
8. `.env.local` exists locally with `VITE_SUPABASE_URL=` and `VITE_SUPABASE_ANON_KEY=` (empty values) and is **not** tracked — `git status` stays clean after creating it and `git check-ignore .env.local` reports it as ignored.
9. `.env.example` is committed with the same two keys, empty.
10. CI runs on push to `main` and on every PR, executes lint → typecheck → test → build, and is green on the first PR.
11. `CLAUDE.md` exists and names the commands above, the branch/PR convention, and the nine phases.
12. `main` has the scaffold commit pushed to `origin`, so the repo can be imported into Vercel.

## Data changes

None. No tables, no migrations, no Supabase client code in this feature.

## Screens

One placeholder route only: an app shell rendering the product name and a short "Phase 0 — foundation" line. Deliberately plain; the real layout arrives with Phase 1. No router yet — a single `App` component.

## Toolchain decisions

| Choice          | Decision                                                                                                             | Why                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Package manager | npm                                                                                                                  | Already present (10.9.2), matches Vercel's default, no extra setup                                                      |
| Node            | 22 (`.nvmrc` + CI `node-version: 22`)                                                                                | Matches local v22.16.0 and Vercel's current LTS                                                                         |
| Scaffold        | `npm create vite@latest . -- --template react-ts`                                                                    | Official template; versions resolved at implementation time and pinned in `package.json` (no `^` drift beyond lockfile) |
| ESLint          | v9 flat config (`eslint.config.js`), `typescript-eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` | What the react-ts template ships; flat config is the supported path                                                     |
| Prettier        | v3 + `eslint-config-prettier`                                                                                        | `eslint-config-prettier` turns off stylistic rules so Prettier owns formatting outright                                 |
| Tests           | Vitest + jsdom + `@testing-library/react` + `@testing-library/jest-dom`                                              | Vitest shares Vite's config and transform pipeline; no second build setup                                               |
| Style           | Plain CSS for now                                                                                                    | Styling approach is a Phase 1 decision, not a scaffold one                                                              |

Prettier config: 2-space indent, single quotes, no semicolons omitted (semi: true), trailing commas, 100-char width. Recorded in `.prettierrc.json` so it is not a per-editor setting.

## File tree

```
.github/workflows/ci.yml
.vscode/extensions.json          (optional: recommend ESLint + Prettier)
docs/PLAN.md                     (exists)
docs/features/01-scaffold.md     (this file)
public/
src/
  App.tsx
  App.test.tsx
  main.tsx
  index.css
  vite-env.d.ts                  (typed ImportMetaEnv for the two VITE_SUPABASE_* vars)
  test/setup.ts                  (jest-dom matchers)
.env.example
.env.local                       (untracked)
.gitignore
.nvmrc
.prettierrc.json
.prettierignore
CLAUDE.md
eslint.config.js
index.html
package.json
tsconfig.json
tsconfig.app.json
tsconfig.node.json
vite.config.ts
```

`vite-env.d.ts` declares `ImportMetaEnv` with `readonly VITE_SUPABASE_URL: string` and `readonly VITE_SUPABASE_ANON_KEY: string` — types only, no runtime reads, so empty values are harmless until the Supabase feature.

## Environment files

`.env.local` (created locally, never committed):

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

`.env.example` (committed, same two keys, empty) so the next clone knows what to fill.

`.gitignore` env section:

```
.env
.env.*
!.env.example
```

This is stricter than the Vite template's `*.local` line and survives someone adding `.env.development` later. Acceptance criterion 8 verifies it with `git check-ignore`.

## Scripts

| Script         | Command                     |
| -------------- | --------------------------- |
| `dev`          | `vite`                      |
| `build`        | `tsc -b && vite build`      |
| `preview`      | `vite preview`              |
| `lint`         | `eslint . --max-warnings 0` |
| `typecheck`    | `tsc -b --noEmit`           |
| `test`         | `vitest run`                |
| `test:watch`   | `vitest`                    |
| `format`       | `prettier --write .`        |
| `format:check` | `prettier --check .`        |

## Tests

| Test                               | Asserts                                                                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `src/App.test.tsx` — renders shell | `render(<App />)` shows the EdgeBro heading; proves Vitest + jsdom + Testing Library + the `@` path alias all work end to end |

One test is the right number here: the scaffold's job is to prove the test harness runs in CI, not to test a placeholder. Real coverage starts with the derived-values module in Phase 1.

## CI

`.github/workflows/ci.yml` — triggers on `push` to `main` and `pull_request`:

1. `actions/checkout@v4`
2. `actions/setup-node@v4` with `node-version: 22`, `cache: npm`
3. `npm ci`
4. `npm run lint`
5. `npm run typecheck`
6. `npm run test`
7. `npm run build`

Single job, sequential steps — fastest feedback and simplest to read at this size. Fan out into parallel jobs only if CI gets slow. The Playwright step appends after `build` in a later feature.

Branch protection on `main` (requiring CI green before merge) is a GitHub settings change, not a repo change — flagged for you to set after the first green run.

## CLAUDE.md contents

- What EdgeBro is, in two lines, with a pointer to `docs/PLAN.md` as the source of truth.
- Commands table (the scripts above).
- Conventions: TypeScript strict, no `any` without a comment, Prettier owns formatting, co-locate tests as `*.test.ts(x)`, UTC in storage / Philippine time with NY alongside in the UI, money and R formatting rules deferred to Phase 1.
- The four-step workflow (plan → execute → test → deploy) and the branch naming `feat/<slug>`.
- The nine-phase list with current position.
- Guardrails: no secrets in the repo, no production migration without explicit go-ahead, dev Supabase for previews.

## Risks and notes

- **Vercel import is manual.** This feature ends at a pushed `main`; importing the repo and setting env vars in Vercel is yours to do in the dashboard (First steps #5).
- **Empty env values.** Nothing reads them yet, so an empty `.env.local` cannot break the build. The first code that reads them (Supabase client) must fail loudly if they're blank — noted for that feature.
- **Version drift.** `npm create vite@latest` resolves whatever is current at implementation time. The PR will state the resolved Vite / React / ESLint / Vitest major versions so you can see what landed.

## Done when

All twelve acceptance criteria pass, the PR is green, and the branch is ready to merge to `main`.
