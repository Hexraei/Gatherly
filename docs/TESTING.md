# Testing

CI runs everything on every push (`.github/workflows/ci.yml`):

- `tsc --noEmit` (strict) and ESLint with zero warnings and a complexity cap.
- `vitest run --coverage` with a 90% line-coverage gate over `api/` and
  `src/lib/`.
- `npm run build` and `npm audit --audit-level=high` (both must pass).
- A repo guard: no secrets, no co-author trailers, repo under 8 MB.

Unit tests cover:

- Validators: budget sums, floors and targets, per-guest spend, schedule
  order, no wrap past midnight, checklist date clamping.
- Schemas: invalid inputs rejected with clear details.
- Orchestrator: the agent loop with a mocked model, repair round, deadline
  handling, deterministic summary.
- HTTP handlers: 405 / 400 / 413 / 429, cached replays, fixed error codes.
- Rate limiter and cache: window resets, per-ip independence, TTL, eviction.
- Property test: checklist dues and schedule order over lead times 0-200 days.
- Prompts doc parity: PROMPTS.md stays in sync with `api/_lib/prompts.ts`.
- UI: component tests with Testing Library; Playwright e2e with axe.

Run locally: `npm test` (unit), `npm run e2e` (browser), `npm run typecheck`,
`npm run lint`.
