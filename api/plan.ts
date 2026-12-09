import { orchestrate } from "./_lib/orchestrator.js";
import { cacheGet, cacheSet } from "./_lib/limits.js";
import { PlanInputSchema } from "./_lib/schemas.js";
import { logEvent } from "./_lib/log.js";
import { guardPost, type Req, type Res } from "./_lib/http.js";

export default async function handler(req: Req, res: Res) {
  const guarded = guardPost(req, res, PlanInputSchema);
  if (!guarded) return;
  const input = guarded.input;
  const apiKeys = [process.env.GEMINI_API_KEY ?? "", process.env.GEMINI_API_KEY_2 ?? ""].filter(Boolean);

  // Serve an identical recent plan from the instance cache (protects model quota).
  const cacheKey = JSON.stringify(Object.fromEntries(Object.entries(input).sort(([a], [b]) => (a < b ? -1 : 1))));
  const cached = cacheGet(cacheKey);
  res.setHeader("content-type", "application/x-ndjson; charset=utf-8");
  res.setHeader("cache-control", "no-cache");
  res.status(200);
  const write = res.write?.bind(res) ?? ((chunk: string) => res.end(chunk));
  const send = (obj: unknown) => write(JSON.stringify(obj) + "\n");
  if (cached) {
    logEvent("plan", { eventType: input.eventType, guests: input.guests, cached: true });
    // Replay the cached payload with a marker so clients (and tests) can tell.
    write(cached.replace(/}$/, `,"cached":true}`) + "\n");
    res.end();
    return;
  }
  try {
    const result = await orchestrate(input, { apiKeys, onEvent: send });
    const body = JSON.stringify({ type: "result", ...result });
    cacheSet(cacheKey, body);
    logEvent("plan", { eventType: input.eventType, guests: input.guests, cached: false, source: result.source, rounds: result.rounds, ms: result.trace.length ? result.trace[result.trace.length - 1].t : 0 });
    write(body + "\n");
  } catch {
    send({ type: "error", message: "plan_failed" });
  }
  res.end();
}
