# API

All endpoints are deployed Vercel serverless functions. No other endpoints exist.

## POST /api/plan

Runs the three-agent loop and streams progress.

**Request body** (JSON, all times `HH:MM` 24h, dates `YYYY-MM-DD`):

```json
{
  "eventType": "college_fest | workshop | birthday | wedding | corporate | other",
  "eventTypeOther": "string, max 60, required when eventType=other",
  "date": "YYYY-MM-DD, not in the past",
  "budget": "integer, 500..10000000",
  "currency": "INR | USD | EUR | GBP (default INR)",
  "guests": "integer, 1..5000",
  "startTime": "optional HH:MM",
  "venueType": "optional indoor | outdoor | unsure",
  "notes": "optional string, max 500 chars",
  "demoMode": "optional boolean; seeds mistakes so the Devil's Advocate catches them"
}
```

**Errors:** `400 {"error":"invalid_input","details":[{"path","message"}]}`,
`405 {"error":"method_not_allowed"}`, `429 {"error":"rate_limited","retryAfterSeconds":n}`.

**Success:** `200`, `content-type: application/x-ndjson`. One JSON object per line.

Progress events (arrive in order):

```json
{
  "agent": "mastermind | workhorse | devils_advocate | system",
  "kind": "start | plan | draft | validation | issues | rework | seeded_errors | fallback | done | error",
  "message": "human-readable line for the trace",
  "t": 1234,
  "round": 0,
  "issues": [
    { "severity": "critical|major|minor", "area": "budget|schedule|checklist|feasibility|other", "evidence": "...", "suggestedFix": "..." }
  ],
  "findings": [{ "code": "OVERLAP", "severity": "...", "area": "...", "message": "..." }]
}
```

Final line:

```json
{
  "type": "result",
  "plan": {
    "summary": "string",
    "schedule": [{ "start": "HH:MM", "end": "HH:MM", "title": "...", "owner": "...", "notes?": "..." }],
    "budget": [{ "category": "...", "amount": 123, "notes?": "..." }],
    "checklist": [{ "task": "...", "phase": "before|day_of|after", "due": "YYYY-MM-DD", "priority": "high|medium|low", "category": "..." }]
  },
  "trace": ["same shape as progress events"],
  "risks": [{ "severity": "...", "area": "...", "evidence": "...", "suggestedFix": "..." }],
  "source": "gemini | offline_fallback",
  "rounds": 1,
  "demoSeeded": false
}
```

Notes for the UI:

- `source: "offline_fallback"` means the model was unavailable; label the plan clearly.
- The budget array always sums to the input budget. Show a per-guest figure.
- Client-side helpers already in `src/lib/`: `streamPlan` (typed NDJSON reader),
  `toICS`, `toText`, `download`, `formatMoney`. Reuse or replace them.

## GET /api/health

`200 {"ok":true,"service":"gatherly","time":"..."}`. Used by the CI smoke test.

## POST /api/review

Re-checks a plan (for example after the user edited it). Deterministic
validators always run first; the Devil's Advocate adds judgement on top.

**Request body** (JSON, max 100 KB):

```json
{
  "inputs": { "same shape as POST /api/plan" },
  "plan": { "summary": "...", "schedule": [...], "budget": [...], "checklist": [...] }
}
```

**Errors:** `400 invalid_input`, `405 method_not_allowed`, `413 payload_too_large`,
`429 rate_limited`.

**Success:** `200 application/json`:

```json
{
  "issues": [{ "severity": "critical|major|minor", "area": "...", "evidence": "...", "suggestedFix": "..." }],
  "verdict": "pass | needs_work",
  "source": "gemini | offline_fallback"
}
```

`verdict` is `needs_work` when any critical or major issue remains. `source`
is `offline_fallback` when the model was unavailable and validators alone
decided. Identical requests are cached per instance.

## POST /api/budget-rework

Deterministic budget-only re-run (no model call): cuts every non-contingency
line by `percent`, never below its floor (line `min`, else 70% of current),
keeps the contingency line untouched and visible, and re-validates the result.

**Request:**

```json
{
  "inputs": { "eventType": "birthday", "guests": 100, "budget": 100000, "currency": "INR", "date": "2099-12-31" },
  "plan": { "summary": "...", "schedule": [...], "budget": [...], "checklist": [...] },
  "percent": 10
}
```

**Errors:** `400 invalid_input`, `405 method_not_allowed`, `413 payload_too_large`,
`429 rate_limited`.

**Success:** `200 application/json`:

```json
{
  "plan": { "summary": "Cut 10% where possible: new total is 82000 INR ...", "budget": [...] },
  "spare": 18000,
  "issues": [{"severity":"critical|major|minor","area":"budget","evidence":"...","suggestedFix":"..."}]
}
```

`budget` lines may carry optional `min` and `target` integers; the validators
flag amounts below `min` (major) or above `target` (minor). Identical requests
are cached per instance.
