# Gatherly - Agent Trio AI Event Planner

Three AI agents plan your event. **Mastermind** breaks the work into steps,
**Workhorse** drafts the schedule, budget split and checklist, and the
**Devil's Advocate** attacks the draft, catches overspend, clashing timings and
forgotten items, and sends it back until it holds. Built for the PromptWars x
Syntax Squad hackathon.

**Live:** https://gatherly-wine-pi.vercel.app

## How it works

1. You enter event type, date, budget and guest count (optional: start time,
   venue, notes).
2. Mastermind returns a step plan with dependencies and names the risks
   specific to your event type.
3. Workhorse drafts each deliverable as strict JSON (validated with Zod).
4. Deterministic validators check what a model cannot be trusted with: budget
   sums to the exact amount, no overlapping slots, setup before and teardown
   after, checklist covers venue, food, permissions, safety and contingency.
5. The Devil's Advocate reviews the draft plus the validator report, quotes
   evidence, and sends blocking issues back for rework. Capped at 3 rounds;
   anything left shows honestly in the residual-risk panel.
6. If the model is down, a rule-based offline planner still returns a full
   plan, labelled as such.

A **demo toggle** seeds a deliberately broken draft (overspend, overlap,
missing first-aid) so you can watch the catch-and-fix loop on demand.

## Stack

- React + TypeScript + Vite frontend, hand-written, plain CSS.
- Vercel serverless API (`POST /api/plan` streams agent events as NDJSON).
- Gemini structured output for the three agents; Zod schemas shared between
  model output and validators.
- No accounts, no database. Checklist ticks persist in localStorage.

## Key prompts

See [PROMPTS.md](PROMPTS.md) for every prompt, why it is written the way it is,
and what it produced.

## Run locally

```bash
npm install
cp .env.example .env   # add your GEMINI_API_KEY
npx vercel dev         # serves the frontend and /api together
```

Tests, types and lint:

```bash
npm test
npm run typecheck
npm run lint
```

## Rules compliance (PromptWars)

- One branch (`main`), repo under 10 MB, no secrets in history.
- CI on every push: typecheck, lint, unit tests, build, npm audit, secret scan,
  repo-size and no-co-author guards.
- Repo was created after the problem statement dropped; every file was written
  during the build window.

## Security

See [SECURITY.md](SECURITY.md).
