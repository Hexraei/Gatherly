import { reviewPlan } from "./_lib/review.js";
import { cacheGet, cacheSet } from "./_lib/limits.js";
import { getApiKeys } from "./_lib/agents.js";
import { makeCacheKey } from "./_lib/http.js";
import { logEvent } from "./_lib/log.js";
import { PlanInputSchema, PlanSchema } from "./_lib/schemas.js";
import { guardPost, type Req, type Res } from "./_lib/http.js";
import { z } from "zod";

const ReviewRequestSchema = z.object({
  inputs: PlanInputSchema,
  plan: PlanSchema,
});

export default async function handler(req: Req, res: Res) {
  const guarded = guardPost(req, res, ReviewRequestSchema);
  if (!guarded) return;
  const { inputs, plan } = guarded.input;
  const apiKeys = getApiKeys();
  const cacheKey = makeCacheKey("review:", { inputs, plan });
  const cached = cacheGet(cacheKey);
  res.setHeader("content-type", "application/json");
  if (cached) {
    res.status(200).end(cached);
    return;
  }
  const t0 = Date.now();
  try {
    const result = await reviewPlan(inputs, plan, { apiKeys });
    const body = JSON.stringify(result);
    cacheSet(cacheKey, body);
    logEvent("review", {
      eventType: inputs.eventType,
      guests: inputs.guests,
      verdict: result.verdict,
      issueCount: result.issues.length,
      source: result.source,
      ms: Date.now() - t0,
    });
    res.status(200).end(body);
  } catch (err) {
    logEvent("review_error", { message: err instanceof Error ? err.message : "unexpected_error" });
    res.status(500).end(JSON.stringify({ error: "review_failed" }));
  }
}
