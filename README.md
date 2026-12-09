# Gatherly - Agent Trio AI Event Planner

**Live:** https://gatherly-wine-pi.vercel.app

## Chosen vertical

Event planning, from the **Agent Trio** challenge: the organiser enters event
type, date, budget and guest count, and three AI agents must return a schedule,
a budget split and a checklist - "a plan that is practical, checked and ready to
use." A single AI may not catch its own mistakes, so the agents check each other.

## Approach and logic

Three agents with separate jobs, wired into a real critique-and-fix loop instead
of three prompts glued together:

1. **Mastermind** breaks the event into steps with dependencies and names the
   risks specific to this event type (outdoor weather, college permissions,
   food safety) so the reviewer has something concrete to test against.
2. **Workhorse** drafts each deliverable as strict JSON - schedule slots with
   owners, budget lines, a phased checklist. Hard rules in the prompt: integer
   amounts, 24h times, budget must sum exactly, 5-10% contingency line.
3. **Devil's Advocate** is explicitly adversarial. It must check the three named
   failure modes - overspending, clashing timings, forgotten items - plus
   feasibility, quote evidence, and propose a fix. "No issues" is only allowed
   after checking every category.

Between the agents sit **deterministic validators** (pure functions, unit
tested) that check what a model cannot be trusted with: exact budget sums,
overlapping time slots, setup-before and teardown-after, checklist coverage of
venue / food / permissions / safety / contingency. Critical findings and the
Devil's Advocate's blocking issues send the affected deliverable back to the
Workhorse with the issue list. The loop caps at 3 rounds; anything unresolved
shows honestly in the residual-risk panel. A **demo toggle** seeds a broken
draft (overspend, overlap, missing first-aid) so judges can watch the
catch-and-fix loop on demand. If the model is unreachable, a rule-based
**offline planner** still returns a full, labelled plan.

## How the solution works

- Frontend: React + TypeScript + Vite, plain CSS, no UI framework.
- Backend: Vercel serverless. `POST /api/plan` streams agent progress as
  newline-delimited JSON (see `docs/API.md`); `GET /api/health` for
  smoke checks. Gemini structured output (response schemas) for every agent;
  every response is Zod-validated before use.
- Exports: copy as text, print-friendly view, `.ics` calendar download, JSON
  download. Checklist ticks persist in localStorage.
- Smart and dynamic: plans adapt to event type, guest count (per-guest cost
  checks), budget (exact split with contingency), date (checklist deadlines
  count back from it) and free-text notes. Logical decisions come from the
  user's context, not canned templates; the offline planner is the labelled
  safety net, not the product.

## Assumptions made

- INR by default (USD/EUR/GBP selectable); amounts are integers.
- Single-day events inside a sane day window (05:00-24:00), guests 1-5000.
- No accounts, no database, no real vendor booking - out of scope per the
  challenge; checklist and calendar export cover the real-world next steps.
- Gemini free-tier limits are handled with one retry, a backup key, request
  caching and the offline planner.
- Vercel runs on the free hobby tier, so cold starts can add a few seconds.

## How the work is split (engine vs Gemini)

| Work                                              | Owner                                          | Where                               |
| ------------------------------------------------- | ---------------------------------------------- | ----------------------------------- |
| Break the event into steps, name risks            | Gemini (Mastermind)                            | `api/_lib/prompts.ts`               |
| Draft schedule, budget, checklist, summary        | Gemini (Workhorse)                             | `api/_lib/prompts.ts`               |
| Attack the draft, find problems                   | Gemini (Devil's Advocate)                      | `api/_lib/prompts.ts`               |
| Validate sums, times, dates, per-guest spend      | Code (deterministic)                           | `api/_lib/validators.ts`            |
| Repair budget totals, reflow the day, clamp dates | Code (deterministic)                           | `api/_lib/orchestrator.ts`          |
| Budget re-cuts ("Cut 10%")                        | Code (deterministic)                           | `api/budget-rework.ts`              |
| Rate limiting, caching, input validation          | Code                                           | `api/_lib/limits.ts`, `api/plan.ts` |
| Numbers in the final summary                      | Code (from `plan.budget`, never model-written) | `api/_lib/orchestrator.ts`          |

The maths never goes through the model. Gemini writes language; code checks
every number and fixes what it can deterministically.

## Limits, honestly

- Budget and time estimates are planning aids, not vendor quotes. Prices vary
  by city, season and vendor; confirm before booking.
- With a very short lead time the checklist compresses; the plan flags tasks
  that no longer fit instead of silently dropping them.
- Rate limiting is per serverless instance. A determined caller can exceed it
  briefly until more instances warm up; the round cap bounds the cost anyway.
- The offline fallback (no API key, or quota exhausted) produces a sane
  baseline plan, not a creative one.

## Feature-to-file map

| Feature                                                  | File                       |
| -------------------------------------------------------- | -------------------------- |
| Plan endpoint (NDJSON stream)                            | `api/plan.ts`              |
| Review endpoint (re-critique an edited plan)             | `api/review.ts`            |
| Budget rework endpoint (Cut 10%)                         | `api/budget-rework.ts`     |
| Agent loop (Mastermind -> Workhorse -> Devil's Advocate) | `api/_lib/orchestrator.ts` |
| Prompts (source of truth)                                | `api/_lib/prompts.ts`      |
| Schemas and input validation                             | `api/_lib/schemas.ts`      |
| Deterministic validators and repairs                     | `api/_lib/validators.ts`   |
| Rate limit and plan cache                                | `api/_lib/limits.ts`       |
| Offline fallback planner                                 | `api/_lib/fallback.ts`     |
| Tests                                                    | `tests/`                   |
| CI                                                       | `.github/workflows/ci.yml` |
| Security policy                                          | [SECURITY.md](SECURITY.md) |

## How to run

```bash
npm install
cp .env.example .env   # add your GEMINI_API_KEY (GEMINI_API_KEY_2 optional backup)
npx vercel dev         # serves the frontend and /api together
```

Checks:

```bash
npm test               # unit tests (vitest)
npm run typecheck      # tsc --noEmit, strict mode
npm run lint           # eslint, zero warnings
npm run build          # production build
```

## Key prompts

See [PROMPTS.md](PROMPTS.md): every agent prompt with the reasoning, the
injection guard (user text is delimited data, never instructions), and the
build prompts used to create this repo.

## How this maps to the evaluation criteria

- **Code Quality:** TypeScript strict mode, ESLint zero-warning gate with a
  complexity cap, small single-responsibility modules, pure validators
  separated from the agents. Evidence: `eslint.config.js`, `api/_lib/`.
- **Security:** API key only in server-side env vars; Zod input validation;
  prompt-injection guard; output rendered as text only; CSP, frame,
  referrer and permissions headers in `vercel.json`; rate limiting; fixed
  error codes (no internals leak); secret scan and `.env` guard in CI;
  CodeQL and dependency-review workflows; [SECURITY.md](SECURITY.md).
- **Efficiency:** parallel Workhorse drafting, Mastermind raced against
  default steps, ~40 s wall-clock deadline, one model retry with backoff,
  per-instance cache for identical requests, 3-round cap, bundle-size gate
  at 100 kB gzip in CI.
- **Testing:** 270+ unit tests - validators, schemas, orchestrator loop with
  a mocked model, offline fallback, HTTP handlers, rate limiter, cache,
  property tests over lead times - plus a coverage gate and Playwright e2e
  in CI. Evidence: `tests/`, [TESTING.md](docs/TESTING.md).
- **Accessibility:** labelled inputs, keyboard flow, aria-live agent trace,
  WCAG AA contrast, reduced-motion support, responsive from 360 px.
  Evidence: [ACCESSIBILITY.md](docs/ACCESSIBILITY.md) with screenshots.
- **Problem Statement Alignment:** exactly the three required agents and
  three deliverables, with the self-correction loop the statement asks for
  made visible in the live trace and provable via the seeded-error demo.
  Evidence: [ARCHITECTURE.md](docs/ARCHITECTURE.md), `api/_lib/orchestrator.ts`.

## Docs

- [PRD](docs/PRD.md) - the problem and the requirements
- [Implementation plan](docs/PLAN.md) - architecture, timeline, CI/CD
- [Architecture](docs/ARCHITECTURE.md) | [Testing](docs/TESTING.md) |
  [Accessibility](docs/ACCESSIBILITY.md) | [Deployment](docs/DEPLOYMENT.md)

## Repo hygiene

One branch (`main`), under 10 MB, no secrets in history, no co-author lines
(CI enforces both), commits at a human pace during the build window.
