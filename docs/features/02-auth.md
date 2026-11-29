# 02 — Supabase client, Google sign-in and allowlist

Phase 0 — Foundation · Branch `feat/auth` (merged) · Status: **done — verified on production 2026-11-30**

## Goal

Wire the app to Supabase, add Google sign-in locked to a single email, and gate the whole app
behind it. This is the last Phase 0 building block before Phase 1's real screens: a visitor who
isn't `joshuakitong@gmail.com` can get as far as "signed in with Google" but no further, and
everything from here on assumes `supabase.auth.getSession()` already reflects an authorized user.

## Scope

In:

- `src/lib/supabase.ts` — one Supabase client, created from the two `VITE_SUPABASE_*` env vars,
  throwing loudly at startup if either is blank (closes the gap flagged in feature 01).
- Auth context + hook tracking session state across the app.
- Email allowlist check, enforced client-side: only `joshuakitong@gmail.com` gets past the gate;
  anyone else is signed out immediately with a clear message.
- "Sign in with Google" screen, "not authorized" screen, signed-out handling.
- The existing placeholder shell moves behind the gate, now showing the signed-in email and a
  sign-out button.
- A SQL migration adding one reusable Postgres function that later RLS policies will call — no
  data tables yet, just the allowlist check made available at the database layer too (defense in
  depth: the client check can be bypassed by calling Supabase directly, the function can't).
- Playwright, added here (deferred from feature 01) with one smoke test: the signed-out screen
  renders and offers a way to sign in. CI gains a Playwright step after `build`.

Out:

- Any data tables (`accounts`, `trading_days`, `trades`, …) — Phase 1.
- Multi-user support, invites, or a `profiles` table — this app is permanently single-user per
  `docs/PLAN.md`.
- Automated testing of the real Google OAuth round-trip — Playwright can assert the sign-in
  screen and button exist, but can't complete a live Google login non-interactively, so the
  logged-in path is verified manually against the Vercel preview, not in CI.
- Session refresh edge cases beyond what `@supabase/supabase-js` handles by default.

## Acceptance criteria

1. Loading the app signed out shows a sign-in screen with a "Sign in with Google" button; no
   placeholder shell content is visible or present in the DOM until authorized.
2. Clicking "Sign in with Google" starts Supabase's OAuth redirect (manual check — can't run in
   CI).
3. Signing in with `joshuakitong@gmail.com` lands back on the app showing the placeholder shell,
   the signed-in email, and a "Sign out" button (manual check against the Vercel preview, per
   `docs/PLAN.md`'s Phase 0 "done when").
4. Signing in with any other Google account shows an "not authorized" screen and the session is
   cleared — no shell content renders and no valid Supabase session remains (manual check; the
   reviewer will need a second Google account to verify this one).
5. Clicking "Sign out" from the signed-in shell returns to the sign-in screen and clears the
   session.
6. Reloading the page while signed in with the allowlisted email stays signed in (no flash of the
   sign-in screen beyond a brief loading state).
7. `src/lib/supabase.ts` throws a clear error if `VITE_SUPABASE_URL` or
   `VITE_SUPABASE_ANON_KEY` is empty, instead of failing silently or with a cryptic SDK error.
8. The allowlist check is a pure, unit-tested function, not inlined in a component.
9. `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`, `npm run format:check`
   all pass.
10. `npm run test:e2e` (new Playwright script) passes locally and in CI, asserting the signed-out
    screen.
11. CI runs the existing four steps plus Playwright, green on the PR.
12. The SQL migration is applied to `edgebro-dev` during review; applying it to `edgebro-prod`
    waits for explicit go-ahead at deploy time.

## Data changes

One migration, `supabase/migrations/<timestamp>_add_is_authorized_user.sql`:

```sql
create or replace function public.is_authorized_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'joshuakitong@gmail.com';
$$;
```

No tables and no RLS policies yet — there's nothing to protect until Phase 1. Every table added
from Phase 1 onward will gate its policies on `public.is_authorized_user()` in addition to
`user_id = auth.uid()`, so this function is the one place the allowlisted email is encoded at the
database layer. The email is intentionally hardcoded in SQL (this app is permanently single-user;
see `docs/PLAN.md`) rather than read from a settings table that doesn't exist yet.

Applied to `edgebro-dev` as part of this feature's review; `edgebro-prod` application happens at
deploy time, after explicit go-ahead, per the workflow rules in `docs/CONTEXT.md`.

## Screens

| State                              | Shows                                                                                                                       |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Loading (session not yet resolved) | Minimal centered spinner/text — no shell, no sign-in button, to avoid a flash of the wrong screen                           |
| Signed out                         | "EdgeBro" heading, one "Sign in with Google" button                                                                         |
| Signed in, wrong email             | "You're not authorized to use EdgeBro" message, "Back to sign-in" button (session already cleared by the time this renders) |
| Signed in, allowlisted email       | The existing Phase 0 placeholder shell, plus the signed-in email and a "Sign out" button                                    |

No router yet — a single `AuthGate` component swaps between these four based on auth state;
`App.tsx` renders `<AuthGate>` wrapping the placeholder shell.

## File tree (new/changed)

```
src/
  lib/
    supabase.ts                 (client + env validation)
  auth/
    allowlist.ts                (isAuthorizedEmail(email): boolean)
    allowlist.test.ts
    AuthProvider.tsx             (context: status, email, signInWithGoogle, signOut)
    useAuth.ts
    AuthGate.tsx                 (renders by status)
    AuthGate.test.tsx
    SignInScreen.tsx
    UnauthorizedScreen.tsx
  App.tsx                        (wraps shell in AuthProvider + AuthGate; shows email + sign-out)
  App.test.tsx                   (updated: renders through a mocked signed-in AuthProvider)
supabase/
  migrations/
    <timestamp>_add_is_authorized_user.sql
e2e/
  signed-out.spec.ts
playwright.config.ts
.github/workflows/ci.yml         (adds a Playwright step)
package.json                     (adds @supabase/supabase-js, @playwright/test, test:e2e script)
```

## Auth state machine

`AuthProvider` exposes one status: `'loading' | 'signed-out' | 'unauthorized' | 'signed-in'`.

1. On mount, call `supabase.auth.getSession()` and subscribe to
   `supabase.auth.onAuthStateChange`.
2. No session → `signed-out`.
3. Session present, email fails `isAuthorizedEmail` → call `supabase.auth.signOut()`, set
   `unauthorized`, then drop back to `signed-out` only when the user clicks "Back to sign-in" (so
   the message doesn't flash and disappear on its own).
4. Session present, email passes → `signed-in`, exposing the email for display.

`signInWithGoogle()` calls `supabase.auth.signInWithOAuth({ provider: 'google', options: {
redirectTo: window.location.origin } })` so it returns to whichever origin initiated it
(localhost, a Vercel preview, or production) rather than a hardcoded URL.

## Tests

| Test                                  | Asserts                                                                                                                                                  |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `allowlist.test.ts`                   | `isAuthorizedEmail('joshuakitong@gmail.com')` true; any other string, empty string, and `undefined` all false                                            |
| `AuthGate.test.tsx`                   | Given a mocked auth context at each of the four statuses, renders the matching screen and nothing else                                                   |
| `App.test.tsx` (updated)              | With a mocked signed-in context, the placeholder shell, email and sign-out button all render                                                             |
| `e2e/signed-out.spec.ts` (Playwright) | Visiting the app signed out shows "Sign in with Google"; clicking it navigates away from the app (to Google/Supabase) without asserting the OAuth result |

Supabase itself is mocked in unit tests (`vi.mock('../lib/supabase')`) — no real network calls or
real OAuth in CI.

## CI changes

Add after the existing `build` step:

```yaml
- run: npx playwright install --with-deps chromium
- run: npm run test:e2e
```

Playwright starts the preview server itself (`webServer` config pointing at `npm run preview`,
reusing the production build CI already created) rather than a second dev-server boot.

## Risks and notes

- **Supabase Auth dashboard config is a manual, dashboard-side prerequisite**, not something this
  PR can do: the Supabase project's Auth → URL Configuration needs `http://localhost:5173`, the
  Vercel production domain, and a Vercel preview wildcard (e.g. `https://edgebro-*.vercel.app/**`)
  in Redirect URLs, or sign-in will fail on preview deploys with a redirect mismatch. Flagged for
  you to confirm is already set from the "First steps" setup, or add before testing this PR's
  preview.
- **"Unauthorized" is a real, if rare, state.** Testing it needs a second Google account signed
  into the browser — noted in acceptance criterion 4 as a manual step only you can fully verify.
- **`security definer` on the SQL function** is deliberate: it needs to read the JWT claims
  reliably regardless of which role calls it from within a future RLS policy. It performs no
  writes and returns only a boolean, so the elevated privilege has no meaningful blast radius.
- **New dependencies this feature adds:** `@supabase/supabase-js` (runtime) and
  `@playwright/test` (dev). Versions resolved and reported in the PR, same approach as feature 01.

## Done when

All twelve acceptance criteria pass, CI (including the new Playwright step) is green on the PR,
you've verified criteria 2–4 manually against the Vercel preview, and the migration is applied to
`edgebro-dev`.
