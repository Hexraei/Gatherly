import { cacheGet, cacheSet } from "./_lib/limits.js";
import { logEvent } from "./_lib/log.js";
import { PlanInputSchema, PlanSchema } from "./_lib/schemas.js";
import { validateBudget } from "./_lib/validators.js";
import { guardPost, makeCacheKey, type Req, type Res } from "./_lib/http.js";
import { z } from "zod";

const ReworkRequestSchema = z.object({
  inputs: PlanInputSchema,
  plan: PlanSchema,
  percent: z.number().min(1).max(90),
});

const CONTINGENCY_RE = /contingency|buffer|emergency/i;
const MIN_FRACTION = 0.7; // a cut never drops a line below 70% of its current amount

function cutLines(plan: z.output<typeof PlanSchema>, percent: number) {
  const factor = 1 - percent / 100;
  return plan.budget.map((line) => {
    if (CONTINGENCY_RE.test(line.category)) {
      return { ...line, notes: line.notes ?? "Kept untouched - this is your safety buffer." };
    }
    const floor = line.min ?? Math.round(line.amount * MIN_FRACTION);
    return { ...line, amount: Math.max(floor, Math.round(line.amount * factor)) };
  });
}

/** Deterministic budget-only re-run: cut every non-contingency line by `percent`,
 * never below its floor, keep the contingency line visible and untouched, and
 * hand the spare to the organiser. The validators re-check the result. */
export default async function handler(req: Req, res: Res) {
  const guarded = guardPost(req, res, ReworkRequestSchema);
  if (!guarded) return;
  const { inputs, plan, percent } = guarded.input;
  const cacheKey = makeCacheKey("rework:", { inputs, plan, percent });
  const cached = cacheGet(cacheKey);
  if (cached) {
    logEvent("budget_rework", { eventType: inputs.eventType, percent, cached: true });
    res.status(200).setHeader("content-type", "application/json");
    res.end(cached);
    return;
  }

  try {
    const lines = cutLines(plan, percent);
    const total = lines.reduce((s, l) => s + l.amount, 0);
    const spare = Math.max(0, inputs.budget - total);
    const summary = `Cut ${percent}% where possible: new total is ${total} ${inputs.currency} against a ${inputs.budget} budget, leaving ${spare} spare. The contingency line was kept as-is.`;

    const issues = validateBudget(lines, inputs.budget, inputs.guests);
    const body = JSON.stringify({
      plan: { ...plan, budget: lines, summary },
      spare,
      issues,
    });
    cacheSet(cacheKey, body);
    logEvent("budget_rework", { eventType: inputs.eventType, percent, cached: false });
    res.status(200).setHeader("content-type", "application/json");
    res.end(body);
  } catch (err) {
    logEvent("budget_rework_error", { reason: err instanceof Error ? err.message.slice(0, 120) : "unknown" });
    res.status(500);
    res.end(JSON.stringify({ error: "rework_failed" }));
  }
}
