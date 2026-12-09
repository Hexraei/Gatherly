import { orchestrate } from "./_lib/orchestrator.js";
import { cacheGet, cacheSet, rateLimit } from "./_lib/limits.js";
import { PlanInputSchema } from "./_lib/schemas.js";
import { logEvent } from "./_lib/log.js";

interface Req {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
}
interface Res {
  status: (code: number) => Res;
  setHeader: (name: string, value: string) => void;
  write: (chunk: string) => void;
  end: (chunk?: string) => void;
}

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
  if (size > 100_000) {
    res.status(413);
    res.end(JSON.stringify({ error: "payload_too_large" }));
    return;
  }
  const parsed = PlanInputSchema.safeParse(req.body);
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
  const input = parsed.data;
  const apiKeys = [process.env.GEMINI_API_KEY ?? "", process.env.GEMINI_API_KEY_2 ?? ""].filter(Boolean);

  // Serve an identical recent plan from the instance cache (protects model quota).
  const cacheKey = JSON.stringify(Object.fromEntries(Object.entries(input).sort(([a], [b]) => (a < b ? -1 : 1))));
  const cached = cacheGet(cacheKey);
  res.setHeader("content-type", "application/x-ndjson; charset=utf-8");
  res.setHeader("cache-control", "no-cache");
  res.status(200);
  const send = (obj: unknown) => res.write(JSON.stringify(obj) + "\n");
  if (cached) {
    logEvent("plan", { eventType: input.eventType, guests: input.guests, cached: true });
    // Replay the cached payload with a marker so clients (and tests) can tell.
    const body = cached.replace(/}$/, `,"cached":true}`);
    res.write(body + "\n");
    res.end();
    return;
  }
  try {
    const result = await orchestrate(input, { apiKeys, onEvent: send });
    const body = JSON.stringify({ type: "result", ...result });
    cacheSet(cacheKey, body);
    logEvent("plan", { eventType: input.eventType, guests: input.guests, cached: false, source: result.source, rounds: result.rounds, ms: result.trace.length ? result.trace[result.trace.length - 1].t : 0 });
    res.write(body + "\n");
  } catch {
    send({ type: "error", message: "plan_failed" });
  }
  res.end();
}
