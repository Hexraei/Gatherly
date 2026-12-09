import { cacheGet, cacheSet, rateLimit } from "./_lib/limits.js";
import { logEvent } from "./_lib/log.js";
import { PlanInputSchema, PlanSchema } from "./_lib/schemas.js";
import { validateBudget } from "./_lib/validators.js";
import { z } from "zod";

const ReworkRequestSchema = z.object({
  inputs: PlanInputSchema,
  plan: PlanSchema,
  percent: z.number().min(1).max(90),
});

const MAX_BODY_BYTES = 100_000;
const CONTINGENCY_RE = /contingency|buffer|emergency/i;
const MIN_FRACTION = 0.7; // a cut never drops a line below 70% of its current amount

interface Req {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}
interface Res {
  status: (code: number) => Res;
  setHeader: (name: string, value: string) => void;
  end: (chunk?: string) => void;
}

/** Deterministic budget-only re-run: cut every non-contingency line by `percent`,
 * never below its floor, keep the contingency line visible and untouched, and
 * hand the spare to the organiser. The validators re-check the result. */
export default async function handler(req: Req, res: Res) {
  if (req.method !== "POST") {
    res.status(405).setHeader("allow", "POST");
    res.end(JSON.stringify({ error: "method_not_allowed" }));
    return;
  }
  const realIp = req.headers["x-real-ip"];
  const fwdIp = req.headers["x-vercel-forwarded-for"] ?? req.headers["x-forwarded-for"];
  const ip =
    (typeof realIp === "string" && realIp) ||
    (Array.isArray(fwdIp) ? fwdIp[0] : fwdIp)?.split(",")[0]?.trim() ||
    req.socket?.remoteAddress ||
    "unknown";
  const limit = rateLimit(ip);
  if (!limit.allowed) {
    res.status(429).setHeader("retry-after", String(limit.retryAfterSeconds));
    res.end(JSON.stringify({ error: "rate_limited", retryAfterSeconds: limit.retryAfterSeconds }));
    return;
  }
  const size = Number(req.headers["content-length"] ?? 0);
  if (size > MAX_BODY_BYTES) {
    res.status(413);
    res.end(JSON.stringify({ error: "payload_too_large" }));
    return;
  }
  const parsed = ReworkRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400);
    res.end(
      JSON.stringify({
        error: "invalid_input",
        details: parsed.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      }),
    );
    return;
  }
  const { inputs, plan, percent } = parsed.data;
  const cacheKey = "rework:" + JSON.stringify({ inputs, plan, percent });
  const cached = cacheGet(cacheKey);
  if (cached) {
    logEvent("budget_rework", { eventType: inputs.eventType, percent, cached: true });
    res.status(200).setHeader("content-type", "application/json");
    res.end(cached);
    return;
  }

  const factor = 1 - percent / 100;
  const lines = plan.budget.map((line) => {
    if (CONTINGENCY_RE.test(line.category)) {
      return { ...line, notes: line.notes ?? "Kept untouched - this is your safety buffer." };
    }
    const floor = line.min ?? Math.round(line.amount * MIN_FRACTION);
    const amount = Math.max(floor, Math.round(line.amount * factor));
    return { ...line, amount };
  });
  const total = lines.reduce((s, l) => s + l.amount, 0);
  const spare = Math.max(0, inputs.budget - total);
  const summary = `Cut ${percent}% where possible: new total is ${total} ${inputs.currency} against a ${inputs.budget} budget, leaving ${spare} spare. The contingency line was kept as-is.`;

  const issues = validateBudget(lines, inputs.budget, inputs.guests);
  const body = JSON.stringify({
    plan: { ...plan, budget: lines, summary },
    spare,
    issues: issues.filter((i) => i.severity !== "minor"),
    source: "budget_rework",
  });
  cacheSet(cacheKey, body);
  logEvent("budget_rework", { eventType: inputs.eventType, percent, cached: false, total, spare });
  res.status(200).setHeader("content-type", "application/json");
  res.end(body);
}
