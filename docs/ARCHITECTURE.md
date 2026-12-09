# Architecture

```mermaid
flowchart LR
  UI[React SPA\nsrc/] -->|POST /api/plan (NDJSON stream)| PLAN[api/plan.ts]
  UI -->|POST /api/review| REV[api/review.ts]
  UI -->|POST /api/budget-rework| RWK[api/budget-rework.ts]
  PLAN --> ORCH[api/_lib/orchestrator.ts]
  REV --> ORCH
  ORCH --> MM[Mastermind\nGemini]
  ORCH --> WH[Workhorse\nGemini]
  ORCH --> DA[Devil's Advocate\nGemini]
  ORCH --> VAL[Validators + repairs\npure code]
  ORCH --> FB[Offline fallback\npure code]
  PLAN --> CACHE[per-instance cache\napi/_lib/limits.ts]
```

- The browser talks only to three endpoints on the same origin: JSON, plus an NDJSON progress stream from /api/plan.
- Gemini writes language (steps, drafts, critique). Pure TypeScript checks
  every number (sums, times, dates) and repairs what it can; the loop reruns
  until the validators are clean or the round cap is hit.
- The plan cache and rate limiter live per serverless instance; the round cap
  is the hard cost ceiling.
- No database and no accounts: saved plans live in the browser and export as
  JSON/ICS/Markdown.
