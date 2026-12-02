# 17 — AI review

Phase 8 — AI review · Branch `feat/ai-review` · Status: **done (needs `ANTHROPIC_API_KEY` to run)**

## Goal

On-demand review of a period of journaled trades for repeated mistakes and blind spots. Phase 8
was marked "optional, scoped later"; this is a deliberately small version: on demand only, no
schedule, no chat.

## Acceptance criteria

1. `/review`: live/backtest, account (or all), from/to with 7/30/90-day shortcuts, Run review.
2. `POST /api/review` runs as the signed-in user (their Supabase token, so RLS and the email
   allowlist apply exactly as in the app), needs at least 3 trades, sends at most the latest
   150, and saves the result in `ai_reviews`.
3. The review has: a summary, "Focus next" (one thing), repeated mistakes and blind spots (each
   with evidence citing trade dates and a concrete rule to try), and strengths.
4. Past reviews are listed and reopen instantly without calling the API again.
5. Clear errors: key missing (503), session expired (401), too few trades, Claude declined, rate
   limited.

## Decisions

- **Model `claude-opus-5-5`** (Anthropic's default), `effort: high`, structured output via a JSON
  schema (`output_config.format`), so the page renders sections without a markdown parser and a
  malformed answer is rejected rather than shown.
- **Refusal fallback on** (`server-side-fallback-2026-07-01`, `fallbacks: "default"`): if the
  model declines, the API retries on a fallback model in the same call. Remove those two lines in
  `api/review.ts` to turn it off.
- **Prompt input** is a compact block per trade: NY time, result/R, rating, missed checks, tags,
  emotions, followed-plan and clipped journals and check-ins. The instruction only allows patterns
  that appear at least twice, with the trades cited, and never gives trade calls.
- **No secret key needed**: the function uses the anon key plus the user's own token; only
  `ANTHROPIC_API_KEY` is a server secret. `vercel.json` gives the function up to 300 s.

## Tests

Prompt building (fields, clipping, latest-150 cap), schema validation, endpoint guards (no key,
no session, bad body). Compiled with `tsc` and run under bare Node ESM to check imports resolve.

## Follow-up (2026-12-03): runs on the Claude plan, not the API

The API version cost money per run and needed `ANTHROPIC_API_KEY`; the user would rather use
their Claude plan. So the endpoint, its Vite dev plugin and the Anthropic SDK are gone, and:

- **Copy for Claude** loads the period's trades in the browser (RLS as usual) and copies one
  message: the review instructions, the reply format, then the trades (at most the latest 150,
  at least 3). If the clipboard is blocked, the text shows in a box to copy by hand.
- Paste it into a new Claude chat (claude.ai, the app, or Claude Code). Claude replies with one
  `json` code block.
- **Claude's reply** box: paste it back and **Save review**. `parseReview` accepts the block with
  or without the fence and rejects anything off-shape; the review is saved to `ai_reviews` with
  model "Claude (pasted)" and shows like before.
- Tags reach the prompt grouped by kind (entry model, confluences, mistakes, management).
- Logic lives in `src/domain/review.ts`; the query and save in `src/data/aiReviews.ts`.
