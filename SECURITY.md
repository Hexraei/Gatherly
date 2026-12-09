# Security

- **Secrets:** the Gemini API key lives only in Vercel environment variables
  (`GEMINI_API_KEY`, optional `GEMINI_API_KEY_2` backup). Nothing secret is in the
  repo; `.env*` is git-ignored, `.env.example` documents names only, and CI fails
  if a secret pattern or a tracked `.env` appears.
- **Input validation:** the API validates every field with Zod: types, ranges,
  500-character notes cap, date format. Invalid input is rejected, never coerced.
- **Prompt injection:** user text is passed to the model as delimited data with an
  explicit ignore-instructions rule. All model output is schema-validated and
  rendered as text (React escaping), never `dangerouslySetInnerHTML`.
- **Rate limiting and cost:** a per-IP token bucket (10 requests/minute per warm
  instance, best-effort on serverless) plus a hard cap of 3 critique rounds and one
  retry per model call, so a runaway loop cannot burn quota. If the model fails, a
  deterministic planner answers instead.
- **Headers:** CSP, `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy` and frame protection are set in `vercel.json`.
- **Data:** no accounts, no database, no analytics. The plan and checklist ticks
  stay in the browser's localStorage. User input is not logged.
- **Dependencies:** few, pinned by lockfile, `npm audit --audit-level=high` runs in CI.
- **CI guard:** the pipeline also fails on any `Co-authored-by` trailer or a repo
  over 8 MB.
