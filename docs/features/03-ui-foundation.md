# 03 — UI foundation: Tailwind, dark theme, app layout

Phase 1 — Core journal · Branch `feat/ui-foundation` · Status: **done**

## Goal

Give EdgeBro its look before the first real screen gets built. That means Tailwind CSS, one set of
dark-theme design tokens, an app layout every later page sits inside, and the few shared
components that the existing screens need. The four auth screens and the signed-in shell get
restyled with it. After this, each feature builds its own UI on top of these pieces (per
`docs/CONTEXT.md` → UI/UX) instead of inventing its own styles.

## Scope

In:

- Tailwind CSS v4 through the `@tailwindcss/vite` plugin, with the theme defined in CSS
  (`@theme` in `src/index.css`). No `tailwind.config.js`; v4 doesn't need one.
- Dark-only design tokens: surfaces, text, border, accent, and the trading colours (profit, loss,
  warning).
- Inter as the UI font, self-hosted through `@fontsource-variable/inter` so there's no request
  to Google Fonts. Tabular figures turned on for numbers.
- `prettier-plugin-tailwindcss` so class order is automatic and diffs stay readable.
- Shared components in `src/ui/`: `Button` (primary, secondary, ghost), `Card`, `Spinner`.
- `AppLayout`: a top header (wordmark on the left; email and sign-out on the right), an empty
  navigation slot that feature 04 fills with "Accounts", and a centred content area with a max
  width.
- Restyled screens: loading, sign-in, not authorized, and the signed-in home. The home page
  swaps the "Phase 0 — foundation" text for an empty-journal message.
- A favicon: a simple SVG mark in the accent colour.

Out:

- Light mode or a theme toggle (dark only, as decided).
- Form inputs, selects and tag chips. They arrive with feature 04 (accounts), the first screen
  that needs them, following the "add a component when a screen needs it" rule.
- Routing. Feature 04 adds a router when there's a second page to go to.
- Any data, migrations or Supabase changes.

## Acceptance criteria

1. Every screen has a near-black background and light text with no white flash on load (the
   background colour is set on `<html>` before React mounts).
2. Sign-in screen: a centred card with the EdgeBro wordmark, a one-line description, and a
   primary "Sign in with Google" button.
3. Not-authorized screen: the same card layout, a short message, and a secondary "Back to
   sign-in" button.
4. Loading state: a centred spinner, with no layout jump when the real screen replaces it.
5. Signed-in home: the header shows the wordmark, your email and a "Sign out" button, and the
   content area shows the empty-journal message.
6. At phone width (375px), nothing scrolls sideways. The header keeps the wordmark and sign-out;
   the email is hidden below 640px.
7. Pressing Tab moves a visible accent-coloured focus ring across every button.
8. Colours come from theme tokens (`bg-surface`, `text-muted`, `text-profit`, …). No raw hex
   values or default Tailwind palette names (`zinc-900`) appear in components.
9. `npm run format` sorts Tailwind classes; `format:check` passes.
10. Lint, typecheck, unit tests, build and Playwright all pass, locally and in CI.
11. The browser tab shows the new favicon and the title "EdgeBro".

## Data changes

None.

## UI/UX

### Design tokens

Defined once in `src/index.css` under `@theme`. Components use only these names.

| Token             | Value     | Used for                                                  |
| ----------------- | --------- | --------------------------------------------------------- |
| `bg`              | `#09090b` | Page background                                           |
| `surface`         | `#131316` | Cards, header                                             |
| `surface-raised`  | `#1c1c21` | Hover states, inputs (later)                              |
| `border`          | `#27272a` | Thin dividers and card edges, used sparingly              |
| `text`            | `#f4f4f5` | Primary text                                              |
| `muted`           | `#a1a1aa` | Secondary text, labels                                    |
| `accent`          | `#38bdf8` | Primary buttons, focus ring, links, the selected nav item |
| `accent-contrast` | `#082f49` | Text on accent buttons                                    |
| `profit`          | `#34d399` | Profit, bullish, TP                                       |
| `loss`            | `#f87171` | Loss, bearish, SL                                         |
| `warn`            | `#fbbf24` | Warnings such as RR under 2                               |

The accent is a cool blue on purpose. Green, red and amber are reserved for trade meaning, so
a button never reads as "profit" or "warning".

Radius: 8px on cards and buttons. Spacing follows Tailwind's default scale. Font: Inter at 14px
for body text and 600 weight for headings, with `font-variant-numeric: tabular-nums` on
anything numeric (a `num` utility).

### Screens

**Sign-in** (also the layout for not-authorized)

```
┌──────────────────────────────────────────────────────────┐
│                                                          │
│                ┌────────────────────────┐                │
│                │  EdgeBro               │                │
│                │  Your XAUUSD journal.  │  (muted)       │
│                │                        │                │
│                │ [ Sign in with Google ]│  (primary)     │
│                └────────────────────────┘                │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

The card is about 360px wide and centred on both axes. At phone width it fills the screen with
a 16px margin.

**Not authorized:** same card. Heading "Not authorized", the muted text "This journal is private.
Sign in with the account it belongs to.", then a secondary "Back to sign-in" button.

**Loading:** a spinner centred in the same place as the card, so nothing jumps when the card
appears.

**Signed-in home**

```
┌──────────────────────────────────────────────────────────┐
│ EdgeBro   [nav slot]          joshua…@gmail.com [Sign out]│  header, surface, 56px
├──────────────────────────────────────────────────────────┤
│                                                          │
│     ┌──────────────────────────────────────────────┐     │
│     │  Nothing journaled yet                       │     │  content, max-width 1200px
│     │  Accounts and trades arrive in the next      │     │
│     │  features.                                   │     │
│     └──────────────────────────────────────────────┘     │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

At phone width the header keeps the wordmark and sign-out, the email is hidden, and the content
padding drops from 32px to 16px.

### States covered

| Screen         | Empty                   | Loading | Error               | Filled         |
| -------------- | ----------------------- | ------- | ------------------- | -------------- |
| Sign-in        | n/a                     | Spinner | Not-authorized card | n/a            |
| Signed-in home | "Nothing journaled yet" | Spinner | n/a (no data yet)   | Arrives in 04+ |

## File tree (new/changed)

```
src/
  index.css                (Tailwind import, @theme tokens, base styles)
  main.tsx                 (imports the Inter font)
  App.tsx                  (uses AppLayout for the signed-in home)
  App.test.tsx             (updated for the new home text)
  layout/
    AppLayout.tsx          (header + nav slot + content)
  ui/
    Button.tsx             (variant: primary | secondary | ghost)
    Button.test.tsx
    Card.tsx
    Spinner.tsx
  auth/
    AuthGate.tsx           (loading state uses Spinner)
    SignInScreen.tsx       (restyled)
    UnauthorizedScreen.tsx (restyled, new copy)
    AuthGate.test.tsx      (updated for new copy)
public/
  favicon.svg
index.html                 (favicon link, dark background on <html>)
vite.config.ts             (adds the Tailwind plugin)
.prettierrc.json           (adds the Tailwind Prettier plugin)
e2e/signed-out.spec.ts     (adds a dark-background check)
package.json               (tailwindcss, @tailwindcss/vite, @fontsource-variable/inter,
                            prettier-plugin-tailwindcss)
```

## Tests

| Test                                | Asserts                                                                                                                      |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `Button.test.tsx`                   | Each variant renders a `<button>` with `type="button"` by default; `disabled` disables it; the click handler fires           |
| `AuthGate.test.tsx` (updated)       | Same four states, with the new copy                                                                                          |
| `App.test.tsx` (updated)            | Signed-in home shows the email, Sign out, and "Nothing journaled yet"                                                        |
| `e2e/signed-out.spec.ts` (extended) | Existing two tests, plus the page background computes to the `bg` token colour, which proves Tailwind made it into the build |

Visual quality can't be unit tested. You check it on the Vercel preview at desktop width and at
375px (Chrome DevTools device toolbar), against criteria 1–7.

## Risks and notes

- **Tailwind v4 differs from older tutorials.** There's no `tailwind.config.js` and no
  `@tailwind base` lines; config lives in CSS. That's deliberate.
- **The Inter font adds about 50 KB** (woff2, Latin subset). If you'd rather have zero font
  weight, the fallback is the system font stack. Say so and I'll switch.
- **Accent colour** is a proposal (`#38bdf8`, sky blue). It's a single token, so changing it later
  means editing one line.
- **Feature numbering moves by one.** Accounts becomes `04-accounts`.

## Done when

All eleven acceptance criteria pass, CI is green on the PR, and you've looked at the preview at
desktop and phone width and are happy with it.
