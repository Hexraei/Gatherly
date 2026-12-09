# Gatherly: Implementation Plan

## Architecture

- **Frontend:** React + TypeScript + Vite, hand-written. Plain CSS with
  variables, dark theme, responsive layout.
- **Backend:** Vercel serverless functions in `/api`:
  - `POST /api/plan` - streams agent events as NDJSON, then the final plan
  - `POST /api/review` - Devil's Advocate re-review of an edited plan
  - `POST /api/budget-rework` - deterministic budget cut with per-line floors
  - `GET /api/health`
- **Orchestrator:** `api/_lib/orchestrator.ts` - Mastermind plans the steps,
  Workhorse drafts deliverables in parallel, validators check, Devil's
  Advocate critiques, targeted rework, capped rounds.
- **LLM:** Gemini with structured output. A fast model for Workhorse, a
  stronger one for Mastermind and Devil's Advocate. One retry with backoff,
  a second key as backup, then the offline planner.
- **Validators:** pure functions in `api/_lib/validators.ts`, unit-tested.
  Numbers never come from the model unchecked.
- **Schemas:** Zod schemas shared by client and server in
  `api/_lib/schemas.ts`.
- **State:** client-side only (`localStorage`), share links encode the plan
  in the URL hash.
- **Deploy:** Vercel from `main`, with security headers in `vercel.json`.

## Prompt design

Prompts live in `api/_lib/prompts.ts` (source of truth) and are mirrored with
reasoning in `PROMPTS.md`:

- **Mastermind** names the event-specific risks up front so the Devil's
  Advocate has something concrete to test against.
- **Workhorse** is told the hard rules (integer amounts, HH:MM times, exact
  budget sum, contingency) because the validators reject anything else.
- **Devil's Advocate** is explicitly adversarial: it must check overspending,
  clashing timings and forgotten items before it may say "no issues".
- User text travels inside delimiters with an injection guard; model output
  is rendered as text only.
- A seeded-error demo toggle injects a deliberately bad draft so the catch
  and fix loop can be shown on demand.

## Build timeline (challenge day, IST)

| Time       | Milestone                                               |
| ---------- | ------------------------------------------------------- |
| 10:30      | Repo created, scaffold, schemas + validators with tests |
| 11:00      | Orchestrator + deterministic planner, minimal UI        |
| 11:30      | First Vercel deploy, real model wired, README skeleton  |
| 12:00      | Devil's Advocate loop, trace UI, risk panel, demo mode  |
| 12:00-1:00 | Polish: exports, budget rework, accessibility, mobile   |
| 1:00-1:30  | Security pass, docs, README final                       |
| 1:30       | Repo public, links checked logged out                   |
| 1:50-2:30  | Submit, buffer for fixes only                           |

## CI/CD

GitHub Actions on every push to `main` (single branch):

1. `npm ci`, `tsc --noEmit`, ESLint with a complexity cap
2. `vitest run --coverage` with a 90% line gate
3. Build + bundle-size gate (100 kB gzip)
4. `npm audit --audit-level=high`
5. Repo guard: no secrets, no oversized files, one-branch hygiene
6. Playwright e2e (chromium light/dark + mobile): console-error-free load,
   axe serious/critical violations, security headers

Vercel deploys `main` automatically. The local pre-push gate
(`npm test && npm run build`) is the real safety net.

## Definition of done

- Live URL opens logged out and produces a real plan in under 40 s
- Devil's Advocate visibly catches and fixes an issue in the trace
- Offline fallback works with the API key removed
- Repo public, one branch, under 10 MB, no secrets in history
- README covers: project, how it was built, key prompts, how to run, live link
- CI green on the submitted commit
