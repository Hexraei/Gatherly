import { reviewPlan } from "./_lib/review.js";
import { cacheGet, cacheSet, rateLimit } from "./_lib/limits.js";
import { logEvent } from "./_lib/log.js";
import { PlanInputSchema, PlanSchema } from "./_lib/schemas.js";
import { z } from "zod";

const ReviewRequestSchema = z.object({
  inputs: PlanInputSchema,
  plan: PlanSchema,
});

const MAX_BODY_BYTES = 100_000;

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

export default async function handler(req: Req, res: Res) {
  if (req.method !== "POST") {
    res.status(405).setHeader("allow", "POST");
    res.end(JSON.stringify({ error: "method_not_allowed" }));
    return;
  }
  const ipHeader = req.headers["x-forwarded-for"];
  const ip = (Array.isArray(ipHeader) ? ipHeader[0] : ipHeader)?.split(",")[0]?.trim() || req.socket?.remoteAddress || "unknown";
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
  const parsed = ReviewRequestSchema.safeParse(req.body);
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
  const { inputs, plan } = parsed.data;
  const apiKeys = [process.env.GEMINI_API_KEY ?? "", process.env.GEMINI_API_KEY_2 ?? ""].filter(Boolean);
  const cacheKey = "review:" + JSON.stringify({ inputs, plan });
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
