import { orchestrate } from "./_lib/orchestrator.js";
import { cacheGet, cacheSet } from "./_lib/limits.js";
import { PlanInputSchema } from "./_lib/schemas.js";
import { logEvent } from "./_lib/log.js";
import { getApiKeys } from "./_lib/agents.js";
import { guardPost, makeCacheKey, type Req, type Res } from "./_lib/http.js";

/**
 * Stream contract: the response is always 200 NDJSON once the input is valid.
 * Progress events stream as {type:"event"|..., ...} lines; the final line is
 * {type:"result", plan, ...} or {type:"error", message:"plan_failed"} on an
 * unexpected failure. Clients must read the stream to completion rather than
 * relying on the status code.
 */
export default async function handler(req: Req, res: Res) {
  const guarded = guardPost(req, res, PlanInputSchema);
  if (!guarded) return;
  const input = guarded.input;
  const apiKeys = getApiKeys();

  // Serve an identical recent plan from the instance cache (protects model quota).
  const cacheKey = makeCacheKey("plan:", input);
  const cached = cacheGet(cacheKey);
  res.setHeader("content-type", "application/x-ndjson; charset=utf-8");
  res.setHeader("cache-control", "no-cache");
  res.status(200);
  // No res.write means a buffered transport: collect chunks and end once.
  const buffered: string[] = [];
  const streaming = typeof res.write === "function";
  const write = streaming ? res.write!.bind(res) : (chunk: string) => void buffered.push(chunk);
  const finish = () => res.end(streaming ? undefined : buffered.join(""));
  const send = (obj: unknown) => write(JSON.stringify(obj) + "\n");
  if (cached) {
    logEvent("plan", { eventType: input.eventType, guests: input.guests, cached: true });
    // Replay the cached payload with a marker so clients (and tests) can tell.
    const replay = { ...(JSON.parse(cached) as Record<string, unknown>), cached: true };
    write(JSON.stringify(replay) + "\n");
    finish();
    return;
  }
  try {
    const result = await orchestrate(input, { apiKeys, onEvent: send });
    const body = JSON.stringify({ type: "result", ...result });
    cacheSet(cacheKey, body);
    logEvent("plan", {
      eventType: input.eventType,
      guests: input.guests,
      cached: false,
      source: result.source,
      rounds: result.rounds,
      ms: result.trace.length ? result.trace[result.trace.length - 1].t : 0,
    });
    write(body + "\n");
  } catch (err) {
    logEvent("plan_error", { reason: err instanceof Error ? err.message.slice(0, 120) : "unknown" });
    send({ type: "error", message: "plan_failed" });
  }
  finish();
}
